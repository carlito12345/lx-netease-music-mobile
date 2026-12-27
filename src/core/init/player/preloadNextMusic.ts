import { getMusicUrl } from '@/core/music'
import { getNextPlayMusicInfo, resetRandomNextMusicInfo } from '@/core/player/player'
import { NativeModules } from 'react-native'
import playerState from '@/store/player/state'
import { preloadTrackHead, probeTrackUrl } from '@/plugins/player/playList'
import settingState from '@/store/setting/state'
import { rememberShortStream } from '@/core/player/offlineAudio'

const preloadMusicInfo = {
  isLoading: false,
  preProgress: 0,
  info: null as LX.Player.PlayMusicInfo | null,
}
let preloadRevision = 0
const resetPreloadInfo = () => {
  preloadRevision++
  preloadMusicInfo.preProgress = 0
  preloadMusicInfo.info = null
  preloadMusicInfo.isLoading = false
}
const preloadNextMusicUrl = async (curTime: number) => {
  if (preloadMusicInfo.isLoading || curTime - preloadMusicInfo.preProgress < 3) return
  const revision = ++preloadRevision
  preloadMusicInfo.isLoading = true
  preloadMusicInfo.preProgress = curTime
  try {
    const info = await getNextPlayMusicInfo()
    if (!info || revision !== preloadRevision) return
    const url = await getMusicUrl({ musicInfo: info.musicInfo })
    if (!url || !/^https?:\/\//i.test(url) || revision !== preloadRevision) return
    const cached = await NativeModules.TrackPlayerModule?.isLxAudioFullyCached?.(url).catch(() => false)
    if (revision !== preloadRevision) return
    if (cached) { preloadMusicInfo.info = info; return }
    const status = await probeTrackUrl(info.musicInfo, url)
    if (status !== 'ok' && revision === preloadRevision) {
      if (status === 'preview') rememberShortStream(info.musicInfo, url)
      const refreshed = await getMusicUrl({ musicInfo: info.musicInfo, isRefresh: true })
      if (!refreshed || refreshed === url || revision !== preloadRevision) return
      const refreshedStatus = await probeTrackUrl(info.musicInfo, refreshed)
      if (refreshedStatus === 'preview' && revision === preloadRevision) rememberShortStream(info.musicInfo, refreshed)
      if (refreshedStatus !== 'ok') return
      if (revision === preloadRevision) await preloadTrackHead(info.musicInfo, refreshed)
    } else if (revision === preloadRevision) {
      await preloadTrackHead(info.musicInfo, url)
    }
    if (revision === preloadRevision) preloadMusicInfo.info = info
  } catch {
    // Preloading is opportunistic. Playback can resolve the track again.
  } finally {
    if (revision === preloadRevision) preloadMusicInfo.isLoading = false
  }
}

export default () => {
  const setProgress = (time: number) => {
    if (!playerState.musicInfo.id) return
    preloadMusicInfo.preProgress = time
  }

  const handleSetPlayInfo = () => {
    resetPreloadInfo()
  }

  const handleConfigUpdated: typeof global.state_event.configUpdated = (keys, settings) => {
    if (!keys.includes('player.togglePlayMethod')) return
    if (!preloadMusicInfo.info || preloadMusicInfo.info.isTempPlay) return
    resetRandomNextMusicInfo()
    resetPreloadInfo()
    preloadMusicInfo.preProgress = playerState.progress.nowPlayTime
  }

  const handlePlayProgressChanged: typeof global.state_event.playProgressChanged = (progress) => {
    if (!settingState.setting['player.preloadNext']) return
    const duration = progress.maxPlayTime
    if (duration > 20 && progress.nowPlayTime >= 5 && duration - progress.nowPlayTime < Math.min(25, duration / 3) && !preloadMusicInfo.info) {
      void preloadNextMusicUrl(progress.nowPlayTime)
    }
  }

  global.app_event.on('setProgress', setProgress)
  global.app_event.on('musicToggled', handleSetPlayInfo)
  global.state_event.on('configUpdated', handleConfigUpdated)
  global.state_event.on('playProgressChanged', handlePlayProgressChanged)
}
