import { NativeModules } from 'react-native'
import { stringMd5 } from 'react-native-quick-md5'
import { getData, saveData } from '@/plugins/storage'
import { formatPlayTime } from '@/utils/common'
import { field, PlatformAuthError, readPlatformAccount, savePlatformAccount, platformAccountRevision, type PlatformLibrary, type PlatformPlaylist, type PlatformTrack } from './platformAccounts'

type Account = { id: string, token: string, name: string, device: string }
type Ticket = { key: string, device: string, expiresAt: number, revision: number }
let deviceTask: Promise<string> | undefined
const device = () => deviceTask ?? (deviceTask = getData<string>('bodian.device.v1').then(async saved => {
  if (saved && /^[a-f0-9]{32}$/.test(saved)) return saved
  const value = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('')
  await saveData('bodian.device.v1', value); return value
}))
const query = (params: Record<string, string | number>) => Object.entries(params).map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value)).replace(/%20/g, '+')}`).join('&')

/** 波点桌面接口协议参考 Folia / bodian-music-api；MD5 为平台要求的请求签名。 */
export function bodianSignature(path: string, encodedQuery: string, body: string) {
  const sorted = [...encodedQuery].filter(char => /[a-z0-9]/i.test(char)).sort().join('')
  return stringMd5(`kuwotest${sorted}${body ? stringMd5(body + 'kuwotest') : ''}${path}`)
}
async function call(path: string, params: Record<string, string | number> = {}, options: { account?: Account | null, signed?: boolean, body?: object, method?: 'GET' | 'POST', device?: string } = {}) {
  const account = options.account, id = options.device ?? account?.device ?? await device()
  const fields: Record<string, string | number> = { ...params, uid: account?.id ?? '-1', token: account?.token ?? '' }
  const body = options.body === undefined ? '' : JSON.stringify(options.body)
  if (options.signed) { fields.timestamp = Date.now(); fields.sign = bodianSignature(path, query(fields), body) }
  const headers: Record<string, string> = { 'User-Agent': 'Dart/3.3 (dart:io)', plat: 'win', channel: 'W1', ver: '1.1.7', svrver: '13', 'api-ver': 'application/json', brand: 'Windows', net: 'wifi', devid: id, qimei36: id, 'Content-Type': 'application/json', 'Accept-Encoding': 'gzip' }
  if (account) { headers.uid = account.id; headers.token = account.token }
  const response = await NativeModules.CryptoModule.requestBodian(`https://bd-api.kuwo.cn${path}?${query(fields)}`, options.method ?? 'GET', body, headers)
  if (response.status === 401 || response.status === 403) throw new PlatformAuthError('波点授权已失效，请重新扫码')
  if (response.status !== 200) throw new Error(`波点音乐暂不可用（HTTP ${response.status}）`)
  let result: any
  try { result = JSON.parse(response.body) } catch { throw new Error('波点返回的数据无法读取，请重试') }
  if (Number(result.code) === 11012) throw new PlatformAuthError('波点授权已失效，请重新扫码')
  if (Number(result.code) === 407) throw new Error('波点音乐仅支持中国大陆网络，请检查网络后重试')
  if (Number(result.code) === 20018 && path.startsWith('/api/play/')) throw new BodianAudioUnavailable('波点暂未提供这首歌的播放地址')
  if (Number(result.code) !== 200) {
    const error = new Error(Number(result.code) === 11027 ? '等待手机确认' : `波点暂未接受请求（${field(result.code)}）`) as Error & { code?: number }
    error.code = Number(result.code); throw error
  }
  return result.data
}
export async function startBodianLogin() {
  const id = await device(), revision = platformAccountRevision('bodian')
  const data = await call('/api/ucenter/login/qrCode', {}, { signed: true, device: id })
  const key = field(data?.qrCode)
  if (!key || key.length > 1024) throw new Error('波点未返回有效二维码，请重试')
  return { ticket: { key, device: id, expiresAt: Date.now() + 300000, revision }, url: `https://bodian-oia.kuwo.cn/bodian/download.html?${query({ pageName: 'login_pc', pt: 3, id: key })}` }
}
export async function pollBodianLogin(ticket: Ticket) {
  if (Date.now() >= ticket.expiresAt || platformAccountRevision('bodian') !== ticket.revision) return { status: 'expired' as const }
  const options = { signed: true, device: ticket.device }
  const data = await call('/api/ucenter/login/qrCodeStatus', { qrCode: ticket.key }, options)
  if (Number(data?.status) === 1) return { status: 'waiting' as const }
  if (Number(data?.status) === 2) return { status: 'expired' as const }
  if (Number(data?.status) !== 3) throw new Error('波点扫码状态暂不可用，请重新生成二维码')
  let login: any
  try { login = await call('/api/ucenter/users/login', {}, { ...options, method: 'POST', body: { authType: 10, qrCode: ticket.key } }) }
  catch (error) { if ((error as { code?: number }).code === 11027) return { status: 'scanned' as const }; throw error }
  if (Date.now() >= ticket.expiresAt || platformAccountRevision('bodian') !== ticket.revision) return { status: 'expired' as const }
  const profile = login.userInfo ?? login.user ?? {}, identities = [login.uid, login.id, profile.uid, profile.id].filter(value => value != null).map(field)
  const id = identities[0], token = field(login.token)
  if (!id || !/^[1-9]\d{0,19}$/.test(id) || identities.some(value => value !== id) || !token || /[\r\n]/.test(token)) throw new Error('波点未返回完整账号信息，请重新授权')
  return { status: 'authorized' as const, account: { id, token, device: ticket.device, name: field(profile.nickname) || '波点用户' } }
}
async function account() {
  const saved = await readPlatformAccount<Account>('bodian')
  if (!saved?.id || !saved.token) throw new PlatformAuthError('请先登录波点音乐')
  return saved
}
const rows = (value: any): any[] => {
  if (Array.isArray(value)) return value
  if (Array.isArray(value?.playLists)) return value.playLists
  if (value && typeof value === 'object' && !Object.keys(value).length) return []
  throw new Error('波点歌单数据暂不可用，请重试')
}
async function playlists(): Promise<PlatformPlaylist[]> {
  const saved = await account(), user = { userId: saved.id, fromUid: saved.id }
  const [owned, liked] = await Promise.all([call('/api/service/playlist/userCreate', user, { account: saved }), call('/api/service/playlist/fond', user, { account: saved })])
  const result: PlatformPlaylist[] = [], seen = new Set<string>()
  const append = (raw: any, kind: string) => {
    const id = field(raw?.id ?? raw?.playListId), name = field(raw?.name ?? raw?.title)
    const source = Number(raw?.sourceType ?? (kind === '收藏的歌单' ? 4 : 5)), key = `${source}:${id}`
    if (!id || !name || seen.has(key) || ![1, 2, 3, 4, 5].includes(source)) return
    seen.add(key); result.push({ id, name, kind, source, count: Number.isFinite(Number(raw.musicNum ?? raw.musicCount ?? raw.musicCnt)) ? Number(raw.musicNum ?? raw.musicCount ?? raw.musicCnt) : undefined, cover: field(raw.pic ?? raw.cover ?? raw.img) || undefined })
  }
  rows(owned).forEach(row => { append(row, '创建的歌单') }); if (liked?.id) append({ ...liked, name: liked.name || '我喜欢的音乐' }, '我喜欢')
  for (let page = 1; page <= 200; page++) {
    const data = await call('/api/service/collect/4/list', { ...user, pn: page, rn: 100 }, { account: saved })
    const items = rows(data); items.forEach(row => { append(row, '收藏的歌单') })
    const total = Number(data?.total ?? data?.count)
    if (!items.length || (Number.isFinite(total) && total >= 0 ? page * 100 >= total : items.length < 100)) break
  }
  return result
}
async function tracks(playlist: PlatformPlaylist): Promise<PlatformTrack[]> {
  const saved = await account(), result: PlatformTrack[] = [], seen = new Set<string>()
  for (let page = 1; page <= 200; page++) {
    const data = await call(`/api/service/playlist/${encodeURIComponent(playlist.id)}/musicList`, { source: playlist.source ?? 5, pn: page, rn: 100 }, { account: saved })
    const items = Array.isArray(data?.list) ? data.list : []
    for (const row of items) {
      const id = field(row.musicId ?? row.id), name = field(row.songName ?? row.name ?? row.musicName)
      if (!id || !name || seen.has(id)) continue
      seen.add(id)
      const artist = Array.isArray(row.artists) ? row.artists.map((artist: any) => field(artist.name)).filter(Boolean).join('、') : field(row.artist ?? row.artistName ?? row.singer), cover = field(row.albumPic ?? row.pic ?? row.cover)
      const duration = Number(row.duration ?? row.durationSeconds), album = field(row.album ?? row.albumName)
      const music: LX.Music.MusicInfoLocal = { id: `platform:bodian:${id}`, source: 'local', name, singer: artist, interval: duration > 0 ? formatPlayTime(duration) : null,
        meta: { songId: id, albumName: album, picUrl: cover, filePath: '', ext: '', platformTrack: { provider: 'bodian', id }, bodian: { freeSign: field(row.freeSign ?? row.fsig) } } }
      result.push({ id, name, artist, cover, album, duration, music })
    }
    const total = Number(data?.total ?? data?.count)
    if (!items.length || (Number.isFinite(total) ? page * 100 >= total : items.length < 100)) return result
  }
  throw new Error('波点歌单未读取完整，请重试')
}
export class BodianAudioUnavailable extends Error {}
export async function getBodianStream(music: LX.Music.MusicInfoLocal, quality: LX.Quality = '320k') {
  const saved = await account(), musicId = music.meta.platformTrack?.id ?? field(music.meta.songId), freeSign = music.meta.bodian?.freeSign ?? ''
  if (!/^[1-9]\d{0,19}$/.test(musicId) || !Number.isSafeInteger(Number(musicId))) throw new BodianAudioUnavailable('这首波点歌曲暂不可用')
  const right = await call('/api/play/music/v2/checkRight', { musicId, freeSign }, { account: saved, signed: true, body: { musicId: Number(musicId), freeSign } })
  if (Number(right?.status) === 3) throw new BodianAudioUnavailable('当前波点账号仅可试听，可使用其他已启用音源匹配播放')
  if (Number(right?.status) === 7 || right?.status == null) throw new BodianAudioUnavailable('当前波点账号暂无这首歌的播放权限')
  const format = quality === '128k' ? { format: 'mp3', br: '128kmp3' } : quality === '320k' ? { format: 'mp3', br: '320kmp3' } : { format: 'flac', br: '2000kflac' }
  const body = { devId: saved.device, musicId: Number(musicId), ...format, freeSign }
  const data = await call('/api/play/music/v2/audioUrl', body, { account: saved, signed: true, body })
  const url = field(data?.audioHttpsUrl || data?.audioUrl)
  if (!/^https?:\/\/[a-z\d.-]+(?::\d+)?\//i.test(url) || /[\r\n]/.test(url)) throw new BodianAudioUnavailable('波点未返回可用播放地址')
  return url
}
export const bodianLibrary: PlatformLibrary = {
  user: async () => { const value = await readPlatformAccount<Account>('bodian'); return value?.id && value.token ? { id: value.id, name: value.name } : null },
  logout: async () => { await savePlatformAccount('bodian', null) }, playlists, tracks,
}
