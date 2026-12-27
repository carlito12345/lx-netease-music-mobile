import { addPlayedList, clearPlayedList } from '@/core/player/playedList'
import { NativeModules } from 'react-native'
import { pause, playNext } from '@/core/player/player'
import { setStatusText, setIsPlay } from '@/core/player/playStatus'
// import { resetPlayerMusicInfo } from '@/core/player/playInfo'
import { setStop, updateOptions } from '@/plugins/player'
import { applySavedEqualizer } from '@/plugins/player/equalizer'
import { delayUpdateMusicInfo } from '@/plugins/player/playList'
import playerState from '@/store/player/state'
import settingState from '@/store/setting/state'
import { immersiveDelaySeconds } from '@/screens/PlayDetail/lyricStyles'

export default async (setting: LX.AppSetting) => {
  const syncOutsideLyrics = () => {
    const settings = settingState.setting
    NativeModules.MiniPlayerModule?.configureOutsideImmersiveLyrics?.(settings['ui.immersiveScreensaver'], immersiveDelaySeconds(settings['ui.immersiveEnterDelay']) * 1000)
  }
  const setPlayStatus = () => {
    setIsPlay(true)
  }
  const setPauseStatus = () => {
    setIsPlay(false)
    if (global.lx.isPlayedStop) void pause()
  }

  const handleEnded = () => {
    // setTimeout(() => {
    if (global.lx.isPlayedStop) {
      setStatusText(global.i18n.t('player__end'))
      return
    }
    // resetPlayerMusicInfo()
    // global.app_event.stop()
    // global.app_event.setProgress(0)
    setStatusText(global.i18n.t('player__end'))
    void playNext(true)
    // })
  }

  const setStopStatus = () => {
    setIsPlay(false)
    setStatusText('')
    void setStop()
  }

  const updatePic = () => {
    if (playerState.playMusicInfo.musicInfo && playerState.musicInfo.pic) {
      delayUpdateMusicInfo(playerState.musicInfo, playerState.lastLyric)
    }
  }

  const handleConfigUpdated: typeof global.state_event.configUpdated = (keys, settings) => {
    if (keys.includes('player.equalizerEnabled') || keys.includes('player.equalizerGains') || keys.includes('player.bassDynamics') ||
      keys.includes('player.equalizerMode') || keys.includes('player.parametricEqualizerBands') ||
      keys.includes('player.eqSeparation') || keys.includes('player.eqSpace') ||
      keys.includes('player.eqBalance') || keys.includes('player.eqReverb') ||
      keys.includes('player.playbackGainDb') || keys.includes('player.equalizerEngine')) {
      void applySavedEqualizer()
    }
    if (keys.includes('ui.immersiveScreensaver') || keys.includes('ui.immersiveEnterDelay')) syncOutsideLyrics()
    if (keys.includes('player.togglePlayMethod')) {
      const newValue = settings['player.togglePlayMethod']
      if (playerState.playedList.length) clearPlayedList()
      const playMusicInfo = playerState.playMusicInfo
      if (newValue == 'random' && playMusicInfo.musicInfo && !playMusicInfo.isTempPlay)
        addPlayedList({ ...(playMusicInfo as LX.Player.PlayMusicInfo) })
    }
    if (keys.includes('desktopLyric.enable')) {
      void updateOptions(settings['desktopLyric.enable'] as boolean).then(() => {
        // Force notification rebuild after updating options icon
        if (playerState.playMusicInfo.musicInfo) {
          delayUpdateMusicInfo(playerState.musicInfo, playerState.lastLyric)
        }
      })
    }
    if (keys.includes('player.isShowNotificationImage') && playerState.playMusicInfo.musicInfo) {
      delayUpdateMusicInfo(playerState.musicInfo, playerState.lastLyric)
    }
  }

  global.app_event.on('play', setPlayStatus)
  global.app_event.on('pause', setPauseStatus)
  global.app_event.on('error', setPauseStatus)
  global.app_event.on('stop', setStopStatus)
  global.app_event.on('playerEnded', handleEnded)
  global.app_event.on('picUpdated', updatePic)
  global.state_event.on('configUpdated', handleConfigUpdated)
  syncOutsideLyrics()
}
