import { NativeModules } from 'react-native'
import { readPlatformAccount } from './platformAccounts'
import { normalizeYouTubeCookie, type YouTubeWebSession } from './youtubeWebAccount'
import { findPlatformMusic, platformSongTitle } from '@/utils/musicSdk/platformMatch'

type Audio = { url: string, userAgent: string, duration: number, expiresAt: number }
const headers = new Map<string, { userAgent: string, expiresAt: number }>()
export const isYouTubeAudioUrl = (url: string) => /^https:\/\/(?:[a-z0-9-]+\.)*googlevideo\.com\//i.test(url)
export class YouTubeAudioUnavailable extends Error {}
const accountCookie = async () => {
  const account = await readPlatformAccount<YouTubeWebSession>('youtube')
  return account?.kind === 'web' ? normalizeYouTubeCookie(account.cookie) : ''
}

export async function getYouTubeAudio(music: LX.Music.MusicInfoLocal, refresh = false) {
  const track = music.meta.platformTrack
  if (track?.provider !== 'youtube' || !/^[\w-]{11}$/.test(track.id)) throw new YouTubeAudioUnavailable('YouTube 视频编号无效')
  try {
    const cookie = await accountCookie()
    const audio: Audio = await NativeModules.CryptoModule.resolveYouTubeAudio(track.id, cookie, refresh)
    if (!isYouTubeAudioUrl(audio.url) || !audio.userAgent || audio.expiresAt <= Date.now()) throw new Error('YouTube 原音频地址已失效')
    if (headers.size >= 8) headers.delete(headers.keys().next().value!)
    headers.set(audio.url, { userAgent: audio.userAgent, expiresAt: audio.expiresAt })
    return audio.url
  } catch (cause) {
    throw new YouTubeAudioUnavailable(cause instanceof Error ? cause.message : 'YouTube 原音频暂不可用')
  }
}

export async function findYouTubeMusicAudio(music: LX.Music.MusicInfoLocal, refresh = false) {
  if (music.meta.platformTrack?.provider !== 'spotify' || !music.name.trim() || !music.singer.trim()) {
    throw new YouTubeAudioUnavailable('缺少可核对的歌曲资料')
  }
  type Song = { id: string, name: string, singer: string, duration: number }
  const query = `${platformSongTitle(music.name, music.singer)} ${music.singer}`.trim().slice(0, 256)
  const rows: Song[] = await NativeModules.CryptoModule.searchYouTubeMusic(query, await accountCookie())
  if (!Array.isArray(rows)) throw new YouTubeAudioUnavailable('备用曲库没有返回有效歌曲')
  const list = rows.filter(row => row && /^[\w-]{11}$/.test(row.id) && typeof row.name === 'string'
    && typeof row.singer === 'string' && Number.isFinite(row.duration) && row.duration > 0)
    .map(row => ({ ...row, source: 'youtube', songmid: row.id, interval: String(row.duration) }))
  const matches = await findPlatformMusic({ ...music, albumName: music.meta.albumName }, async () => [{ list }])
  for (const match of matches.slice(0, 2)) {
    try {
      return await getYouTubeAudio({ ...music, meta: { ...music.meta,
        platformTrack: { provider: 'youtube', id: match.songmid } } }, refresh)
    } catch (error) { if (!(error instanceof YouTubeAudioUnavailable)) throw error }
  }
  throw new YouTubeAudioUnavailable('备用曲库未找到相同歌手和版本的可播放歌曲')
}

export function getYouTubeAudioHeaders(url: string) {
  const saved = headers.get(url)
  if (!saved || saved.expiresAt <= Date.now() || !isYouTubeAudioUrl(url)) return undefined
  return { 'User-Agent': saved.userAgent, Origin: 'https://www.youtube.com', Referer: 'https://www.youtube.com/' }
}
