import { NativeModules } from 'react-native'
import { stringMd5 } from 'react-native-quick-md5'
import { decodeName, formatPlayTime, toNewMusicInfo } from '@/utils'
import { collectPages, field, form, httpsCover, platformJson, platformText, PlatformAuthError, readPlatformAccount, savePlatformAccount, type PlatformLibrary, type PlatformPlaylist, type PlatformTrack, type PlatformUser } from './platformAccounts'

type Account = PlatformUser & { sid?: string, device?: string }
type Ticket = { key: string, state: string, expiresAt: number }
const read = () => readPlatformAccount<Account>('kw')
const pageSize = 100
const webHeaders = { Referer: 'https://www.kuwo.cn/', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0.0.0 Safari/537.36' }

// The official Kuwo website uses its WeChat app ID and callback for web login.
export async function startKuwoLogin() {
  const state = stringMd5(`${Date.now()}:${Math.random()}`)
  const redirect = 'https://i.kuwo.cn/US/platform/WeixinCallback.jsp?f=web&callbackUrl=https%3A%2F%2Fwww.kuwo.cn%2Fcallback'
  const url = `https://open.weixin.qq.com/connect/qrconnect?${form({
    appid: 'wx41c1275bb3e28427', response_type: 'code', scope: 'snsapi_login', redirect_uri: redirect, state,
  })}#wechat_redirect`
  const { ok, body } = await platformText(url, { headers: webHeaders })
  const key = /\/connect\/qrcode\/([A-Za-z0-9_-]+)/.exec(body)?.[1]
  if (!ok || !key) throw new Error('微信没有返回酷我授权二维码')
  return { ticket: { key, state, expiresAt: Date.now() + 180000 }, url: `https://open.weixin.qq.com/connect/qrcode/${key}` }
}

export async function pollKuwoLogin(ticket: Ticket) {
  if (Date.now() >= ticket.expiresAt) return { status: 'expired' as const }
  const url = `https://long.open.weixin.qq.com/connect/l/qrconnect?${form({ uuid: ticket.key, _: Date.now() })}`
  const { ok, body } = await platformText(url, { headers: webHeaders })
  const status = /wx_errcode\s*=\s*(\d+)/.exec(body)?.[1]
  if (!ok) throw new Error('微信授权状态暂不可用')
  if (status === '408') return { status: 'waiting' as const }
  if (status === '404') return { status: 'scanned' as const }
  if (status === '402') return { status: 'expired' as const }
  if (status === '403') throw new Error('已在微信取消酷我授权')
  const code = /wx_code\s*=\s*['"]([\w-]+)['"]/.exec(body)?.[1]
  if (status !== '405' || !code) throw new Error('微信返回了未知的酷我授权状态')
  const result = await NativeModules.CryptoModule.finishKuwoLogin(code)
  const id = field(result.cookies?.userid)
  const rawSid = field(result.cookies?.websid || result.cookies?.sid)
  const sid = decodeURIComponent(rawSid).split(',')[0].trim()
  if (!/^\d+$/.test(id) || !sid || sid === '0') throw new Error('酷我未签发会话，请确认已授权并重试')
  const account: Account = { id, sid, device: ticket.state, name: '酷我音乐用户' }
  return { status: 'authorized' as const, account }
}

async function request(fields: Record<string, string | number>, account?: Account) {
  const prod = 'kwplayer_ar_12.2.2.0'
  const device = account?.device ?? ''
  const session = account?.sid && {
    uid: account.id, sid: account.sid, plat: 'ar', prod, source: `${prod}_newpcguanwangmobile.apk`,
    devid: device, user: device, imei: device, corp: 'kuwo', recommend: 1, ttime: Date.now(),
    locationid: 1, approval: 'false', allpay: 0, notrace: 1,
  }
  const { ok, body } = await platformJson(`https://nplserver.kuwo.cn/pl.svc?${form({
    rn: pageSize, encode: 'utf8', keyset: 'pl2012', identity: 'kuwo', pcmp4: 1, vipver: 'MUSIC_9.0.5.0_W1', newver: 1, ...session, ...fields,
  })}`)
  if (account?.sid && (Number(body.errcode) !== 0 || (body.uid && field(body.uid) !== account.id))) {
    throw new PlatformAuthError('酷我歌单接口未接受此会话，请重新授权或改用 UID')
  }
  if (!ok || (body.result && body.result !== 'ok')) throw new Error('酷我未返回歌单，请稍后重试')
  return body
}

async function publicPlaylists(id: string) {
  return collectPages<PlatformPlaylist>(async cursor => {
    const page = Number(cursor)
    const data = await request({ op: 'getlistbyuid', uid: id, pn: page })
    if (!Array.isArray(data.plist)) throw new Error('无法读取这个 UID 的酷我公开歌单')
    const items = data.plist.flatMap((row: any): PlatformPlaylist[] => {
      const id = field(row.id)
      if (!id || row.hidden || !row.ispub) return []
      const count = field(row.musicnum)
      return [{ id, name: decodeName(field(row.title)) || '酷我歌单', kind: '公开歌单', count: count ? Number(count) : undefined,
        cover: httpsCover(row.pic), url: `https://www.kuwo.cn/playlist_detail/${id}` }]
    })
    return { items, next: data.plist.length === pageSize ? String(page + 1) : undefined }
  }, '0')
}

export async function connectKuwoProfile(input: string, active: () => boolean) {
  const id = input.trim()
  if (!/^\d{1,20}$/.test(id) || !/[1-9]/.test(id)) throw new Error('请输入酷我数字 UID')
  const playlists = await publicPlaylists(id)
  if (!active()) return null
  await savePlatformAccount('kw', { id, name: `酷我 UID ${id}`, publicOnly: true })
  return playlists
}

export const kuwoLibrary: PlatformLibrary = {
  async user() {
    const account = await read()
    return account ? { id: account.id, name: account.name, publicOnly: !account.sid } : null
  },
  logout: () => savePlatformAccount('kw', null),
  async playlists() {
    const profile = await read()
    if (!profile) throw new Error('请先添加酷我公开歌单来源')
    if (!profile.sid) return publicPlaylists(profile.id)
    const data = await request({ op: 'pl3_getuserlists' }, profile)
    if (!Array.isArray(data.plist)) throw new Error('酷我没有返回账号歌单')
    return data.plist.flatMap((row: any): PlatformPlaylist[] => {
      const id = field(row.id)
      if (!id || !['GENERAL', 'MYFAVORITE'].includes(row.type)) return []
      const count = field(row.musicnum)
      return [{ id, name: decodeName(field(row.title)) || '酷我歌单', kind: row.type === 'MYFAVORITE' ? '我喜欢' : '自建歌单',
        count: count ? Number(count) : undefined, cover: httpsCover(row.pic) }]
    })
  },
  async tracks(playlist) {
    const profile = await read()
    let rows: any[]
    if (profile?.sid) {
      const data = await request({ op: 'pl3_getlist', pid: playlist.id, sig: 0, pn: 0 }, profile)
      if (!Array.isArray(data.info?.musiclist)) throw new Error('酷我未返回账号歌单的曲目')
      rows = data.info.musiclist
    } else {
      rows = await collectPages<any>(async cursor => {
        const page = Number(cursor)
        const data = await request({ op: 'getlistinfo', pid: playlist.id, pn: page })
        if (data.ispub === false) throw new Error('这张酷我歌单不再公开')
        if (!Array.isArray(data.musiclist)) throw new Error('酷我未返回这张歌单的曲目')
        const total = Number(data.total)
        const items = data.musiclist
        const next = items.length > 0 && (Number.isFinite(total) ? (page * pageSize + items.length) < total : items.length === pageSize)
        return { items, next: next ? String(page + 1) : undefined }
      }, '0')
    }
    return rows.flatMap((row): PlatformTrack[] => {
      const id = field(row.rid ?? row.id).replace(/^MUSIC_/, '')
      const name = decodeName(field(row.name || row.displaysongname))
      if (!/^\d+$/.test(id) || !name) return []
      const artist = decodeName(field(row.artist || row.displayartistname))
      const cover = httpsCover(row.albumpic || row.musicPic)
      const music = toNewMusicInfo({ source: 'kw', songmid: id, name, singer: artist, img: cover,
        albumId: row.albumid, albumName: field(row.album), interval: row.duration ? formatPlayTime(Number(row.duration)) : '' }) as LX.Music.MusicInfoOnline
      return [{ id, name, artist, cover, music }]
    })
  },
}
