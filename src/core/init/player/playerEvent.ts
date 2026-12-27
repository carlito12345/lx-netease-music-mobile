import { failPlayback, hasPlaybackFailure, playbackStarted, setMusicUrl } from '@/core/player/player'
import { wantsPlayback } from '@/core/player/checkpoint'
import { findOfflineAudio, isDeviceTrack, isNetworkConnected } from '@/core/player/offlineAudio'
import { setStatusText } from '@/core/player/playStatus'
import { getPosition, setPause } from '@/plugins/player'
import { getCurrentTrack } from '@/plugins/player/playList'
import BackgroundTimer from 'react-native-background-timer'
import playerState from '@/store/player/state'
import { setNowPlayTime } from '@/core/player/progress'
import { updateScrobbleInfo } from '@/core/player/scrobble'

export default () => {
  let retried = false
  let handling = false
  let revision = 0
  let timer: number | undefined

  const clearTimer = () => {
    if (timer != null) BackgroundTimer.clearTimeout(timer)
    timer = undefined
  }

  const recover = async (code?: string) => {
    clearTimer()
    const track = playerState.playMusicInfo.musicInfo
    if (!track || !wantsPlayback() || global.lx.isPlayedStop || handling) return
    const attempt = ++revision
    const current = () => attempt === revision && track === playerState.playMusicInfo.musicInfo && wantsPlayback()
    handling = true
    try {
      const [position, nativeTrack, connected] = await Promise.all([
        getPosition().catch(() => 0),
        getCurrentTrack().catch(() => null),
        isNetworkConnected(),
      ])
      const sameTrack = nativeTrack?.musicId === track.id
      if (!current() || (!sameTrack && nativeTrack?.musicId && code !== 'playback-prepare' && code !== 'playback-timeout')) return
      if (sameTrack && position > 0) setNowPlayTime(position)
      const url = sameTrack && typeof nativeTrack?.url === 'string' ? nativeTrack.url : undefined
      const local = isDeviceTrack(track) || ('progress' in track && track.isComplate)
      if (!retried) {
        retried = true
        const offline = await findOfflineAudio(track, url).catch(() => null)
        if (!current()) return
        if (offline || (connected && !local)) {
          await setPause().catch(() => {})
          if (!current()) return
          setMusicUrl(track, true, offline ?? undefined, url)
          return
        }
      }

      const message = local ? '本地音频无法读取，请检查 U 盘或文件后重试'
        : !connected ? '网络已断开，联网后可重试原曲'
          : code === 'playback-timeout' ? '缓冲超时，可重试原曲'
            : '音频加载失败，可重试原曲'
      failPlayback(message)
    } finally {
      if (attempt === revision) handling = false
    }
  }

  const onLoading = (message: 'player__loading' | 'player__buffering') => {
    if (!wantsPlayback()) return
    setStatusText(global.i18n.t(message))
    if (timer == null) timer = BackgroundTimer.setTimeout(() => { void recover('playback-timeout') }, 25000)
  }
  const onPlaying = () => {
    if (!wantsPlayback()) return
    clearTimer()
    playbackStarted()
    setStatusText('')
  }
  const onPaused = () => {
    if (wantsPlayback()) return
    clearTimer()
    if (!hasPlaybackFailure()) setStatusText('')
  }
  const onTrack = () => {
    clearTimer()
    revision++
    retried = handling = false
    updateScrobbleInfo()
  }

  global.app_event.on('playerLoadstart', () => { onLoading('player__loading') })
  global.app_event.on('playerWaiting', () => { onLoading('player__buffering') })
  global.app_event.on('playerPlaying', onPlaying)
  global.app_event.on('playerPause', onPaused)
  global.app_event.on('playerEmptied', onPaused)
  global.app_event.on('playerError', code => { void recover(code) })
  global.app_event.on('musicToggled', onTrack)
  global.app_event.on('stop', clearTimer)
}
