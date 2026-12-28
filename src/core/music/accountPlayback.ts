import BackgroundTimer from 'react-native-background-timer'
import { getKugouAccountStream, getKugouPlaybackSession } from '@/core/kugouAccount'
import { getQQMusicAccountStream, getQQMusicPlaybackSession } from '@/core/qqMusicAccount'
import wySdk from '@/utils/musicSdk/wy'
import settingState from '@/store/setting/state'
import { streamExpiresAt } from './fastPlayback'

const cache = new Map<string, { url: string, expires: number }>()
const pending = new Map<string, Promise<string | null>>()
const sessions = new Map<string, string>()
const platforms = ['wy', 'tx', 'kg'] as const

export class AccountPlaybackError extends Error {
  constructor(message: string, readonly restricted = false) {
    super(message)
  }
}

async function session(source: string) {
  let value = ''
  try {
    value = source === 'tx' ? await getQQMusicPlaybackSession() : source === 'kg' ? await getKugouPlaybackSession()
      : source === 'wy' ? settingState.setting['common.wy_cookie'] : ''
    if (source === 'wy' && !/(?:^|;\s*)MUSIC_U=[^;\s]+/.test(value)) value = ''
  } catch { /* 无法读取账号时继续使用备用线路。 */ }
  if (sessions.get(source) !== value) {
    for (const key of cache.keys()) if (key.startsWith(source + ':')) cache.delete(key)
    sessions.set(source, value)
  }
  return value
}

export async function connectedPlaybackAccounts(): Promise<Set<string>> {
  const connected = await Promise.all(platforms.map(async source => await session(source) ? source : null))
  return new Set(connected.filter((source): source is typeof platforms[number] => source !== null))
}

export async function cachedAccountPlayback(music: LX.Music.MusicInfoOnline, quality: LX.Quality, refresh = false) {
  const identity = await session(music.source)
  const key = `${music.source}:${music.id}:${quality}`
  if (refresh) cache.delete(key)
  const saved = cache.get(key)
  return identity && saved && saved.expires > Date.now() ? saved.url : null
}

/** 音质逐级回退参考 music-lib 的平台解析流程，复用 LX 已连接的 QQ / 酷狗账号。 */
export function accountQualities(preferred: LX.Quality, fallback: boolean): LX.Quality[] {
  const supported: LX.Quality = preferred === '128k' || preferred === '320k' ? preferred : 'flac'
  return !fallback ? [preferred] : supported === 'flac' ? ['flac', '320k', '128k'] : supported === '320k' ? ['320k', '128k'] : ['128k']
}
export async function resolveAccountPlayback(music: LX.Music.MusicInfoOnline, quality: LX.Quality, fallback: boolean): Promise<string | null> {
  const identity = await session(music.source)
  if (!identity) return null
  const key = `${music.source}:${music.id}:${quality}`
  const saved = await cachedAccountPlayback(music, quality)
  if (saved) return saved
  const pendingKey = JSON.stringify([key, identity, fallback])
  const existing = pending.get(pendingKey)
  if (existing) return existing
  let timer: number | undefined, expired = false, cancelRequest: (() => void) | undefined
  const work = (async () => {
    const qualities: LX.Quality[] = music.source === 'wy'
      ? fallback && quality !== '128k' ? [quality, '128k'] : [quality]
      : accountQualities(quality, fallback)
    for (const option of qualities) {
      if (expired) return null
      try {
        let request: Promise<string | null>
        if (music.source === 'wy') {
          const accountRequest = wySdk.cookie.getAuthorizedMusicUrl(music, option)
          cancelRequest = () => { accountRequest.cancelHttp() }
          request = accountRequest.promise.then((result: { url?: string }) => result.url ?? null)
        } else {
          request = music.source === 'kg' ? getKugouAccountStream(music, option) : getQQMusicAccountStream(music, option)
        }
        const url = await request
        if (url) {
          const currentSession = await session(music.source)
          if (expired || currentSession !== identity) return null
          if (music.source !== 'wy' || option === quality) {
            if (cache.size >= 32) cache.delete(cache.keys().next().value!)
            cache.set(key, { url, expires: streamExpiresAt(url) })
          }
          return url
        }
      } catch (error) {
        if (music.source === 'wy') {
          if (!(error instanceof wySdk.cookie.WyAccountPlaybackError)) throw new AccountPlaybackError('网易云播放请求未完成，请检查网络后重试')
          if (error.reason !== 'quality-unavailable' || !fallback || option === '128k') {
            throw new AccountPlaybackError(error.message, error.reason === 'restricted')
          }
        }
      } finally {
        cancelRequest = undefined
      }
    }
    return null
  })()
  const result = Promise.race([work, new Promise<null>(resolve => {
    timer = BackgroundTimer.setTimeout(() => {
      expired = true
      resolve(null)
      try { cancelRequest?.() } catch {}
    }, 6000)
  })])
    .finally(() => { expired = true; if (timer != null) BackgroundTimer.clearTimeout(timer); pending.delete(pendingKey) })
  pending.set(pendingKey, result)
  return result
}
