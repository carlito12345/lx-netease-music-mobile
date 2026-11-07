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
import settingState from '@/store/setting/state'
import { getOnlineOtherSourceMusicUrl, getOtherSource } from './utils'

export const getMusicUrl = async ({
  musicInfo,
  quality,
  isRefresh = false,
  onToggleSource,
  allowToggleSource,
}: {
  musicInfo: LX.Music.MusicInfo | LX.Download.ListItem
  isRefresh?: boolean
  quality?: LX.Quality
  onToggleSource?: (musicInfo?: LX.Music.MusicInfoOnline) => void
  allowToggleSource?: boolean
}): Promise<string> => {
  if ('progress' in musicInfo) {
    return getDownloadMusicUrl({ musicInfo, isRefresh, onToggleSource, allowToggleSource })
  } else if (musicInfo.source == 'local') {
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
    if ('oneDrive' in musicInfo.meta) {
      return getOneDriveLyricInfo({ musicInfo: musicInfo as LX.OneDrive.MusicInfo, isRefresh })
    }
    return getLocalLyricInfo({ musicInfo, isRefresh, onToggleSource, skipFileLyric: !!(musicInfo.meta.subsonic || musicInfo.meta.qishui) })
  } else {
    return getOnlineLyricInfo({ musicInfo, isRefresh, onToggleSource })
  }
}
