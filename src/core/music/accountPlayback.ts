import BackgroundTimer from 'react-native-background-timer'
import { getKugouAccountStream, getKugouPlaybackSession } from '@/core/kugouAccount'
import { getQQMusicAccountStream, getQQMusicPlaybackSession } from '@/core/qqMusicAccount'
import wySdk from '@/utils/musicSdk/wy'
import settingState from '@/store/setting/state'
import { streamExpiresAt } from './fastPlayback'

const cache = new Map<string, { url: string, expires: number }>()
const pending = new Map<string, Promise<string | null>>()
const sessions = new Map<string, string>()
async function session(source: string) {
  let value = ''
  try {
    value = source === 'tx' ? await getQQMusicPlaybackSession() : source === 'kg' ? await getKugouPlaybackSession()
      : source === 'wy' ? settingState.setting['common.wy_cookie'] : ''
  } catch { /* 无法读取账号时继续使用备用线路。 */ }
  if (sessions.get(source) !== value) {
    for (const key of cache.keys()) if (key.startsWith(source + ':')) cache.delete(key)
    sessions.set(source, value)
  }
  return value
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
  const pendingKey = JSON.stringify([key, identity])
  const existing = pending.get(pendingKey)
  if (existing) return existing
  let timer: number | undefined, expired = false
  const work = (async () => {
    const qualities = music.source === 'wy' ? [quality] : accountQualities(quality, fallback)
    for (const option of qualities) {
      if (expired) return null
      const url = await (music.source === 'wy' ? wySdk.cookie.getMusicUrl(music, option).promise.then((result: { url?: string }) => result.url ?? null)
        : music.source === 'kg' ? getKugouAccountStream(music, option) : getQQMusicAccountStream(music, option)).catch(() => null)
      if (url && !expired && await session(music.source) === identity) {
        if (cache.size >= 32) cache.delete(cache.keys().next().value!)
        cache.set(key, { url, expires: streamExpiresAt(url) })
        return url
      }
    }
    return null
  })()
  const result = Promise.race([work, new Promise<null>(resolve => { timer = BackgroundTimer.setTimeout(() => { expired = true; resolve(null) }, 6000) })])
    .finally(() => { expired = true; if (timer != null) BackgroundTimer.clearTimeout(timer); pending.delete(pendingKey) })
  pending.set(pendingKey, result)
  return result
}
