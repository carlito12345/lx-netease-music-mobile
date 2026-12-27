import { NativeModules } from 'react-native'
import { collectPages, field, form, httpsCover, platformJson, PlatformAuthError, platformAccountRevision, readPlatformAccount, savePlatformAccount, savePlatformAccountIfCurrent, type PlatformLibrary, type PlatformPlaylist, type PlatformTrack, type PlatformUser } from './platformAccounts'
import { listYouTubeWebPlaylists, listYouTubeWebTracks, type YouTubeWebSession } from './youtubeWebAccount'
import { webMusicCookies } from './webMusicAccount'

type Client = { id: string, secret: string }
type Session = Client & { user: PlatformUser, accessToken: string, refreshToken: string, expiresAt: number }
type Ticket = Client & { deviceCode: string, interval: number, expiresAt: number }
const read = () => readPlatformAccount<Session>('youtube')
const oauth = 'https://oauth2.googleapis.com'

const post = (path: string, params: Record<string, string>) => platformJson(oauth + path, {
  method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form(params),
})

const configuredClient = (): Promise<Client | null> => NativeModules.CryptoModule.getYouTubeLoginClient()
export const hasYouTubeLoginClient = async () => !!await configuredClient()

export async function startYouTubeLogin(clientId = '', clientSecret = '') {
  const client = clientId || clientSecret ? { id: clientId.trim(), secret: clientSecret.trim() } : await configuredClient()
  if (!client) throw new Error('此安装包还未配置 Google 登录')
  const { id, secret } = client
  if (!/^[a-z0-9.-]+\.apps\.googleusercontent\.com$/i.test(id) || !secret) throw new Error('请使用 Google 电视和受限输入设备客户端')
  const { ok, body } = await post('/device/code', { client_id: id, scope: 'https://www.googleapis.com/auth/youtube.readonly' })
  const deviceCode = field(body.device_code)
  const userCode = field(body.user_code)
  const expires = Number(body.expires_in)
  if (!ok || !deviceCode || !userCode || !(expires > 0)) throw new Error('Google 未生成设备码，请检查 OAuth 客户端类型')
  return {
    userCode, url: 'https://www.google.com/device',
    ticket: { id, secret, deviceCode, interval: Math.max(5, Number(body.interval) || 5), expiresAt: Date.now() + expires * 1000 },
  }
}

async function api(path: 'channels' | 'playlists' | 'playlistItems', accessToken: string, params: Record<string, string | number>) {
  const { status, ok, body } = await platformJson(`https://www.googleapis.com/youtube/v3/${path}?${form(params)}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (status === 401) throw new PlatformAuthError('Google 授权已过期，请重新连接')
  if (!ok || !Array.isArray(body.items)) {
    throw new Error(status === 403 ? 'Google 拒绝读取，请检查 YouTube Data API 权限和配额' : 'YouTube 歌单暂不可用')
  }
  return body
}

export async function pollYouTubeLogin(ticket: Ticket) {
  if (Date.now() >= ticket.expiresAt) return { status: 'expired' as const }
  const { ok, body } = await post('/token', {
    client_id: ticket.id, client_secret: ticket.secret, device_code: ticket.deviceCode,
    grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
  })
  if (body.error === 'authorization_pending') return { status: 'waiting' as const }
  if (body.error === 'slow_down') {
    ticket.interval += 5
    return { status: 'waiting' as const }
  }
  if (body.error === 'expired_token') return { status: 'expired' as const }
  if (body.error === 'access_denied') throw new Error('已在手机上取消 Google 授权')
  const accessToken = field(body.access_token)
  const refreshToken = field(body.refresh_token)
  if (!ok || !accessToken || !refreshToken) throw new Error('Google 未完成授权，请检查客户端配置后重试')
  const profile = await api('channels', accessToken, { part: 'snippet', mine: 'true', maxResults: 1 })
  const channel = profile.items[0]
  const id = field(channel?.id)
  if (!id) throw new Error('此 Google 账号还没有 YouTube 频道')
  const user = { id, name: field(channel.snippet?.title) || 'YouTube 用户' }
  const account: Session = {
    id: ticket.id, secret: ticket.secret, user, accessToken, refreshToken,
    expiresAt: Date.now() + (Number(body.expires_in) || 3600) * 1000,
  }
  return { status: 'authorized' as const, account }
}

const refreshing = new Map<string, Promise<Session>>()
async function refresh(session: Session) {
  const key = session.id + ':' + session.refreshToken
  const pending = refreshing.get(key)
  if (pending) return pending
  const revision = platformAccountRevision('youtube')
  const task = (async () => {
    const { ok, body } = await post('/token', {
      client_id: session.id, client_secret: session.secret, refresh_token: session.refreshToken, grant_type: 'refresh_token',
    })
    if (body.error === 'invalid_grant') throw new PlatformAuthError('Google 授权已撤回，请重新连接')
    const accessToken = field(body.access_token)
    if (!ok || !accessToken) throw new Error('暂时无法刷新 Google 授权')
    const updated = { ...session, accessToken, refreshToken: field(body.refresh_token) || session.refreshToken,
      expiresAt: Date.now() + (Number(body.expires_in) || 3600) * 1000 }
    const current = await read()
    if (current?.accessToken === session.accessToken) await savePlatformAccountIfCurrent('youtube', updated, revision)
    return updated
  })()
  refreshing.set(key, task)
  try { return await task } finally { if (refreshing.get(key) === task) refreshing.delete(key) }
}

async function library(path: 'playlists' | 'playlistItems', params: Record<string, string>) {
  const session = await read()
  if (!session) throw new PlatformAuthError('请先连接 Google 账号')
  let active = session.expiresAt < Date.now() + 60000 ? await refresh(session) : session
  return collectPages<any>(async cursor => {
    const query = { part: 'snippet,contentDetails', maxResults: 50, ...params, ...(cursor && { pageToken: cursor }) }
    let data
    try { data = await api(path, active.accessToken, query) } catch (error) {
      if (!(error instanceof PlatformAuthError) || active !== session) throw error
      active = await refresh(session)
      data = await api(path, active.accessToken, query)
    }
    return { items: data.items, next: field(data.nextPageToken) }
  })
}

const cover = (snippet: any) => httpsCover(snippet?.thumbnails?.medium?.url ?? snippet?.thumbnails?.default?.url)
export const youtubeLibrary: PlatformLibrary = {
  async user() { return (await read())?.user ?? null },
  async logout() { await savePlatformAccount('youtube', null); await webMusicCookies('youtube', true) },
  async playlists() {
    if ((await readPlatformAccount<YouTubeWebSession>('youtube'))?.kind === 'web') return listYouTubeWebPlaylists()
    const rows = await library('playlists', { mine: 'true' })
    return rows.flatMap((row): PlatformPlaylist[] => {
      const id = field(row.id)
      const name = field(row.snippet?.title)
      if (!id || !name) return []
      const count = field(row.contentDetails?.itemCount)
      return [{ id, name, cover: cover(row.snippet), count: count ? Number(count) : undefined, kind: 'YouTube 账号歌单',
        url: `https://music.youtube.com/playlist?list=${encodeURIComponent(id)}` }]
    })
  },
  async tracks(playlist) {
    if ((await readPlatformAccount<YouTubeWebSession>('youtube'))?.kind === 'web') return listYouTubeWebTracks(playlist)
    const rows = await library('playlistItems', { playlistId: playlist.id })
    return rows.flatMap((row): PlatformTrack[] => {
      const id = field(row.contentDetails?.videoId ?? row.snippet?.resourceId?.videoId)
      const name = field(row.snippet?.title)
      if (!id || !name || name === 'Private video' || name === 'Deleted video') return []
      return [{ id, name, artist: field(row.snippet?.videoOwnerChannelTitle), cover: cover(row.snippet),
        url: `https://music.youtube.com/watch?v=${encodeURIComponent(id)}` }]
    })
  },
}
