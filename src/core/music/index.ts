import {
  getMusicUrl as getOnlineMusicUrl,
  getPicUrl as getOnlinePicUrl,
  getLyricInfo as getOnlineLyricInfo,
} from './online'
import {
  getMusicUrl as getDownloadMusicUrl,
  getPicUrl as getDownloadPicUrl,
  getLyricInfo as getDownloadLyricInfo,
} from './download'
import {
  getMusicUrl as getLocalMusicUrl,
  getPicUrl as getLocalPicUrl,
  getLyricInfo as getLocalLyricInfo,
} from './local'
import {
  getMusicUrl as getOneDriveMusicUrl,
  getPicUrl as getOneDrivePicUrl,
  getLyricInfo as getOneDriveLyricInfo,
} from '@/core/oneDrive/music'
import { getSubsonicCover, getSubsonicStream } from '@/core/subsonic'
import { getQishuiStream, QishuiAudioUnavailable } from '@/core/qishui'
import { getPlayerLyric } from '@/utils/data'
import { getBodianStream, BodianAudioUnavailable } from '@/core/bodianAccount'
import { isRetiredMusicFreeTrack } from '@/utils/music'
import { getYouTubeAudio, findYouTubeMusicAudio, isYouTubeAudioUrl, YouTubeAudioUnavailable } from '@/core/youtubeAudio'
import settingState from '@/store/setting/state'
import BackgroundTimer from 'react-native-background-timer'
import { buildLyricInfo, getOnlineOtherSourceMusicUrl, getOtherSource } from './utils'

export const getMusicUrl = async ({
  musicInfo,
  quality,
  isRefresh = false,
  onToggleSource,
  allowToggleSource,
  excludedUrl,
}: {
  musicInfo: LX.Music.MusicInfo | LX.Download.ListItem
  isRefresh?: boolean
  quality?: LX.Quality
  onToggleSource?: (musicInfo?: LX.Music.MusicInfoOnline) => void
  allowToggleSource?: boolean
  excludedUrl?: string
}): Promise<string> => {
  if ('progress' in musicInfo) {
    return getDownloadMusicUrl({ musicInfo, isRefresh, onToggleSource, allowToggleSource })
  } else if (musicInfo.source == 'local') {
    if (isRetiredMusicFreeTrack(musicInfo)) throw new Error('MusicFree 音源已停用')
    if (musicInfo.meta.platformTrack) {
      if (musicInfo.meta.platformTrack.provider === 'bodian') {
        try { return await getBodianStream(musicInfo, quality) }
        catch (error) { if (!(error instanceof BodianAudioUnavailable) || allowToggleSource === false || !settingState.setting['player.autoSource']) throw error }
      }
      let originalError: YouTubeAudioUnavailable | undefined
      if (musicInfo.meta.platformTrack.provider === 'youtube') {
        originalError = new YouTubeAudioUnavailable('YouTube 原音频加载失败')
        if (!excludedUrl || !isYouTubeAudioUrl(excludedUrl)) {
          try { return await getYouTubeAudio(musicInfo, isRefresh) } catch (error) {
            if (!(error instanceof YouTubeAudioUnavailable)) throw error
            originalError = error
          }
        }
      }
      onToggleSource?.()
      let sourceTimer: number | undefined
      let resolvingLx = true
      try {
        const resolveLx = (async () => {
          const matches = await getOtherSource(musicInfo, isRefresh, true)
          if (!matches.length) throw new Error('未找到这首歌曲的可用 LX 音源，可稍后重试')
          return (await getOnlineOtherSourceMusicUrl({ musicInfos: [...matches], quality, isRefresh,
            onToggleSource: music => { if (resolvingLx) onToggleSource?.(music) } })).url
        })()
        return await (musicInfo.meta.platformTrack.provider === 'spotify' ? Promise.race([resolveLx, new Promise<never>((_, reject) => {
          sourceTimer = BackgroundTimer.setTimeout(() => { reject(new Error('Spotify LX source timeout')) }, 10000)
        })]) : resolveLx)
      } catch (error) {
        resolvingLx = false
        if (musicInfo.meta.platformTrack.provider === 'spotify' && (!excludedUrl || !isYouTubeAudioUrl(excludedUrl))) {
          try { return await findYouTubeMusicAudio(musicInfo, isRefresh) } catch {
            throw new Error('Spotify 歌曲暂无可用匹配音源，请稍后重试')
          }
        }
        throw originalError ?? error
      } finally {
        resolvingLx = false
        if (sourceTimer != null) BackgroundTimer.clearTimeout(sourceTimer)
      }
    }
    if (musicInfo.meta.subsonic) return getSubsonicStream(musicInfo)
    if (musicInfo.meta.qishui) {
      try {
        return await getQishuiStream(musicInfo)
      } catch (error) {
        if (!(error instanceof QishuiAudioUnavailable) || allowToggleSource === false
          || !settingState.setting['player.autoSource'] || !musicInfo.singer.trim()) throw error
        onToggleSource?.()
        const matches = await getOtherSource(musicInfo, isRefresh, true)
        if (!matches.length) throw error
        const { url } = await getOnlineOtherSourceMusicUrl({
          musicInfos: [...matches], quality, isRefresh, onToggleSource: onToggleSource ?? (() => {}),
        })
        return url
      }
    }
    if ('oneDrive' in musicInfo.meta) {
      return getOneDriveMusicUrl({ musicInfo: musicInfo as LX.OneDrive.MusicInfo, isRefresh })
    }
    return getLocalMusicUrl({ musicInfo, isRefresh, onToggleSource, allowToggleSource })
  } else {
    return getOnlineMusicUrl({ musicInfo, isRefresh, quality, onToggleSource, allowToggleSource })
  }
}

export const getPicPath = async ({
  musicInfo,
  isRefresh = false,
  listId,
  onToggleSource,
}: {
  musicInfo: LX.Music.MusicInfo | LX.Download.ListItem
  listId?: string | null
  isRefresh?: boolean
  onToggleSource?: (musicInfo?: LX.Music.MusicInfoOnline) => void
}): Promise<string> => {
  if ('progress' in musicInfo) {
    return getDownloadPicUrl({ musicInfo, isRefresh, listId, onToggleSource })
  } else if (musicInfo.source == 'local') {
    if (isRetiredMusicFreeTrack(musicInfo)) return musicInfo.meta.picUrl ?? ''
    if (musicInfo.meta.platformTrack) return musicInfo.meta.picUrl ?? ''
    if (musicInfo.meta.subsonic) return getSubsonicCover(musicInfo)
    if ('oneDrive' in musicInfo.meta) {
      return getOneDrivePicUrl({ musicInfo: musicInfo as LX.OneDrive.MusicInfo, isRefresh, listId })
    }
    return getLocalPicUrl({ musicInfo, isRefresh, listId, onToggleSource })
  } else {
    return getOnlinePicUrl({ musicInfo, isRefresh, listId, onToggleSource })
  }
}

export const getLyricInfo = async ({
  musicInfo,
  isRefresh = false,
  onToggleSource,
}: {
  musicInfo: LX.Music.MusicInfo | LX.Download.ListItem
  isRefresh?: boolean
  onToggleSource?: (musicInfo?: LX.Music.MusicInfoOnline) => void
}): Promise<LX.Player.LyricInfo> => {
  if ('progress' in musicInfo) {
    return getDownloadLyricInfo({ musicInfo, isRefresh, onToggleSource })
  } else if (musicInfo.source == 'local') {
    if (isRetiredMusicFreeTrack(musicInfo)) {
      const cached = await getPlayerLyric(musicInfo).catch(() => null)
      return buildLyricInfo(cached ?? { lyric: '' })
    }
    if ('oneDrive' in musicInfo.meta) {
      return getOneDriveLyricInfo({ musicInfo: musicInfo as LX.OneDrive.MusicInfo, isRefresh })
    }
    return getLocalLyricInfo({ musicInfo, isRefresh, onToggleSource, skipFileLyric: !!(musicInfo.meta.subsonic || musicInfo.meta.qishui || musicInfo.meta.platformTrack) })
  } else {
    return getOnlineLyricInfo({ musicInfo, isRefresh, onToggleSource })
  }
}
