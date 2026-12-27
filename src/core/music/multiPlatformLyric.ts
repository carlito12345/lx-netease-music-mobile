import BackgroundTimer from 'react-native-background-timer'
import musicSdk from '@/utils/musicSdk'
import { toOldMusicInfo } from '@/utils'
import { getOtherSource } from './utils'
import { matchLrcLib } from './lrclib'

/** 多平台歌词优选参考 Lyricify-Lyrics-Helper（Apache-2.0），复用 LX 的 QRC、KRC、YRC 解码。 */
export function lyricScore(info: LX.Music.LyricInfo | null | undefined) {
  if (!info || !/\[\d+:\d{2}(?:\.\d+)?\]/.test(info.lyric)) return 0
  return 10 + (/<\d+,\d+>/.test(info.lxlyric ?? '') ? 100 : 0) + (info.tlyric?.trim() ? 3 : 0) + (info.rlyric?.trim() ? 2 : 0)
}
async function bounded<T>(task: Promise<T>, milliseconds: number): Promise<T | null> {
  let timer: number | undefined
  try { return await Promise.race([task, new Promise<null>(resolve => { timer = BackgroundTimer.setTimeout(() => { resolve(null) }, milliseconds) })]) }
  catch { return null }
  finally { if (timer != null) BackgroundTimer.clearTimeout(timer) }
}
async function fetchLyric(music: LX.Music.MusicInfoOnline): Promise<LX.Music.LyricInfo | null> {
  const result = await bounded(Promise.resolve().then(() => (musicSdk[music.source].getLyric(toOldMusicInfo(music)) as { promise: Promise<LX.Music.LyricInfo> }).promise), 4500)
  return result && lyricScore(result) ? { ...result, provider: music.source } : null
}
export async function bestPlatformLyric(music: LX.Music.MusicInfo, refresh: boolean, original?: LX.Music.LyricInfo | null): Promise<LX.Music.LyricInfo | null> {
  let best = original ?? (music.source === 'local' ? null : await fetchLyric(music))
  if (lyricScore(best) >= 110) return best
  const matched = await bounded(getOtherSource(music, refresh, true), 4500) ?? []
  const sources = new Set<string>(music.source === 'local' ? [] : [music.source])
  const candidates = matched.filter(item => { if (sources.has(item.source)) return false; sources.add(item.source); return true }).slice(0, 3)
  const results = await Promise.all([...candidates.map(fetchLyric), bounded(matchLrcLib(music), 4500)])
  for (const result of results) if (lyricScore(result) > lyricScore(best)) best = result
  return best
}
