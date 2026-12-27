import {
  init as initLyricPlayer,
  toggleTranslation,
  toggleRoma,
  play,
  pause,
  stop,
  setLyric,
  setPlaybackRate,
} from '@/core/lyric'
import { updateSetting } from '@/core/common'
import settingState from '@/store/setting/state'
import {
  onDesktopLyricPositionChange,
  onDesktopLyricLockChange,
  showDesktopLyric,
  onLyricLinePlay,
  showRemoteLyric,
} from '@/core/desktopLyric'
import playerState from '@/store/player/state'
import { updateNowPlayingTitles } from '@/plugins/player/utils'
import { setLastLyric } from '@/core/player/playInfo'
import { publishInstrumentLyric, state } from '@/plugins/player/playList'
import { subscribePlugins, installedPlugin } from '@/plugins/features'

const updateRemoteLyric = async (lrc?: string) => {
  setLastLyric(lrc)
  const musicId = playerState.musicInfo.id
  if (!musicId || await publishInstrumentLyric(musicId, lrc ?? '')) return
  if (playerState.musicInfo.id !== musicId || !settingState.setting['player.isShowBluetoothLyric']) return
  if (lrc == null) {
    void updateNowPlayingTitles(
      (state.prevDuration || 0) * 1000,
      playerState.musicInfo.name,
      playerState.musicInfo.singer ?? '',
      playerState.musicInfo.album ?? ''
    )
  } else {
    void updateNowPlayingTitles(
      (state.prevDuration || 0) * 1000,
      lrc,
      `${playerState.musicInfo.name}${playerState.musicInfo.singer ? ` - ${playerState.musicInfo.singer}` : ''}`,
      playerState.musicInfo.album ?? ''
    )
  }
}

export default async (setting: LX.AppSetting) => {
  await initLyricPlayer()
  await Promise.all([
    setPlaybackRate(setting['player.playbackRate']),
    toggleTranslation(setting['player.isShowLyricTranslation']),
    toggleRoma(setting['player.isShowLyricRoma']),
  ])

  if (setting['desktopLyric.enable']) {
    showDesktopLyric().catch(() => {
      updateSetting({ 'desktopLyric.enable': false })
    })
  }
  if (setting['player.isShowBluetoothLyric']) {
    showRemoteLyric(true).catch(() => {
      updateSetting({ 'player.isShowBluetoothLyric': false })
    })
  }
  onDesktopLyricPositionChange((position) => {
    updateSetting({
      'desktopLyric.position.x': position.x,
      'desktopLyric.position.y': position.y,
    })
  })
  onDesktopLyricLockChange((isLock) => {
    if (settingState.setting['desktopLyric.isLock'] !== isLock) {
      updateSetting({ 'desktopLyric.isLock': isLock })
    }
  })
  onLyricLinePlay(({ text, extendedLyrics }) => {
    if (!settingState.setting['player.isShowBluetoothLyric']) return
    if (!text && !state.isPlaying) {
      void updateRemoteLyric()
    } else {
      void updateRemoteLyric(text)
    }
  })

  global.app_event.on('play', play)
  global.app_event.on('pause', pause)
  global.app_event.on('stop', stop)
  global.app_event.on('error', pause)
  global.app_event.on('musicToggled', stop)
  global.app_event.on('lyricUpdated', setLyric)
  global.state_event.on('configUpdated', keys => { if (keys.includes('player.lyrics.cleanup')) void setLyric() })
  let cleanup = installedPlugin('visual.lyric-cleanup')?.directory
  subscribePlugins(() => { const next = installedPlugin('visual.lyric-cleanup')?.directory; if (next !== cleanup) { cleanup = next; void setLyric() } })
}
