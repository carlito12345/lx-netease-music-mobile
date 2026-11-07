import { NativeModules } from 'react-native'
import { stringMd5 } from 'react-native-quick-md5'
import { getQishuiUser } from '@/core/qishui'
import { toNewMusicInfo } from '@/utils'

const endpoint = NativeModules.VinActivation?.playlistShareUrl as string | undefined
export const playlistShareEnabled = !!endpoint
const shortCodeLength = 6
const codePattern = /^(?:[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}|[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{10})$/
const publicCover = /^https:\/\/(?:[a-z\d-]+\.)+(?:douyinpic\.com|music\.126\.net|gtimg\.cn|kuwo\.cn|kugou\.com|migu\.cn|miguvideo\.com)\/[^\s\\]*$/i
const idPattern = /^[a-z\d_.:-]{1,128}$/i
const qualities = ['128k', '320k', 'flac', 'hires', 'atmos', 'atmos_plus', 'master'] as const
const sources = ['wy', 'tx', 'kw', 'kg', 'mg', 'git', 'qishui'] as const
type Source = typeof sources[number]

type Track = {
  source: Source
  songId: string | number
  name: string
  singer?: string
  album?: string
  duration?: string | null
  cover?: string
  albumId?: string | number
  albumMid?: string
  mediaMid?: string
  numericId?: number
  hash?: string
  copyrightId?: string
  qualities?: Partial<Record<LX.Quality, string | true>>
}
type SharedPlaylist = { title: string, tracks: Track[], expires?: number }
type ShareCode = { code: string, expires: number }

const imageUrl = (url?: string | null) => url && url.length <= 1024 && publicCover.test(url) ? url : undefined
const isId = (value: unknown): value is string | number => typeof value === 'string' ? idPattern.test(value) : typeof value === 'number' && Number.isSafeInteger(value) && value > 0
export const normalizePlaylistShareCode = (value: string) => value.trim().toUpperCase().replace(/[\s-]+/g, '')

function portableTrack(track: LX.Music.MusicInfo): Track | null {
  const { meta, name, singer, interval } = track
  if (!isId(meta.songId) || !name.trim()) return null
  const base = { songId: meta.songId, name, singer, album: meta.albumName, duration: interval, cover: imageUrl(meta.picUrl) }
  if (track.source === 'local') {
    return track.meta.qishui && /^\d+$/.test(String(meta.songId)) ? { ...base, source: 'qishui' } : null
  }
  const online = { ...base, source: track.source, albumId: track.meta.albumId,
    qualities: Object.fromEntries(qualities.filter(type => !!track.meta._qualitys?.[type]).map(type => [type, true as const])) }
  switch (track.source) {
    case 'tx': return { ...online, albumMid: track.meta.albumMid, mediaMid: track.meta.strMediaMid, numericId: track.meta.id }
    case 'kg': return { ...online, hash: track.meta.hash, qualities: Object.fromEntries(qualities.flatMap(type => {
      const hash = track.meta._qualitys?.[type]?.hash
      return hash && idPattern.test(hash) ? [[type, hash]] : []
    })) }
    case 'mg': return { ...online, copyrightId: track.meta.copyrightId }
    default: return online
  }
}

async function request(body: object) {
  if (!endpoint) throw new Error('当前安装包未配置歌单分享服务')
  const controller = new AbortController()
  const timer = setTimeout(() => { controller.abort() }, 12000)
  try {
    const response = await fetch(endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: controller.signal,
    })
    const data = await response.json().catch(() => null)
    if (!response.ok) throw new Error(typeof data?.error === 'string' ? data.error : '歌单分享服务暂不可用')
    if (!data || typeof data !== 'object') throw new Error('歌单分享服务返回异常')
    return data
  } finally { clearTimeout(timer) }
}

export async function createPlaylistShare(title: string, music: LX.Music.MusicInfo[]) {
  const tracks = music.flatMap(track => {
    const portable = portableTrack(track)
    return portable ? [portable] : []
  })
  if (!tracks.length) throw new Error('歌单里没有可分享的在线曲目')
  if (tracks.length > 500) throw new Error('一次最多分享 500 首在线歌曲，请先拆分歌单')
  const result = await request({ action: 'create', title, tracks, codeLength: shortCodeLength }) as ShareCode
  if (typeof result.code !== 'string' || !codePattern.test(result.code) || !Number.isFinite(result.expires)) throw new Error('未收到有效的分享码')
  return { ...result, shared: tracks.length, skipped: music.length - tracks.length }
}

export async function extractPlaylistShare(value: string) {
  const code = normalizePlaylistShareCode(value)
  if (!codePattern.test(code)) throw new Error('请输入 6 位分享码，旧版分享码为 10 位')
  const result = await request({ action: 'extract', code }) as SharedPlaylist
  if (typeof result.title !== 'string' || !Array.isArray(result.tracks) || result.tracks.length > 500) throw new Error('分享歌单数据不完整')
  const short = code.length === shortCodeLength
  if (short && !Number.isSafeInteger(result.expires)) throw new Error('分享歌单数据不完整')
  const user = result.tracks.some(track => track?.source === 'qishui') ? await getQishuiUser().catch(() => null) : null
  const list = new Map<string, LX.Music.MusicInfo>()
  for (const track of result.tracks) {
    if (!track || !sources.includes(track.source) || !isId(track.songId) || typeof track.name !== 'string' || !track.name.trim()) continue
    const meta = { songId: track.songId, albumName: track.album ?? '', picUrl: imageUrl(track.cover) }
    const base = { name: track.name, singer: track.singer ?? '', interval: track.duration ?? null }
    if (track.source === 'qishui') {
      if (!/^\d+$/.test(String(track.songId))) continue
      const id = `qishui:${user ? stringMd5(user.id) : 'shared'}:${track.songId}`
      list.set(id, { id, source: 'local', ...base, meta: { ...meta, filePath: '', ext: '', qishui: { accountId: user?.id ?? '' } } })
      continue
    }
    const types = qualities.flatMap(type => {
      const value = track.qualities?.[type]
      if (value === true) return [{ type, size: null }]
      return typeof value === 'string' && idPattern.test(value) ? [{ type, hash: value, size: null }] : []
    })
    const music = toNewMusicInfo({
      ...base, source: track.source, songmid: track.songId, songId: track.numericId, albumName: meta.albumName, img: meta.picUrl,
      albumId: track.albumId, albumMid: track.albumMid, strMediaMid: track.mediaMid, copyrightId: track.copyrightId,
      hash: track.hash, types, _types: Object.fromEntries(types.map(({ type, ...info }) => [type, info])),
    })
    list.set(music.id, music)
  }
  if (!list.size) throw new Error('分享歌单没有可导入的歌曲')
  const importId = `userlist_share_${short ? `${code}_${result.expires}` : code}`
  return { code, importId, title: result.title, tracks: [...list.values()], skipped: result.tracks.length - list.size }
}
