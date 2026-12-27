import { Buffer } from 'buffer'
import { NativeModules } from 'react-native'
import { stringMd5 } from 'react-native-quick-md5'
import { formatPlayTime } from '@/utils/common'

// Folia Android's car OAuth flow. Login and account requests go directly to Douyin/Qishui.
const OPEN = 'https://open.douyin.com'
const QISHUI = 'https://open.qishui.com'
const PREFIX = '/api/luna/v1/platform'
const CLIENT_KEY = 'aw4bbxfujo741d09'
const qrFields = {
  aid: '1128', client_key: CLIENT_KEY,
  scope: 'user_info,luna.openapi.platform.interaction,luna.openapi.platform.me_tab',
  state: '', next: '', jump_type: 'native', optional_scope_check: '', optional_scope_uncheck: '',
  customize_params: '{"source":"pc_auth","not_skip_confirm":"true"}', source_from: 'native',
  device_platform: 'android', app_identity: '82a0737a3f8d93d9958c8a7938bbc365', // MD5 of com.luna.music.car
  signature: 'cf9024ea72d9c71813238b13ea107a3d',
}

type Auth = {
  key: string
  device: string
  ticket: string
  tsSign: string
  certificate: string
  accessCode: string
  openId: string
  expiresAt: number
  user: { id: string, name: string }
}
type QR = { token: string, image: string, expiresAt: number }
export type QishuiList = { id: string, ownerId: string, name: string, owned: boolean, type: 1 | null }
export type QishuiPublicList = { id: string, name: string, cover: string }
const bridge = () => NativeModules.CryptoModule
const query = (values: Record<string, string>) =>
  Object.entries(values).map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`).join('&')
const base64 = (value: string) => Buffer.from(value, 'utf8').toString('base64')
const text = (value: unknown) => typeof value === 'string' ? value : ''
const id = (value: unknown) => typeof value === 'string' || Number.isSafeInteger(value) ? String(value) : ''

export class QishuiAuthError extends Error {
  constructor(message: string, readonly needsLogin = false) { super(message) }
}

export class QishuiAudioUnavailable extends Error {}

class QishuiRequestAuthError extends QishuiAuthError {
  constructor(readonly code: string) { super(`汽水音乐接口拒绝了当前凭证（${code}）`) }
}

async function request(url: string, body?: Record<string, unknown>, headers: Record<string, string> = {}, form = false) {
  let result: { status: number, body?: string, guard?: string }
  try {
    const payload = !body ? null : form ? query(body as Record<string, string>) : JSON.stringify(body)
    result = await bridge().requestQishui(url, payload, {
      ...(body ? { 'Content-Type': form ? 'application/x-www-form-urlencoded' : 'application/json' } : {}),
      ...headers,
    })
  } catch {
    throw new Error('无法连接汽水音乐，请检查网络后重试')
  }
  if ([401, 403].includes(result.status)) throw new QishuiRequestAuthError(`HTTP ${result.status}`)
  if (result.status < 200 || result.status >= 300) throw new Error(`汽水音乐暂不可用（HTTP ${result.status}）`)
  // Preserve integral IDs/cursors outside JavaScript's safe integer range.
  let data
  try {
    data = JSON.parse((result.body ?? '').replace(
      /"(?:[^"\\]|\\.)*"|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g,
      (value, number?: string) => number && /^-?\d{16,}$/.test(number) ? JSON.stringify(number) : value,
    ))
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error()
  } catch {
    throw new Error('汽水音乐返回的数据无法识别')
  }
  const code = Number(data.err_no ?? data.data?.error_code ?? data.error_code ?? data.status_info?.status_code ?? 0)
  if ([28001003, 28001007, 28001008, 10007].includes(code)) throw new QishuiRequestAuthError(String(code))
  if (code) throw new Error(`汽水音乐拒绝了请求（${code}）`)
  return { data: data.data ?? data, guard: result.guard }
}

function platformUrl(host: string, path: string, device: string, extra: Record<string, string> = {}) {
  return `${host}${PREFIX}${path}?${query({
    aid: '765213', app_id: '765213', app_name: 'byte_autoservice_lite', version_code: '100010',
    version_name: '1.0.10', channel: 'bydSong', sdk_aid: '753999', caller_name: 'luna_open_sdk',
    sdk_version_code: '100000100', sdk_version_name: '0.0.1', sdk_channel: 'Test', vehicle_type: 'BYD',
    device_brand: 'BYD', device_type: 'BYD', device_platform: 'android', resolution: '1920x1080',
    os_version: '13', ac: 'wifi', device_id: device, did: device, iid: device, vehicle_id: `qishui-${device}`,
    _timestamp: String(Math.floor(Date.now() / 1000)), _nonce: String(Math.floor(Math.random() * 65536)),
    ...extra,
  })}`
}

type PlatformBody = Record<string, unknown>

async function readPlatform(auth: Auth, path: string, body: PlatformBody, headers: Record<string, string>) {
  return (await request(platformUrl(OPEN, path, auth.device), {
    ...body, common_params: auth.user.id ? { user_id: auth.user.id } : {},
  }, headers)).data
}

async function platform(auth: Auth, path: string, body: PlatformBody = {}) {
  const timestamp = Math.floor(Date.now() / 1000)
  const signature: string = await bridge().signQishuiTicket(auth.key,
    `ticket=${auth.ticket}&path=${PREFIX}${path}&timestamp=${timestamp}`)
  return readPlatform(auth, path, body, {
    'access-token': auth.ticket, 'bd-ticket-guard-version': '1', 'bd-ticket-guard-client-cert': auth.certificate,
    'bd-ticket-guard-client-data': base64(JSON.stringify({
      ts_sign: auth.tsSign, req_content: 'ticket,path,timestamp', req_sign: signature, timestamp,
    })),
  })
}

let catalogCredential: { device: string, value: Promise<string> } | undefined

function catalogToken(device: string) {
  if (catalogCredential?.device === device) return catalogCredential
  const entry = {
    device,
    value: request(platformUrl(QISHUI, '/client/token/get/', device, { trigger_type: 'cold_start' }))
      .then(({ data }) => {
        const token = text(data.client_token)
        if (!token) throw new Error('汽水音乐未返回曲库凭证')
        return token
      }).catch(error => {
        if (catalogCredential === entry) catalogCredential = undefined
        throw error
      }),
  }
  catalogCredential = entry
  return entry
}

async function catalog(auth: Auth, path: string, body: PlatformBody) {
  // Playlist details and media use the car catalog token, separate from account ticket-guard.
  const token = catalogToken(auth.device)
  try {
    return await readPlatform(auth, path, body, { 'access-token': await token.value })
  } catch (error) {
    if (!(error instanceof QishuiRequestAuthError) || error.code !== '28001008') throw error
    if (catalogCredential === token) catalogCredential = undefined
    const next = catalogToken(auth.device)
    try {
      return await readPlatform(auth, path, body, { 'access-token': await next.value })
    } catch (retry) {
      if (retry instanceof QishuiRequestAuthError && catalogCredential === next) catalogCredential = undefined
      throw retry
    }
  }
}

async function openTicket(previous: Pick<Auth, 'key' | 'device' | 'openId' | 'user'>, access: any, csr?: string, certificate?: string): Promise<Auth> {
  const accessCode = text(access.access_code)
  const openId = id(access.open_id ?? access.open_uid) || previous.openId
  if (!accessCode || !openId) throw new Error('汽水音乐未返回完整的授权信息')
  const { guard } = await request(`https://open-client.douyin.com/passport/open/get_access_ticket/?${query({
    aid: '1128', client_key: CLIENT_KEY, device_platform: 'android',
  })}`, { access_code: accessCode, open_id: openId }, {
    'bd-ticket-guard-version': '1',
    ...(csr ? { 'bd-ticket-guard-client-csr': csr } : { 'bd-ticket-guard-client-cert': certificate ?? '' }),
  }, true)
  let data
  try { data = guard ? JSON.parse(Buffer.from(guard, 'base64').toString('utf8')) : {} } catch {
    throw new Error('汽水音乐返回的会话凭证无法识别')
  }
  const clientCert = text(data.client_cert)
  if (!text(data.ticket) || !text(data.ts_sign) || !clientCert) throw new Error('汽水音乐未返回会话凭证')
  const expiry = Number(access.expires_time) || 21600
  const expiresAt = expiry > 1e12 ? expiry : expiry > 1e9 ? expiry * 1000 : Date.now() + expiry * 1000
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) throw new QishuiAuthError('汽水音乐授权已过期，请重新扫码')
  return {
    ...previous, openId, accessCode, expiresAt, ticket: data.ticket, tsSign: data.ts_sign,
    certificate: clientCert.startsWith('-----BEGIN') ? base64(clientCert) : clientCert,
  }
}

let session: Auth | null | undefined
let revision = 0
let refreshing: { source: Auth, task: Promise<Auth> } | undefined
let writes = Promise.resolve()

function persist(next: Auth | null, generation: number, active = () => true) {
  const work = writes.then(async () => {
    if (generation !== revision || !active()) return false
    const previous = await stored().catch(() => null)
    if (generation !== revision || !active()) return false
    await bridge().saveQishuiAccount(next ? JSON.stringify(next) : null)
    session = next
    if (previous && previous.key !== next?.key) await discardKey(previous.key)
    return true
  })
  writes = work.then(() => {}, () => {})
  return work
}

async function stored() {
  if (session === undefined) {
    const value: string | null = await bridge().readQishuiAccount()
    if (session === undefined) session = value ? JSON.parse(value) as Auth : null
  }
  return session
}

async function renewAccount(saved: Auth) {
  const current = await stored()
  if (!current || current.key !== saved.key) throw new QishuiAuthError('汽水音乐账号已切换')
  if (current !== saved) return current
  if (refreshing?.source === saved) return refreshing.task
  const generation = revision
  const task = (async () => {
    const { data } = await request(platformUrl(QISHUI, '/access/code/refresh/', saved.device, { access_code: saved.accessCode }))
    const next = await openTicket(saved, data, undefined, saved.certificate)
    const { my_info: user } = await platform(next, '/me/info/')
    if (id(user?.id) !== saved.user.id) throw new QishuiAuthError('汽水音乐账号已变更，请重新扫码', true)
    if (!await persist(next, generation, () => session?.key === saved.key)) throw new QishuiAuthError('汽水音乐账号已切换')
    return next
  })().catch(error => {
    if (error instanceof QishuiRequestAuthError) {
      throw new QishuiAuthError(`汽水音乐授权续签被拒绝（${error.code}），请重新扫码`, true)
    }
    throw error
  }).finally(() => { if (refreshing?.task === task) refreshing = undefined })
  refreshing = { source: saved, task }
  return task
}

async function account(expected?: string) {
  const saved = await stored()
  if (!saved || (expected && saved.user.id !== expected)) throw new QishuiAuthError('请登录歌单所属的汽水音乐账号', true)
  return saved.expiresAt > Date.now() + 60000 ? saved : renewAccount(saved)
}

async function signedRead(auth: Auth, path: string, body: PlatformBody) {
  const current = await stored()
  if (!current || current.key !== auth.key) throw new QishuiAuthError('汽水音乐账号已切换')
  try {
    return await platform(current, path, body)
  } catch (error) {
    if (!(error instanceof QishuiRequestAuthError)) throw error
    return platform(await renewAccount(current), path, body)
  }
}

async function catalogRead(auth: Auth, path: string, body: PlatformBody) {
  try {
    return await catalog(auth, path, body)
  } catch (error) {
    if (!(error instanceof QishuiRequestAuthError)) throw error
    return signedRead(auth, path, body)
  }
}

const discardKey = async (key: string) => {
  try { await bridge().removeQishuiTicket(key) } catch {}
}

export async function getQishuiUser() {
  return (await stored())?.user ?? null
}

export async function logoutQishui() {
  await persist(null, ++revision)
}

export async function startQishuiQr(): Promise<QR> {
  const { data } = await request(`${OPEN}/oauth/get_qrcode/?${query(qrFields)}`)
  if (!text(data.token) || !text(data.qrcode) || !/^[A-Za-z0-9+/=\r\n]+$/.test(data.qrcode)) {
    throw new Error('汽水音乐未返回二维码')
  }
  return { token: data.token, image: `data:image/png;base64,${data.qrcode}`, expiresAt: Date.now() + 300000 }
}

export async function pollQishuiQr(qr: QR, active: () => boolean) {
  if (Date.now() >= qr.expiresAt || !active()) return 'expired'
  const { data } = await request(`${OPEN}/oauth/check_qrcode/?${query({
    ...qrFields, token: qr.token, timestamp: String(Date.now()),
  })}`)
  switch (data.status) {
    case 'new': return 'waiting'
    case 'scanned': return 'scanned'
    case 'expired': return 'expired'
    case 'refused': throw new Error('手机上取消了扫码授权')
    case 'confirmed': break
    default: throw new Error('汽水音乐返回了未知的扫码状态')
  }
  if (!active()) return 'expired'
  const generation = ++revision
  const authCode = text(data.code || data.auth_code)
  if (!authCode) throw new Error('汽水音乐未返回授权码')
  const { key, device, csr } = await bridge().createQishuiTicket() as { key: string, device: string, csr: string }
  let saved = false
  try {
    const access = await request(platformUrl(QISHUI, '/access/code/get/', device, { auth_code: authCode }))
    const auth = await openTicket({ key, device, openId: '', user: { id: '', name: '' } }, access.data, csr)
    const { my_info: user } = await platform(auth, '/me/info/')
    if (!id(user?.id)) throw new Error('汽水音乐未返回账号信息')
    auth.user = { id: id(user.id), name: text(user.nickname) || '汽水音乐用户' }
    saved = await persist(auth, generation, active)
    return saved ? 'confirmed' : 'expired'
  } finally {
    if (!saved) await discardKey(key)
  }
}

async function readPages(auth: Auth, path: string, fields: string[], params: PlatformBody, cursor: string, read = signedRead, onFirstPage?: (data: any) => void) {
  const seen = new Set<string>()
  const rows: any[] = []
  while (!seen.has(cursor) && seen.size < 500) {
    seen.add(cursor)
    const data = await read(auth, path, { ...params, count: 100, cursor })
    const page = fields.map(field => data[field]).find(Array.isArray)
    if (!page) throw new Error('汽水音乐返回的歌单数据不完整')
    if (seen.size === 1) onFirstPage?.(data)
    rows.push(...page)
    if (!data.has_more) return rows
    cursor = id(data.next_cursor)
    if (!cursor) break
  }
  throw new Error('汽水音乐的歌单分页未完成，请重试')
}

export async function listQishuiPlaylists() {
  const auth = await account()
  // The unfiltered account list includes the built-in "Liked Songs" playlist.
  const [created, favorites] = await Promise.allSettled([
    readPages(auth, '/me/playlist/', ['playlists', 'playlist_list'], {}, ''),
    readPages(auth, '/me/collection/mixed/', ['mixed_collections'], { item_types: ['playlist'] }, ''),
  ])
  if ((await stored())?.user.id !== auth.user.id) throw new QishuiAuthError('汽水音乐账号已切换')
  if (created.status === 'rejected' && favorites.status === 'rejected') {
    throw (favorites.reason instanceof QishuiAuthError ? favorites.reason : created.reason)
  }
  const lists = new Map<string, QishuiList>()
  const failed: string[] = []
  let needsLogin = false
  for (const [result, owned] of [[created, true], [favorites, false]] as const) {
    if (result.status === 'rejected') {
      const reason = result.reason instanceof Error ? result.reason.message : '请重试'
      failed.push(`${owned ? '自建与我喜欢' : '收藏歌单'}读取失败（${reason}）`)
      if (result.reason instanceof QishuiAuthError && result.reason.needsLogin) needsLogin = true
      continue
    }
    for (const row of result.value) {
      const playlist = row?.playlist ?? row
      const info = playlist?.base_info
      const listId = id(info?.id)
      if (!listId || lists.has(listId)) continue
      const type = owned && Number(info.type) === 1 ? 1 : null
      lists.set(listId, {
        id: listId, name: text(info.title || info.name) || (type === 1 ? '我喜欢' : '未命名歌单'), owned,
        ownerId: id(info.owner_id ?? playlist.owner?.id ?? playlist.owner_info?.id) || (owned && type !== 1 ? auth.user.id : ''),
        type,
      })
    }
  }
  return { accountId: auth.user.id, lists: [...lists.values()].sort((a, b) => Number(b.type) - Number(a.type)), failed, needsLogin }
}

function coverUrl(cover: any) {
  const urls: unknown[] = Array.isArray(cover?.urls) ? cover.urls : [cover]
  const url = urls.map(text).find(value => /^https:\/\/[a-z\d.-]+\.douyinpic\.com\/[^\s\\]*$/i.test(value))
  if (!url) return ''
  if (!url.endsWith('/img/')) return url
  const uri = text(cover.uri)
  const template = text(cover.template_prefix)
  if (!/^[\w/-]+$/.test(uri) || !/^[\w-]+$/.test(template)) return ''
  const transform = uri.startsWith('tos-cn-v-') ? 'resize:480:480' : 'image'
  return `${url}${uri}~${template}-${transform}.image`
}

function trackCover(track: any) {
  return coverUrl(track?.display_info?.cover_url) || coverUrl(track?.album?.url_cover)
    || coverUrl(track?.related_info?.album?.base_info?.url_cover)
}

function musicFromRow(row: any, userId: string): LX.Music.MusicInfoLocal {
    const track = row?.track_entity ?? row?.media?.track_entity ?? row?.entity?.media?.track_entity ?? row?.entity?.track_wrapper?.track ?? row?.entity?.track ?? row?.track ?? row
    const info = track?.base_info ?? track
    const songId = id(info?.id ?? track?.id)
    const name = text(info?.name ?? info?.title)
    if (!songId || !name) throw new Error('汽水音乐返回的曲目信息不完整')
    const artists: unknown = track.related_info?.artist_links ?? track.related_info?.artists ?? track.related_info?.artist_list ?? info?.artists
    const singer = Array.isArray(artists) ? artists.map(artist => text(artist.base_info?.name ?? artist.name)).filter(Boolean).join('、') : ''
    const duration = Number(info?.duration ?? info?.duration_ms)
    const album = track.related_info?.album_link ?? track.related_info?.album?.base_info ?? track.album
    return {
      source: 'local', id: `qishui:${stringMd5(userId)}:${songId}`, name, singer,
      interval: duration > 0 ? formatPlayTime(duration / 1000) : null,
      meta: {
        songId, filePath: '', ext: '', albumName: text(album?.name), picUrl: trackCover(track) || undefined,
        qishui: { accountId: userId },
      },
    }
}

export async function getQishuiPlaylist(userId: string, list: QishuiList) {
  const auth = await account(userId)
  const rows = await readPages(auth, '/playlist/detail/', ['media_entities', 'media_list'], {
    playlist_id: list.id, owner_id: list.ownerId, type: list.type,
  }, list.type === 1 ? '' : '0', catalogRead).catch(error => {
    if (error instanceof QishuiRequestAuthError) throw new QishuiAuthError(`歌单曲目接口拒绝了当前凭证（${error.code}）`)
    throw error
  })
  const tracks = rows.map(row => musicFromRow(row, userId))
  if ((await stored())?.user.id !== userId) throw new QishuiAuthError('汽水音乐账号已切换')
  return { id: `userlist_qishui_${stringMd5(userId)}_${stringMd5(list.id)}`, name: list.name, tracks }
}

function publicPlaylist(row: any): QishuiPublicList[] {
  const playlist = row?.entity?.playlist ?? row?.playlist
  const info = playlist?.base_info ?? playlist
  const listId = id(info?.id)
  const name = text(info?.title || info?.name)
  return listId && name ? [{ id: listId, name, cover: coverUrl(playlist.display_info?.url_cover) || coverUrl(info.url_cover ?? playlist.url_cover) }] : []
}

export async function searchQishui(keyword: string, type: 'track' | 'playlist', cursor = '0') {
  const auth = type === 'track' ? await account() : null
  const { data } = await request(`https://api.qishui.com/luna/search/${type}?${query({
    aid: '386088', q: keyword, count: '20', cursor,
  })}`)
  if (auth && (await stored())?.key !== auth.key) throw new QishuiAuthError('汽水音乐账号已切换')
  if (!Array.isArray(data.result_groups)) throw new Error('汽水音乐没有返回搜索结果')
  const group = data.result_groups.find((item: any) => item?.id === `${type}s`)
  const rows: any[] = Array.isArray(group?.data) ? group.data : []
  return {
    tracks: auth ? rows.filter(row => row?.entity?.track || row?.entity?.track_wrapper?.track)
      .map(row => musicFromRow(row, auth.user.id)) : [],
    lists: type === 'playlist' ? rows.flatMap(publicPlaylist) : [],
    cursor: group?.has_more ? id(group.next_cursor) : '',
  }
}

export async function getQishuiRecommendations() {
  const { data } = await request('https://beta-luna.douyin.com/luna/discover/mix', { count: 20 })
  if (!Array.isArray(data.inner_block)) throw new Error('汽水音乐没有返回推荐歌单')
  return data.inner_block.flatMap((block: any) => Array.isArray(block?.resources) ? block.resources.flatMap(publicPlaylist) : []) as QishuiPublicList[]
}

const pendingTrackDetails = new Map<string, Promise<any>>()

async function getQishuiTrackDetail(trackId: string | number) {
  const songId = id(trackId)
  if (!/^\d+$/.test(songId)) return null
  const pending = pendingTrackDetails.get(songId)
  if (pending) return pending
  const detail = request(`https://api.qishui.com/luna/h5/track_v2?${query({
    track_id: songId, device_platform: 'web', media_type: 'track',
  })}`).then(({ data }) => data).finally(() => { pendingTrackDetails.delete(songId) })
  pendingTrackDetails.set(songId, detail)
  return detail
}

export async function getQishuiLyricContent(trackId: string | number) {
  return text((await getQishuiTrackDetail(trackId))?.lyric?.content)
}

export async function getQishuiCoverUrl(trackId: string | number) {
  return trackCover((await getQishuiTrackDetail(trackId))?.track)
}

export function parseQishuiPlaylistId(input: string) {
  const value = input.trim()
  if (/^\d{15,24}$/.test(value)) return value
  const match = value.match(/https:\/\/music\.douyin\.com\/qishui\/share\/playlist\?[^\s]+/)
  return match?.[0].match(/[?&]playlist_id=(\d{15,24})(?:[&#]|$)/)?.[1] ?? ''
}

export async function getQishuiPublicPlaylist(list: QishuiPublicList) {
  const auth = await account()
  let name = list.name
  const readName = (data: any) => { name = publicPlaylist(data)[0]?.name ?? list.name }
  const tracks = await readPages(auth, '/luna/playlist/detail', ['media_resources'], {}, '0', async (_auth, path, { count, cursor }) => {
    const { data } = await request(`https://api.qishui.com${path}?${query({
      playlist_id: list.id, aid: '386088', device_platform: 'web', count: String(count), cursor: String(cursor),
    })}`)
    const next = id(data.next_cursor)
    const hasMore = data.has_more ?? (!!next && next !== '-1' && next !== cursor)
    // An empty final page may omit media_resources and repeat its cursor.
    if (data.media_resources == null && !hasMore && id(data.playlist?.id) === list.id) return { ...data, media_resources: [], has_more: false }
    return { ...data, has_more: hasMore }
  }, readName).catch(() => readPages(auth, '/playlist/detail/', ['media_entities', 'media_list'], {
    playlist_id: list.id,
  }, '0', catalogRead, readName))
  if ((await stored())?.key !== auth.key) throw new QishuiAuthError('汽水音乐账号已切换')
  return { id: `userlist_qishui_public_${stringMd5(auth.user.id)}_${list.id}`, name, tracks: tracks.filter(row => !row?.type || row.type === 'track').map(row => musicFromRow(row, auth.user.id)) }
}

export async function getQishuiRadioModes() {
  const auth = await account()
  const data = await catalog(auth, '/feed/mode/', {})
  if ((await stored())?.key !== auth.key) throw new QishuiAuthError('汽水音乐账号已切换')
  if (!Array.isArray(data.feed_mode_block)) throw new Error('汽水音乐未返回场景电台')
  const modes = new Map<number, string>()
  for (const block of data.feed_mode_block) {
    if (!Array.isArray(block?.feed_mode)) continue
    for (const item of block.feed_mode) {
      const mode = item?.entity?.feed_mode
      const scene = mode?.scene_mode?.scene_mode_id
      const name = text(mode?.text)
      if (id(scene) && Number.isSafeInteger(Number(scene)) && name) modes.set(Number(scene), name)
    }
  }
  return [...modes].map(([id, name]) => ({ id, name }))
}

export async function openQishuiFeed(scene: number | null) {
  const auth = await account()
  const selectedAt = Date.now()
  let page = 0
  let more = true
  return async () => {
    if (!more) return []
    const current = await account(auth.user.id)
    if (current.key !== auth.key) throw new QishuiAuthError('汽水音乐账号已切换')
    const data = await catalog(current, '/feed/song-tab/', {
      played_media: [], is_first_request: page === 0, with_client_cache: page > 0,
      is_did_first_request: false, count: 20,
      feed_preference: {
        scene_mode_id: scene, scene_mode_select_time: scene === null ? null : selectedAt,
        preference_mode: null, total_request_count: page + 1,
        preference_mode_request_count: page + 1, current_mode_request_count: page + 1,
      },
    })
    if ((await stored())?.key !== auth.key) throw new QishuiAuthError('汽水音乐账号已切换')
    if (!Array.isArray(data.items)) throw new Error('汽水音乐未返回推荐歌曲')
    const tracks: LX.Music.MusicInfoLocal[] = data.items.filter((row: any) => row && (!row.type || row.type === 'track'))
      .map((row: any) => musicFromRow(row, auth.user.id))
    page++
    more = data.has_more === true && tracks.length > 0
    return tracks
  }
}

async function qishuiPlayerUrl(player: any, minimumDuration = 0) {
  const raw = player?.video_model
  let model
  try { model = typeof raw === 'string' ? JSON.parse(raw) : raw } catch { /* 元数据地址也可提供播放列表。 */ }
  const short = (duration: unknown) => Number(duration) > 0 && Number(duration) + 3 < minimumDuration
  if (short(model?.video_duration)) return ''
  const protectedFlag = (value: unknown) => value != null && value !== false && value !== 0 && value !== '0' && value !== '' && value !== 'false' && value !== 'none'
  const pick = (value: unknown) => {
    if (!Array.isArray(value)) return ''
    for (const entry of value) {
      if (!entry || protectedFlag(entry.encrypt_info?.encrypt) || entry.encrypt_info?.spade_a || entry.gear_des_key
        || entry.PlayAuth || entry.PlayAuthID || protectedFlag(entry.Encrypt) || protectedFlag(entry.EncryptionMethod) || short(entry.Duration)) continue
      for (const candidate of [entry.main_url ?? entry.MainPlayUrl, entry.backup_url ?? entry.BackupPlayUrl]) {
        const url = text(candidate)
        if (/^https:\/\/(?:[a-z0-9-]+\.)+(?:douyinvod\.com|douyinscdn\.com|bytefcdn\.com|bytecdn\.cn|byteicdn\.com|365yg\.com|ibytedtos\.com|volcvideo\.com|douyin\.com|qishui\.com|zjcdn\.com)\/[^\s\\]*$/i.test(url)) return url
      }
    }
    return ''
  }
  let url = pick(model?.video_list)
  const metadataUrl = text(player?.url_player_info)
  if (!url && /^https:\/\/vod-luna\.douyin\.com\/[^\s\\]*$/.test(metadataUrl)) {
    const metadata = (await request(metadataUrl).catch(() => null))?.data
    const info = metadata?.Result?.Data ?? metadata?.Data ?? metadata
    if (!short(info?.Duration)) url = pick(info?.PlayInfoList)
  }
  return url
}

export async function getQishuiStream(music: LX.Music.MusicInfoLocal) {
  const auth = await account(music.meta.qishui?.accountId)
  const body = { media_list: [{ id: music.meta.songId, type: 'track' }], card_context: {} }
  const duration = music.interval?.split(':').reduce((seconds, part) => seconds * 60 + Number(part), 0) || 0
  const fromMedia = async (data: any) => {
    const track = Array.isArray(data?.media_list) ? data.media_list.find((item: any) =>
      id(item.media_id ?? item.track_entity?.base_info?.id) === music.meta.songId)?.track_entity : undefined
    return qishuiPlayerUrl(track?.player_info?.full?.video_model_info, duration)
  }
  const unavailable = (error: unknown) => { if (error instanceof QishuiAuthError && !(error instanceof QishuiRequestAuthError)) throw error; return null }
  // 播放优先使用现有账号的 ticket-guard；H5 与曲库读取共用原有请求通路。
  let url = await fromMedia(await signedRead(auth, '/media/mget/', body).catch(unavailable))
  if (!url) {
    const detail = await getQishuiTrackDetail(music.meta.songId).catch(() => null)
    url = await qishuiPlayerUrl(detail?.track_player, duration || Number(detail?.track?.duration_ms ?? detail?.track?.duration) / 1000 || 0)
  }
  if (!url) url = await fromMedia(await catalogRead(auth, '/media/mget/', body).catch(unavailable))
  if (!url) throw new QishuiAudioUnavailable('汽水音乐未提供可在此设备直接播放的完整音频')
  if ((await stored())?.user.id !== auth.user.id) throw new QishuiAuthError('汽水音乐账号已切换')
  return url
}
