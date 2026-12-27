import { NativeModules } from 'react-native'
import { collectPages, field, httpsCover, PlatformAuthError, readPlatformAccount, platformAccountRevision, savePlatformAccount, savePlatformAccountIfCurrent, type PlatformLibrary, type PlatformPlaylist, type PlatformTrack, type PlatformUser } from './platformAccounts'
import { cookieValues, rendererValues, webAccountJson, webAccountRequest, webMusicCookies } from './webMusicAccount'

type Session = { kind: 'web', cookie: string, accessToken: string, expiresAt: number, user: PlatformUser }
const tokenConfig = 'https://gist.githubusercontent.com/sonic-liberation/22ed9c6ba463899e933427f7de1f0eef/raw/nuances.json'
const hashSource = 'https://raw.githubusercontent.com/rukamori/ArchiveTune/main/spotifycore/src/moe/rukamori/archivetune/spotify/SpotifyHashProvider.kt'
// Public operation identifiers, not account credentials. Refresh only on a rejected query hash.
const hashes = {
  profileAttributes: '53bcb064f6cd18c23f752bc324a791194d20df612d8e1239c735144ab0399ced',
  libraryV3: '973e511ca44261fda7eebac8b653155e7caee3675abb4fb110cc1b8c78b091c3',
  fetchPlaylist: '346811f856fb0b7e4f6c59f8ebea78dd081c6e2fb01b77c954b26259d5fc6763',
}
let nuance: { s: string, v: number, until: number } | undefined
let configTask: Promise<{ s: string, v: number, until: number }> | undefined
let hashTask: Promise<void> | undefined
let hashUpdatedAt = 0
const refreshing = new Map<string, Promise<Session>>()
const read = () => readPlatformAccount<Session>('spotify')

function normalizeCookie(raw: string) {
  const values = cookieValues(raw)
  if (!values.sp_dc) throw new PlatformAuthError('请在 Spotify 网页完成登录后再点完成')
  return `sp_dc=${values.sp_dc}${values.sp_key ? `; sp_key=${values.sp_key}` : ''}`
}

async function tokenConfiguration() {
  if (nuance && nuance.until > Date.now()) return nuance
  if (configTask) return configTask
  configTask = (async () => {
    // This request carries no account cookies or tokens; the native transport enforces that boundary.
    const response = await webAccountJson(tokenConfig)
    const rows: unknown[] = Array.isArray(response.data) ? response.data : []
    const valid = rows.filter((item: any) => typeof item?.s === 'string' && /^[A-Z2-7]{16,256}={0,6}$/i.test(item.s)
      && Number.isSafeInteger(item.v) && item.v > 0 && item.v < 1e9) as Array<{ s: string, v: number }>
    const latest = valid.sort((a, b) => b.v - a.v)[0]
    if (!response.ok || !latest) throw new Error('Spotify 网页验证配置暂不可用，请稍后重试')
    nuance = { ...latest, until: Date.now() + 5 * 60000 }
    return nuance
  })()
  try { return await configTask } finally { configTask = undefined }
}

async function access(cookie: string) {
  const configuration = await tokenConfiguration()
  const clock = await webAccountJson('https://open.spotify.com/api/server-time')
  const seconds = Number(clock.data?.serverTime)
  if (!clock.ok || !Number.isFinite(seconds) || seconds < 1e9 || seconds > 1e12) throw new Error('Spotify 时间校验未完成，请稍后重试')
  const code: string = await NativeModules.CryptoModule.webMusicTotp(configuration.s, seconds)
  const token = await webAccountJson(`https://open.spotify.com/api/token?reason=transport&productType=web-player&totp=${code}&totpServer=${code}&totpVer=${configuration.v}`, undefined, { Cookie: cookie })
  if (token.status === 401 || token.status === 403 || token.data?.isAnonymous === true) {
    throw new PlatformAuthError('Spotify 登录已失效，请重新登录')
  }
  const accessToken = field(token.data?.accessToken), expiresAt = Number(token.data?.accessTokenExpirationTimestampMs)
  if (!token.ok || token.data?.isAnonymous !== false || !accessToken || !(expiresAt > Date.now()) || expiresAt > Date.now() + 86400000) {
    throw new Error('Spotify 没有返回有效的账号会话，请稍后重试')
  }
  return { accessToken, expiresAt }
}

async function updateHashes() {
  if (hashTask) return hashTask
  if (Date.now() - hashUpdatedAt < 60000) return
  hashUpdatedAt = Date.now()
  hashTask = (async () => {
    const response = await webAccountRequest(hashSource)
    if (!response.ok) return
    for (const name of Object.keys(hashes) as Array<keyof typeof hashes>) {
      const match = new RegExp(`"${name}"\\s+to\\s+"([a-f0-9]{64})"`).exec(response.text)
      if (match) hashes[name] = match[1]
    }
  })()
  try { await hashTask } finally { hashTask = undefined }
}

async function graph(token: string, operationName: keyof typeof hashes, variables: object = {}) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await webAccountJson('https://api-partner.spotify.com/pathfinder/v2/query', {
      operationName, variables, extensions: { persistedQuery: { version: 1, sha256Hash: hashes[operationName] } },
    }, { Authorization: `Bearer ${token}`, Origin: 'https://open.spotify.com', Referer: 'https://open.spotify.com/', 'app-platform': 'WebPlayer' })
    const errors: any[] = Array.isArray(response.data?.errors) ? response.data.errors : []
    if (response.status === 401 || errors.some(error => /unauthenticated|unauthorized/i.test(field(error?.message)))) {
      throw new PlatformAuthError('Spotify 账号会话已过期，请重新连接')
    }
    if (response.status === 429) throw new Error('Spotify 请求过于频繁，请稍后重试')
    if (attempt === 0 && errors.some(error => /persistedquery|persisted query|hash.*(?:invalid|not found)/i.test(field(error?.message)))) {
      await updateHashes(); continue
    }
    if (!response.ok || errors.length || !response.data?.data) throw new Error('Spotify 资料库接口暂不可用，请稍后重试')
    return response.data.data
  }
  throw new Error('Spotify 资料库接口已变化，请更新后重试')
}

async function profile(token: string): Promise<PlatformUser> {
  let user: PlatformUser | undefined
  try {
    const response = await graph(token, 'profileAttributes')
    const row = response?.me?.profile
    const id = field(row?.uri).replace(/^spotify:user:/, '')
    if (id && id !== field(row?.uri)) user = { id, name: field(row?.name) || id }
  } catch (error) { if (error instanceof PlatformAuthError) throw error }
  if (!user) {
    const response = await webAccountJson('https://api.spotify.com/v1/me', undefined, { Authorization: `Bearer ${token}` })
    if (response.status === 401) throw new PlatformAuthError('Spotify 登录已失效，请重新登录')
    const id = field(response.data?.id)
    if (response.ok && id) user = { id, name: field(response.data?.display_name) || id }
  }
  if (!user) throw new Error('未能确认 Spotify 账号，请稍后重试')
  return user
}

export async function verifySpotifyWebLogin(raw: string): Promise<Session> {
  const cookie = normalizeCookie(raw)
  const token = await access(cookie)
  return { kind: 'web', cookie, ...token, user: await profile(token.accessToken) }
}

async function refresh(session: Session) {
  const existing = refreshing.get(session.cookie)
  if (existing) return existing
  const revision = platformAccountRevision('spotify')
  const task = (async () => {
    const token = await access(session.cookie)
    const updated = { ...session, ...token }
    // A late refresh must not recreate an account after logout or overwrite another login.
    if ((await read())?.cookie === session.cookie) await savePlatformAccountIfCurrent('spotify', updated, revision)
    return updated
  })()
  refreshing.set(session.cookie, task)
  try { return await task } finally { if (refreshing.get(session.cookie) === task) refreshing.delete(session.cookie) }
}

async function authorized<T>(operation: (token: string) => Promise<T>): Promise<T> {
  const session = await read()
  if (!session?.cookie || session.kind !== 'web') throw new PlatformAuthError('请先登录 Spotify')
  const active = session.expiresAt > Date.now() + 60000 ? session : await refresh(session)
  try { return await operation(active.accessToken) } catch (error) {
    if (!(error instanceof PlatformAuthError) || active !== session) throw error
    return operation((await refresh(session)).accessToken)
  }
}

const cover = (row: any) => rendererValues(row, ['sources']).flat().map(image => httpsCover(image?.url)).filter(Boolean).pop()
export const spotifyLibrary: PlatformLibrary = {
  async user() { return (await read())?.user ?? null },
  async logout() { await savePlatformAccount('spotify', null); await webMusicCookies('spotify', true) },
  playlists: () => authorized(async token => {
    const entries = await collectPages<PlatformPlaylist>(async cursor => {
      const offset = Number(cursor || 0)
      const data = await graph(token, 'libraryV3', { filters: ['Playlists'], order: null, textFilter: '',
        features: ['LIKED_SONGS', 'YOUR_EPISODES_V2', 'PRERELEASES', 'EVENTS'], limit: 50, offset,
        flatten: true, expandedFolders: [], folderUri: null, includeFoldersWhenFlattening: false })
      const page = data?.me?.libraryV3
      if (!Array.isArray(page?.items)) throw new Error('Spotify 歌单格式已变化，请稍后重试')
      const items = page.items.flatMap((entry: any): PlatformPlaylist[] => {
        const wrapper = entry?.item, row = wrapper?.data
        const uri = field(wrapper?._uri ?? row?.uri), id = uri.replace(/^spotify:playlist:/, '')
        if (row?.__typename !== 'Playlist' || !/^[a-zA-Z0-9]{22}$/.test(id) || !field(row.name)) return []
        return [{ id, name: field(row.name), cover: cover(row.images), kind: 'Spotify 账号歌单', url: `https://open.spotify.com/playlist/${id}` }]
      })
      const end = offset + page.items.length
      const more = Number.isFinite(page.totalCount) ? end < page.totalCount : page.items.length >= 50
      if (more && !page.items.length) throw new Error('Spotify 歌单分页未读取完整，请重试')
      return { items, next: more ? String(end) : undefined }
    })
    return [...new Map(entries.map(item => [item.id, item])).values()]
  }),
  tracks: playlist => authorized(async token => {
    if (!/^[a-zA-Z0-9]{22}$/.test(playlist.id)) throw new Error('Spotify 歌单编号无效')
    return collectPages<PlatformTrack>(async cursor => {
      const offset = Number(cursor || 0)
      const data = await graph(token, 'fetchPlaylist', { uri: `spotify:playlist:${playlist.id}`, offset, limit: 100, enableWatchFeedEntrypoint: false })
      const page = data?.playlistV2?.content
      if (!Array.isArray(page?.items)) throw new Error('Spotify 曲目格式已变化，请稍后重试')
      const items = page.items.flatMap((entry: any): PlatformTrack[] => {
        const row = entry?.itemV2?.data, uri = field(entry?.itemV2?._uri ?? entry?.itemV2?.uri ?? row?.uri)
        const id = uri.replace(/^spotify:track:/, '')
        if (!uri.startsWith('spotify:track:') || !/^[a-zA-Z0-9]{22}$/.test(id) || !field(row?.name)) return []
        const artists: any[] = Array.isArray(row?.artists?.items) ? row.artists.items : []
        const duration = Number(row.duration?.totalMilliseconds ?? row.durationMs ?? row.duration_ms)
        return [{ id, name: field(row.name), artist: artists.map(artist => field(artist?.profile?.name ?? artist?.name)).filter(Boolean).join('、'),
          album: field(row.albumOfTrack?.name), duration: duration > 0 ? duration / 1000 : undefined,
          cover: cover(row.albumOfTrack?.coverArt), url: `https://open.spotify.com/track/${id}` }]
      })
      const end = offset + page.items.length
      const more = Number.isFinite(page.totalCount) ? end < page.totalCount : page.items.length >= 100
      if (more && !page.items.length) throw new Error('Spotify 曲目分页未读取完整，请重试')
      return { items, next: more ? String(end) : undefined }
    })
  }),
}
