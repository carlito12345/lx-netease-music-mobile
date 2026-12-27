import { collectPages, field, httpsCover, PlatformAuthError, readPlatformAccount, type PlatformPlaylist, type PlatformTrack, type PlatformUser } from './platformAccounts'
import { cookieValues, rendererText, rendererValues, webAccountJson, webAccountRequest } from './webMusicAccount'
import { hashSHA1 } from '@/utils/nativeModules/crypto'

const origin = 'https://music.youtube.com'
export type YouTubeLoginContext = { authUser?: string, pageId?: string }
export type YouTubeWebSession = { kind: 'web', cookie: string, user: PlatformUser, context: YouTubeLoginContext }
type Bootstrap = { version: string, key: string, visitor: string, authUser: string, pageId: string, identity: string }

function bootstrapValue(html: string, key: string): unknown {
  const match = new RegExp(`"${key}"\\s*:\\s*("(?:[^"\\\\]|\\\\.)*"|true|false|[0-9]+)`).exec(html)
  if (!match) return undefined
  try { return JSON.parse(match[1]) } catch { return undefined }
}

export function normalizeYouTubeCookie(raw: string) {
  const values = cookieValues(raw)
  const names = ['SID', 'HSID', 'SSID', 'APISID', 'SAPISID', 'LSID', 'LOGIN_INFO', 'SIDCC', 'PREF', 'SOCS', 'CONSENT',
    'YSC', 'VISITOR_INFO1_LIVE', 'VISITOR_PRIVACY_METADATA']
  return Object.entries(values).filter(([key]) => names.includes(key) || /^__Secure-(?:[13]P(?:APISID|SID)(?:TS|CC)?|ROLLOUT_[\w-]+)$/.test(key))
    .map(([key, value]) => `${key}=${value}`).join('; ')
}

async function bootstrap(cookie: string, context: YouTubeLoginContext): Promise<Bootstrap> {
  const authUser = /^\d{1,3}$/.test(context.authUser ?? '') ? context.authUser! : '0'
  const page = await webAccountRequest(origin + '/', undefined, { Cookie: cookie, 'X-Goog-AuthUser': authUser })
  if (page.status === 401 || page.status === 403) throw new PlatformAuthError('Google 登录已失效，请重新登录')
  if (!page.ok) throw new Error('YouTube Music 暂时无法连接，请检查网络后重试')
  if (bootstrapValue(page.text, 'LOGGED_IN') !== true) throw new PlatformAuthError('请在 Google 网页完成登录后再点完成')
  const version = field(bootstrapValue(page.text, 'INNERTUBE_CLIENT_VERSION') ?? bootstrapValue(page.text, 'INNERTUBE_CONTEXT_CLIENT_VERSION'))
  const key = field(bootstrapValue(page.text, 'INNERTUBE_API_KEY'))
  if (!version || !/^[\w.-]{1,128}$/.test(version) || !/^[\w-]{1,128}$/.test(key)) throw new Error('YouTube Music 页面配置已变化，请稍后重试')
  return { version, key, visitor: field(bootstrapValue(page.text, 'VISITOR_DATA')),
    authUser: /^\d{1,3}$/.test(field(bootstrapValue(page.text, 'SESSION_INDEX'))) ? field(bootstrapValue(page.text, 'SESSION_INDEX')) : authUser,
    pageId: field(context.pageId) || field(bootstrapValue(page.text, 'DELEGATED_SESSION_ID')),
    identity: field(bootstrapValue(page.text, 'DATASYNC_ID')) || field(bootstrapValue(page.text, 'USER_SESSION_ID')) }
}

async function request(cookie: string, boot: Bootstrap, endpoint: 'browse' | 'account/account_menu', payload: object) {
  const cookies = cookieValues(cookie)
  const sapisid = cookies.SAPISID || cookies['__Secure-3PAPISID'] || cookies['__Secure-1PAPISID']
  if (!sapisid) throw new PlatformAuthError('Google 登录信息不完整，请重新完成网页登录')
  const timestamp = Math.floor(Date.now() / 1000)
  const signature = await hashSHA1(`${timestamp} ${sapisid} ${origin}`)
  const headers: Record<string, string> = {
    Cookie: cookie, Authorization: `SAPISIDHASH ${timestamp}_${signature}`, Origin: origin, 'X-Origin': origin,
    Referer: origin + '/', 'X-Goog-AuthUser': boot.authUser, 'X-YouTube-Client-Name': '67',
    'X-YouTube-Client-Version': boot.version, 'X-YouTube-Bootstrap-Logged-In': 'true',
  }
  if (boot.visitor) headers['X-Goog-Visitor-Id'] = boot.visitor
  if (boot.pageId) headers['X-Goog-PageId'] = boot.pageId
  const response = await webAccountJson(`${origin}/youtubei/v1/${endpoint}?prettyPrint=false&key=${encodeURIComponent(boot.key)}`, {
    context: { client: { clientName: 'WEB_REMIX', clientVersion: boot.version, hl: 'en', gl: 'US', visitorData: boot.visitor },
      user: { lockedSafetyMode: false, ...(boot.pageId && { onBehalfOfUser: boot.pageId }) },
      request: { useSsl: true, sessionIndex: boot.authUser, internalExperimentFlags: [] } }, ...payload,
  }, headers)
  if (response.status === 401 || response.status === 403 || response.data?.error?.code === 401) {
    throw new PlatformAuthError('YouTube Music 登录已失效，请重新登录')
  }
  if (!response.ok || response.data?.error) throw new Error('YouTube Music 读取未完成，请稍后重试')
  return response.data
}

export async function verifyYouTubeWebLogin(raw: string, context: YouTubeLoginContext = {}): Promise<YouTubeWebSession> {
  const cookie = normalizeYouTubeCookie(raw)
  const boot = await bootstrap(cookie, context)
  const menu = await request(cookie, boot, 'account/account_menu', {})
  const active = rendererValues(menu, ['activeAccountHeaderRenderer'])
  const accounts = rendererValues(menu, ['accountItemRenderer', 'accountItem'])
  const selected = accounts.filter(item => item.isSelected === true || item.selected === true)
  const candidates = active.length ? active : selected.length ? selected : accounts.length === 1 ? accounts : []
  const profile = candidates.find(item => rendererText(item.accountName ?? item.displayName ?? item.channelName ?? item.title))
  const name = profile && rendererText(profile.accountName ?? profile.displayName ?? profile.channelName ?? profile.title)
  if (!name) throw new Error('未能确认当前 Google 账号，请在网页选择账号后重试')
  // Prefer the stable account/channel identity, never choose another entry from a multi-account menu.
  const identity = boot.pageId || boot.identity || rendererText(profile.channelHandle ?? profile.email) || name
  return { kind: 'web', cookie, user: { id: await hashSHA1(`${identity}:${boot.authUser}`), name },
    context: { authUser: boot.authUser, pageId: boot.pageId } }
}

const image = (node: any) => {
  const thumbnails = rendererValues(node, ['thumbnails']).flat()
  return thumbnails.map(item => httpsCover(item?.url)).filter(Boolean).pop()
}
function continuation(root: any) {
  const next = rendererValues(root, ['nextContinuationData'])[0]
  if (field(next?.continuation)) return field(next.continuation)
  return field(rendererValues(root, ['continuationItemRenderer'])[0]?.continuationEndpoint?.continuationCommand?.token)
}
async function browse(browseId: string, parse: (root: any) => any[]) {
  const session = await readPlatformAccount<YouTubeWebSession>('youtube')
  if (session?.kind !== 'web') throw new PlatformAuthError('请先登录 YouTube Music')
  const boot = await bootstrap(session.cookie, session.context)
  return collectPages<any>(async cursor => {
    const root = await request(session.cookie, boot, 'browse', cursor ? { continuation: cursor } : { browseId })
    if (!root.contents && !root.continuationContents && !root.onResponseReceivedActions && !root.onResponseReceivedCommands) {
      throw new Error('YouTube Music 歌单格式已变化，请稍后重试')
    }
    return { items: parse(root), next: continuation(root) }
  })
}

export async function listYouTubeWebPlaylists(): Promise<PlatformPlaylist[]> {
  const playlists = await browse('FEmusic_liked_playlists', root => {
    const rows = rendererValues(root, ['musicTwoRowItemRenderer', 'musicResponsiveListItemRenderer', 'musicMultiRowListItemRenderer'])
    return rows.flatMap((row): PlatformPlaylist[] => {
      const endpoints = rendererValues(row, ['browseEndpoint'])
      const browseId = endpoints.map(item => field(item.browseId)).find(id => id.startsWith('VL'))
      const title = rendererText(row.title ?? row.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text)
      if (!browseId || !title) return []
      const id = browseId.slice(2)
      return [{ id, name: title, cover: image(row), kind: 'YouTube Music 账号歌单', url: `${origin}/playlist?list=${encodeURIComponent(id)}` }]
    })
  })
  return [...new Map(playlists.map(item => [item.id, item])).values()]
}

export async function listYouTubeWebTracks(playlist: PlatformPlaylist): Promise<PlatformTrack[]> {
  if (!/^[\w-]{1,256}$/.test(playlist.id)) throw new Error('YouTube Music 歌单编号无效')
  const tracks = await browse('VL' + playlist.id, root => {
    const rows = rendererValues(root, ['musicResponsiveListItemRenderer', 'musicMultiRowListItemRenderer', 'playlistPanelVideoRenderer'])
    return rows.flatMap((row): PlatformTrack[] => {
      const id = field(row.playlistItemData?.videoId ?? row.videoId ?? rendererValues(row, ['watchEndpoint'])[0]?.videoId)
      const name = rendererText(row.title ?? row.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text)
      const artist = rendererText(row.shortBylineText ?? row.subtitle ?? row.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text).split(' • ')[0]
      if (!/^[\w-]{6,32}$/.test(id) || !name || row.isPlayable === false) return []
      const length = rendererText(row.lengthText ?? row.fixedColumns?.[0]?.musicResponsiveListItemFixedColumnRenderer?.text)
      const duration = /^\d{1,3}(?::[0-5]\d){1,2}$/.test(length) ? length.split(':').reduce((sum, part) => sum * 60 + Number(part), 0) : undefined
      return [{ id, name, artist, duration, cover: image(row), url: `${origin}/watch?v=${encodeURIComponent(id)}` }]
    })
  })
  return [...new Map(tracks.map(item => [item.id, item])).values()]
}
