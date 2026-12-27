import { NativeModules } from 'react-native'
import { formatPlayTime } from '@/utils/common'

export const QQ_MUSIC_LOGIN_URL = 'https://y.qq.com/n/ryqq/profile'
export const QQ_MUSIC_DESKTOP_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const cookieNames = ['uin', 'qqmusic_uin', 'wxuin', 'login_type', 'qm_keyst', 'qqmusic_key', 'music_key', 'wxskey', 'skey'] as const
const bridge = () => NativeModules.CryptoModule
const numeric = (value: unknown) => /^\d+$/.test(String(value ?? '')) ? String(value) : ''

export type QQMusicPlaylist = { id: string, name: string, kind: 'liked' | 'created' | 'collected' }
type Account = { uin: string, key: string, cookie: string }

export function parseQQMusicCookie(cookies: Record<string, string | undefined>): Account | null {
  const first = cookies.login_type === '2' ? cookies.wxuin : cookies.uin
  const uin = numeric((first || cookies.qqmusic_uin || cookies.uin || cookies.wxuin || '').replace(/^o0*/, ''))
  const key = cookies.qm_keyst || cookies.qqmusic_key || cookies.music_key || cookies.wxskey
  if (!uin || Number(uin) === 0 || !key || /[;\r\n]/.test(key)) return null
  const cookie = cookieNames.flatMap(name => {
    const value = cookies[name]
    return value && !/[;\r\n]/.test(value) ? [`${name}=${value}`] : []
  }).join('; ')
  return { uin, key, cookie }
}

async function stored() {
  const cookie: string | null = await bridge().readQQMusicAccount()
  return cookie ? parseQQMusicCookie(Object.fromEntries(cookie.split('; ').map(part => {
    const index = part.indexOf('=')
    return [part.slice(0, index), part.slice(index + 1)]
  }))) : null
}

export async function getQQMusicUser() { return (await stored())?.uin ?? null }
export async function getQQMusicPlaybackSession() { return (await stored())?.cookie ?? '' }
export async function logoutQQMusic() { await bridge().saveQQMusicAccount(null) }

async function request(account: Account, url: string, body?: object) {
  let response: { status: number, body?: string }
  try { response = await bridge().requestQQMusic(url, body ? JSON.stringify(body) : null, account.cookie) }
  catch { throw new Error('无法连接 QQ 音乐，请检查网络') }
  if (response.status === 401 || response.status === 403) throw new Error('QQ 音乐授权已失效，请重新扫码')
  if (response.status !== 200) throw new Error(`QQ 音乐暂不可用（HTTP ${response.status}）`)
  try { return JSON.parse(response.body ?? '') }
  catch { throw new Error('QQ 音乐返回了无法识别的数据') }
}

function checkCode(...codes: unknown[]) {
  const code = codes.find(value => value != null && Number(value) !== 0)
  if (code === undefined) return
  if ([301, 1000, 104400, 104401].includes(Number(code))) throw new Error('QQ 音乐授权已失效，请重新扫码')
  throw new Error(`QQ 音乐拒绝了请求（${String(code)}）`)
}

const playFiles: Partial<Record<LX.Quality, [string, string]>> = {
  '128k': ['M500', 'mp3'],
  '320k': ['M800', 'mp3'],
  flac: ['F000', 'flac'],
}
const playGuid = String(Math.floor(Math.random() * 9000000000 + 1000000000))

export async function getQQMusicAccountStream(music: LX.Music.MusicInfo_tx, quality: LX.Quality) {
  const account = await stored()
  const file = playFiles[quality]
  const mid = String(music.meta.songId)
  const mediaMid = music.meta.strMediaMid || mid
  if (!account || !file || !/^[a-z\d]{1,32}$/i.test(mid) || !/^[a-z\d]{1,32}$/i.test(mediaMid)) return null
  const filename = `${file[0]}${mediaMid}.${file[1]}`
  const result = await request(account, 'https://u.y.qq.com/cgi-bin/musicu.fcg', {
    comm: { uin: account.uin, format: 'json', ct: 24, cv: 4747474, platform: 'yqq.json', authst: account.key },
    play: {
      module: 'music.vkey.GetVkey', method: 'UrlGetVkey',
      param: { guid: playGuid, songmid: [mid], songtype: [0], uin: account.uin, loginflag: 1, platform: '20', filename: [filename] },
    },
  })
  const play = result?.play
  checkCode(result?.code, play?.code)
  const item = play?.data?.midurlinfo?.[0]
  if (!item || !String(item.purl ?? '').startsWith(`${filename}?`) || !/[?&]vkey=[a-z\d]/i.test(item.purl)) return null
  const base: string | undefined = Array.isArray(play.data.sip) ? play.data.sip
    .map((url: unknown) => String(url).replace(/^http:\/\//i, 'https://'))
    .find((url: string) => /^https:\/\/[\w.-]+\.(?:qqmusic\.qq\.com|music\.qq\.com|y\.qq\.com|gtimg\.cn)\/$/i.test(url)) : undefined
  return base && (await stored())?.cookie === account.cookie ? base + item.purl : null
}

async function listPage(account: Account, kind: 'created' | 'collected', offset: number) {
  const pageSize = 80
  const url = kind === 'created'
    ? `https://c.y.qq.com/rsc/fcgi-bin/fcg_user_created_diss?hostUin=0&hostuin=${account.uin}&sin=${offset}&size=${pageSize}&g_tk=5381&loginUin=${account.uin}&format=json&inCharset=utf8&outCharset=utf-8&notice=0&platform=yqq.json&needNewCode=0`
    : `https://c.y.qq.com/fav/fcgi-bin/fcg_get_profile_order_asset.fcg?ct=20&cid=205360956&userid=${account.uin}&reqtype=3&sin=${offset}&ein=${offset + pageSize - 1}`
  const result = await request(account, url)
  checkCode(result?.code, result?.data?.code, result?.data?.subcode)
  const data = result?.data
  const rows = kind === 'created' ? data?.disslist : data?.cdlist
  if (!Array.isArray(rows)) throw new Error('QQ 音乐没有返回歌单列表')
  const count = Number(data.total ?? data.totalnum ?? data.total_num)
  return { rows, more: Number.isSafeInteger(count) ? offset + rows.length < count : rows.length >= pageSize }
}

async function readLists(account: Account, kind: 'created' | 'collected') {
  const lists = new Map<string, QQMusicPlaylist>()
  let offset = 0
  for (let page = 0; page < 100; page++) {
    const { rows, more } = await listPage(account, kind, offset)
    const before = lists.size
    for (const row of rows) {
      const liked = kind === 'created' && Number(row.dirid) === 201
      const id = liked ? '201' : numeric(row.dissid || row.tid || row.id || row.diss_id)
      const name = String(row.diss_name || row.dissname || row.name || (liked ? '我喜欢的音乐' : '')).trim()
      if (id && name && Number(row.dirid) !== 202) lists.set(id, { id, name, kind: liked ? 'liked' : kind })
    }
    if (!more) return [...lists.values()]
    if (!rows.length || lists.size === before) break
    offset += rows.length
  }
  throw new Error('QQ 音乐歌单分页未完成，请重试')
}

async function tracksPage(account: Account, list: QQMusicPlaylist, offset: number, count = 100) {
  const liked = list.kind === 'liked'
  const result = await request(account, 'https://u.y.qq.com/cgi-bin/musicu.fcg', {
    comm: { uin: account.uin, format: 'json', ct: 19, cv: 0, authst: account.key },
    playlist: {
      module: 'music.srfDissInfo.DissInfo', method: 'CgiGetDiss',
      param: { disstid: liked ? 0 : Number(list.id), dirid: liked ? 201 : 0,
        tag: true, song_begin: offset, song_num: count, userinfo: true, orderlist: true, onlysonglist: false },
    },
  })
  const data = result?.playlist?.data
  checkCode(result?.code, result?.playlist?.code, data?.code, data?.subcode)
  if (!Array.isArray(data?.songlist)) throw new Error('QQ 音乐没有返回歌单曲目')
  return data
}

export async function saveQQMusicCookie(account: Account, active: () => boolean) {
  // A private playlist confirms the session before it replaces the previous account.
  await tracksPage(account, { id: '201', name: '我喜欢的音乐', kind: 'liked' }, 0, 1)
  if (active()) await bridge().saveQQMusicAccount(account.cookie)
}

export async function listQQMusicPlaylists() {
  const account = await stored()
  if (!account) throw new Error('请先登录 QQ 音乐')
  const results = await Promise.allSettled([readLists(account, 'created'), readLists(account, 'collected')])
  if ((await stored())?.cookie !== account.cookie) throw new Error('QQ 音乐账号已切换')
  const [created, collected] = results
  if (created.status === 'rejected' && collected.status === 'rejected') throw created.reason
  const lists = new Map<string, QQMusicPlaylist>()
  for (const result of results) {
    if (result.status === 'fulfilled') {
      for (const list of result.value) if (!lists.has(list.id)) lists.set(list.id, list)
    }
  }
  if (![...lists.values()].some(list => list.kind === 'liked')) {
    lists.set('201', { id: '201', name: '我喜欢的音乐', kind: 'liked' })
  }
  return {
    lists: [...lists.values()].sort((a, b) => Number(b.kind === 'liked') - Number(a.kind === 'liked')),
    partial: results.some(result => result.status === 'rejected'),
  }
}

function trackFromRow(row: any): LX.Music.MusicInfo_tx[] {
  const track = row?.songInfo ?? row?.songinfo ?? row
  const mid = String(track?.mid ?? track?.songmid ?? '')
  const name = String(track?.title || track?.name || track?.songname || '').trim()
  if (!/^[a-z\d]+$/i.test(mid) || !name) return []
  const albumMid = String(track.album?.mid ?? track.albummid ?? '')
  const singerMid = String(track.singer?.[0]?.mid ?? '')
  const coverKey = /^[a-z\d]+$/i.test(albumMid) ? `T002R500x500M000${albumMid}`
    : /^[a-z\d]+$/i.test(singerMid) ? `T001R500x500M000${singerMid}` : ''
  const mediaMid = String(track.file?.media_mid ?? track.strMediaMid ?? mid)
  const songId = Number(track.id ?? track.songid)
  return [{
    id: `tx_${mid}`, name, source: 'tx',
    singer: Array.isArray(track.singer) ? track.singer.map((artist: any) => artist?.name).filter(Boolean).join('、') : '',
    interval: Number(track.interval) > 0 ? formatPlayTime(Number(track.interval)) : null,
    meta: {
      songId: mid, id: Number.isSafeInteger(songId) ? songId : undefined,
      strMediaMid: mediaMid, albumMid, albumId: albumMid, albumName: String(track.album?.name ?? track.albumname ?? ''),
      picUrl: coverKey ? `https://y.gtimg.cn/music/photo_new/${coverKey}.jpg` : undefined,
      qualitys: [], _qualitys: {},
    },
  }]
}

export async function getQQMusicPlaylist(list: QQMusicPlaylist) {
  const account = await stored()
  if (!account) throw new Error('请先登录 QQ 音乐')
  const tracks = new Map<string, LX.Music.MusicInfo_tx>()
  let offset = 0
  for (let page = 0; page < 100; page++) {
    const data = await tracksPage(account, list, offset)
    const rows: any[] = data.songlist
    const before = tracks.size
    for (const track of rows.flatMap(trackFromRow)) tracks.set(track.id, track)
    offset += rows.length
    const total = Number(data.total_song_num ?? data.dirinfo?.total_song_num)
    const marker = data.hasmore ?? data.hasMore
    const more = marker == null ? (Number.isSafeInteger(total) ? offset < total : rows.length >= 100) : Number(marker) > 0
    if (!more) {
      if ((await stored())?.cookie !== account.cookie) throw new Error('QQ 音乐账号已切换')
      return { id: `userlist_tx_${account.uin}_${list.kind}_${list.id}`, name: list.name, tracks: [...tracks.values()] }
    }
    if (!rows.length || tracks.size === before) break
  }
  throw new Error('QQ 音乐歌单曲目未读取完整，请重试')
}
