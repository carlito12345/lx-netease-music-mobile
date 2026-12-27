import { NativeModules } from 'react-native'
import BackgroundTimer from 'react-native-background-timer'
import { getDuration, getPosition } from '@/plugins/player'
import playerState from '@/store/player/state'
import { onLyricLinePlay, play, setLyric } from '@/utils/nativeModules/lyricDesktop'

export type MiniPlayerPlayback = { musicId: string, positionMs: number, durationMs: number }
type Consumer = { onProgress: (frame: MiniPlayerPlayback) => void, onLyric?: (text: string) => void }
const consumers = new Set<Consumer>()
let stop: (() => void) | undefined

// Both floating players use the same native lyric events and real playback position.
export function subscribeMiniPlayerPlayback(consumer: Consumer) {
  consumers.add(consumer)
  if (consumers.size === 1) {
    let disposed = false
    let reading = false
    const sample = async () => {
      const musicId = playerState.musicInfo.id
      if (!musicId || !playerState.isPlay || reading || disposed) return
      reading = true
      try {
        const [position, duration] = await Promise.all([getPosition(), getDuration()])
        if (disposed || !playerState.isPlay || musicId !== playerState.musicInfo.id || !Number.isFinite(position) || position < 0) return
        const frame = { musicId, positionMs: position * 1000, durationMs: (Number.isFinite(duration) && duration > 0 ? duration : 0) * 1000 }
        consumers.forEach(item => { item.onProgress(frame) })
      } catch { /* The native player may be between tracks. */ }
      finally { reading = false }
    }
    const removeLyric = onLyricLinePlay(({ text }) => {
      consumers.forEach(item => { item.onLyric?.(text) })
      void sample()
    })
    const lyric = NativeModules.LyricModule
    const startLyric = async () => {
      const needsLyrics = await lyric?.setMiniPlayerLyricEvents?.(true)
      if (disposed || !needsLyrics) return
      const music = playerState.musicInfo
      await setLyric(music.lrc ?? '', music.tlrc ?? '', music.rlrc ?? '')
      const position = await getPosition()
      if (!disposed && music.id === playerState.musicInfo.id && playerState.isPlay && Number.isFinite(position)) await play(position * 1000)
    }
    void startLyric().catch(() => {})
    void sample()
    const timer = BackgroundTimer.setInterval(() => { void sample() }, 500)
    stop = () => {
      disposed = true
      removeLyric()
      BackgroundTimer.clearInterval(timer)
      void lyric?.setMiniPlayerLyricEvents?.(false).catch(() => {})
    }
  }
  return () => {
    if (!consumers.delete(consumer) || consumers.size) return
    stop?.()
    stop = undefined
  }
}
