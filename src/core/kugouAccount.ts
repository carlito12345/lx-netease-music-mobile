import { Buffer } from '@craftzdog/react-native-buffer'
import { NativeModules } from 'react-native'
import { stringMd5 } from 'react-native-quick-md5'
import { decodeName, formatPlayTime, toNewMusicInfo } from '@/utils'
import { collectPages, field, form, httpsCover, platformBytes, platformJson, PlatformAuthError, readPlatformAccount, savePlatformAccount, type PlatformLibrary, type PlatformPlaylist, type PlatformTrack, type PlatformUser } from './platformAccounts'

type Account = PlatformUser & { token: string, device: string }
type Ticket = { key: string, device: string, expiresAt: number }
const read = () => readPlatformAccount<Account>('kg')
export async function getKugouPlaybackSession() { return (await read())?.token ?? '' }
const qrPage = 'https://h5.kugou.com/apps/loginQRCode/html/index.html'
const gateway = 'https://gateway.kugou.com'
const qrServer = 'https://login-user.kugou.com'
const pageSize = 30
const androidSalt = 'OIlwieks28dk2k092lksi2UIkp'
const trackerRouter = 'trackercdngz.kugou.com'
type Fields = Record<string, string | number>

function signedRequest(fields: Fields, device: string, body = '', web = false) {
  const params: Fields = { dfid: '-', mid: device, uuid: '-', appid: 1005, clientver: 20489, clienttime: Math.floor(Date.now() / 1000), ...fields }
  const salt = web ? 'NVPh5oo715z5DIWAeQlhMDsWXXQV4hwt' : androidSalt
  const signature = stringMd5(salt + Object.keys(params).sort().map(key => `${key}=${params[key]}`).join('') + body + salt)
  return {
    query: form({ ...params, signature }),
    headers: { dfid: String(params.dfid), mid: device, clienttime: String(params.clienttime), 'kg-rc': '1', 'kg-thash': '5d816a0',
      'kg-rec': '1', 'kg-rf': 'B9EDA08A64250DEFFBCADDEE00F8F25F' },
  }
}

// KuGouMusicApi (MIT) uses these protocol constants for web QR and Android library requests.
async function request(path: string, fields: Fields, device: string, web = false, data?: object, router?: string) {
  const body = data && JSON.stringify(data)
  const { query, headers } = signedRequest(fields, device, body, web)
  const response = await platformJson(`${web ? qrServer : gateway}${path}?${query}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      ...headers,
      ...(body && { 'content-type': 'application/json', 'x-router': 'cloudlist.service.kugou.com' }),
      ...(router && { 'x-router': router }),
    },
    body,
  })
  const code = Number(response.body.error_code ?? response.body.errcode ?? 0)
  if (response.status === 401 || (!web && code === 152)) throw new PlatformAuthError('酷狗登录已失效，请重新扫码')
  if (!response.ok || code || Number(response.body.status) === 0) {
    throw new Error(`酷狗未接受请求（${code || response.status}）`)
  }
  return response.body.data ?? response.body
}

// Public RSA key and signed-device envelope documented by KuGouMusicApi.
const devicePublicKey = 'MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQDIAG7QOELSYoIJvTFJhMpe1s/gbjDJX51HBNnEl5HXqTW6lQ7LC8jr9fWZTwusknp+sVGzwd40MwP6U5yDE27M/X1+UR4tvOGOqp94TJtQ1EPnWGWXngpeIW5GxoQGao1rmYWAu6oi1z9XkChrsUdC6DJE5E221wf/4WLFxwAtRQIDAQAB'
const toBase64 = (value: string) => Buffer.from(value, 'utf8').toString('base64')
let deviceSession: { token: string, value: Promise<string> } | undefined

async function registerDevice(account: Account) {
  const random = stringMd5(`${account.device}:${Date.now()}:${Math.random()}`).slice(0, 6)
  const digest = stringMd5(random)
  const key = toBase64(digest.slice(0, 16))
  const iv = toBase64(digest.slice(16))
  const crypto = NativeModules.CryptoModule
  const deviceInfo = { uuid: account.device, imei: account.device, brand: 'Android', manufacturer: 'Android', device: 'LX Music' }
  const [body, envelope]: string[] = await Promise.all([
    crypto.aesEncrypt(toBase64(JSON.stringify(deviceInfo)), key, iv, 'AES/CBC/PKCS7Padding'),
    crypto.rsaEncrypt(toBase64(JSON.stringify({ aes: random, uid: account.id, token: account.token })), devicePublicKey, 'RSA/ECB/PKCS1Padding'),
  ])
  if (!body || !envelope) throw new Error('酷狗播放设备凭证生成失败')
  const { query, headers } = signedRequest({ part: 1, platid: 1, p: Buffer.from(envelope, 'base64').toString('hex'), userid: account.id, token: account.token }, account.device, body)
  const result = await platformBytes(`https://userservice.kugou.com/risk/v3/r_register_dev?${query}`, {
    method: 'POST', body, headers: { ...headers, 'content-type': 'application/x-www-form-urlencoded' },
  })
  if (!result.ok || !result.body.byteLength) throw new Error('酷狗播放设备注册失败')
  const response: string = await crypto.aesDecrypt(Buffer.from(result.body).toString('base64'), key, iv, 'AES/CBC/PKCS7Padding')
  const dfid = field(JSON.parse(response)?.data?.dfid)
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(dfid)) throw new Error('酷狗未授予播放设备凭证')
  return dfid
}

function playbackDevice(account: Account) {
  if (deviceSession?.token === account.token) return deviceSession.value
  const value = registerDevice(account).catch(error => {
    if (deviceSession?.value === value) deviceSession = undefined
    throw error
  })
  deviceSession = { token: account.token, value }
  return value
}

const trackerQuality: Partial<Record<LX.Quality, string>> = { '128k': '128', '320k': '320', flac: 'flac' }

export async function getKugouAccountStream(music: LX.Music.MusicInfo_kg, quality: LX.Quality) {
  const account = await read()
  const target = trackerQuality[quality]
  const hash = field(music.meta._qualitys?.[quality]?.hash ?? music.meta.hash).toLowerCase()
  const albumAudioId = Number(music.meta.songId)
  if (!account || !target || !/^[a-f0-9]{32}$/.test(hash) || !Number.isSafeInteger(albumAudioId) || albumAudioId < 1) return null
  const dfid = await playbackDevice(account)
  const session = { userid: account.id, token: account.token, dfid, module_id: 51 }
  const profile = await request('/v1/user_verify', session, account.device, false, undefined, trackerRouter)
  const authorization = field(profile?.auth)
  if (!authorization) return null
  const track = await request('/v1/authorization', { ...session, hash, album_audio_id: albumAudioId, authorization, clientver: 11561 },
    account.device, false, undefined, trackerRouter)
  const auth = field(track?.auth)
  const openTime = field(track?.open_time)
  if (!auth || !openTime) return null
  const key = stringMd5(`${hash}57ae12eb6890223e355ccfcb74edf70d1005${account.device}${account.id}`)
  const result = await request('/tracker/v5/url', {
    ...session, hash, auth, key, open_time: openTime, album_audio_id: albumAudioId, album_id: Number(music.meta.albumId) || 0,
    area_code: 1, module: '', need_m: 0, ssa_flag: 'is_fromtrack', version: 11430, ptype: 0, need_ogg: 1,
    page_id: 151369488, mtype: 0, quality: target, behavior: 'play', pid: 2, cmd: 26,
    ppage_id: '463467626,350369493,788954147', clientver: 11561, pidversion: 3001, cdnBackup: 1,
  }, account.device)
  if ([result?.is_free_part, result?.is_trial, result?.is_preview, result?.free_part].some(value => value === true || Number(value) > 0)) return null
  const urls: unknown[] = Array.isArray(result?.url) ? result.url : [result?.url]
  const url = urls.map(httpsCover).find(value => value && /^https:\/\/(?:[\w-]+\.)*(?:kugou\.com|kgimg\.com|kugoucdn\.com)\/[^\s\\]+$/i.test(value))
  return url && (await read())?.token === account.token ? url : null
}

export async function startKugouLogin() {
  const device = stringMd5(`${Date.now()}:${Math.random()}`)
  const data = await request('/v2/qrcode', { appid: 1001, type: 1, plat: 4, qrcode_txt: `${qrPage}?appid=1005&`, srcappid: 2919 }, device, true)
  const key = field(data?.qrcode)
  if (!key) throw new Error('酷狗没有返回扫码凭证')
  return { ticket: { key, device, expiresAt: Date.now() + 180000 }, url: `${qrPage}?qrcode=${encodeURIComponent(key)}` }
}

export async function pollKugouLogin(ticket: Ticket) {
  if (Date.now() >= ticket.expiresAt) return { status: 'expired' as const }
  const data = await request('/v2/get_userinfo_qrcode', { plat: 4, srcappid: 2919, qrcode: ticket.key, dev: ticket.device }, ticket.device, true)
  switch (Number(data?.status)) {
    case 0: return { status: 'expired' as const }
    case 1: return { status: 'waiting' as const }
    case 2: return { status: 'scanned' as const }
    case 4: {
      const id = field(data.userid)
      const token = field(data.token)
      if (!id || !token) throw new Error('酷狗扫码成功，但授权信息不完整')
      return { status: 'authorized' as const, account: { id, token, device: ticket.device, name: field(data.nickname) || '酷狗音乐用户' } }
    }
    default: throw new Error('酷狗返回了未知的扫码状态')
  }
}

const cover = (value: unknown) => httpsCover(field(value).replace('{size}', '400'))
function rowsOf(data: any) {
  const rows = Array.isArray(data) ? data : data?.list ?? data?.lists ?? data?.info ?? data?.songs ?? data?.data
  if (!Array.isArray(rows)) throw new Error('酷狗歌单数据格式暂不可用')
  return rows
}

async function requireAccount() {
  const account = await read()
  if (!account) throw new PlatformAuthError('请先扫码登录酷狗音乐')
  return account
}

export const kugouLibrary: PlatformLibrary = {
  async user() {
    const account = await read()
    return account ? { id: account.id, name: account.name } : null
  },
  logout: async () => {
    deviceSession = undefined
    await savePlatformAccount('kg', null)
  },
  async playlists() {
    const account = await requireAccount()
    const userid = Number(account.id)
    const token = account.token
    const rows = await collectPages(async cursor => {
      const page = Number(cursor)
      const data = await request('/v7/get_all_list', { plat: 1, userid, token }, account.device, false,
        { userid, token, total_ver: 979, type: 2, page, pagesize: pageSize })
      const items = rowsOf(data)
      return { items, next: items.length === pageSize ? String(page + 1) : undefined }
    }, '1')
    return rows.flatMap((row): PlatformPlaylist[] => {
      const id = field(row.global_collection_id || row.list_create_gid || row.gid)
      if (!id) return []
      const name = decodeName(field(row.name || row.listname || row.specialname || row.list_name))
      if (Number(row.source) === 2 || row.musiclib_id) return []
      const count = field(row.count ?? row.song_count ?? row.m_count ?? row.songcount)
      const kind = /我喜欢|我最爱/.test(name) ? '我喜欢' : Number(row.type) > 0 ? '收藏歌单' : '自建歌单'
      return [{ id, name: name || '酷狗歌单', kind, cover: cover(row.pic ?? row.imgurl ?? row.cover), count: count ? Number(count) : undefined }]
    })
  },
  async tracks(playlist) {
    const account = await requireAccount()
    const rows = await collectPages(async cursor => {
      const offset = Number(cursor)
      const data = await request('/pubsongs/v2/get_other_list_file_nofilt', {
        area_code: 1, begin_idx: offset, plat: 1, type: 1, mode: 1, personal_switch: 1,
        extend_fields: 'abtags,hot_cmt,popularization', pagesize: pageSize, global_collection_id: playlist.id,
        userid: account.id, token: account.token,
      }, account.device)
      const items = rowsOf(data)
      const total = Number(data.total ?? data.count)
      const next = offset + items.length
      return { items, next: items.length > 0 && (Number.isFinite(total) ? next < total : items.length === pageSize) ? String(next) : undefined }
    }, '0')
    return rows.flatMap((row): PlatformTrack[] => {
      const hash = field(row.hash ?? row.audio_info?.hash ?? row.filehash ?? row.base?.hash).toLowerCase()
      const id = field(row.album_audio_id ?? row.base?.album_audio_id ?? row.audio_id ?? row.audioid)
      const [fileArtist, fileName] = field(row.filename).split(' - ', 2)
      const name = decodeName(field(row.songname || row.song_name || row.ori_audio_name || fileName || row.filename))
      const artist = decodeName(field(row.singername || row.author_name || (fileName && fileArtist)))
      if (!name || !(id || hash)) return []
      const pic = cover(row.pic ?? row.imgurl ?? row.cover ?? row.album_info?.img)
      const music = id && /^[a-f0-9]{32}$/.test(hash) ? toNewMusicInfo({
        source: 'kg', songmid: id, hash, name, singer: artist, img: pic,
        albumId: row.album_id, albumName: field(row.album_name), interval: row.duration ? formatPlayTime(Number(row.duration)) : '',
      }) as LX.Music.MusicInfoOnline : undefined
      return [{ id: id || hash, name, artist, cover: pic, music }]
    })
  },
}
