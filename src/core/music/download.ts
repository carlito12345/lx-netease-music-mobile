import {
  getMusicUrl as getOnlineMusicUrl,
  getPicUrl as getOnlinePicUrl,
  getLyricInfo as getOnlineLyricInfo,
} from './online'
import { buildLyricInfo, getCachedLyricInfo } from './utils'
import type { PlayedAudioSource } from '@/plugins/player/audioOutput'

export const getMusicUrl = async ({
  musicInfo,
  isRefresh,
  allowToggleSource = true,
  onToggleSource = () => {},
  onResolvedAudio,
}: {
  musicInfo: LX.Download.ListItem
  isRefresh: boolean
  onToggleSource?: (musicInfo?: LX.Music.MusicInfoOnline) => void
  onResolvedAudio?: (source?: PlayedAudioSource) => void
  allowToggleSource?: boolean
}): Promise<string> => {
  // 下载完成的歌曲: 优先用本地下载文件播放
  if (musicInfo.isComplate && musicInfo.metadata.filePath) {
    onResolvedAudio?.({ source: 'local', trackId: musicInfo.id })
    return musicInfo.metadata.filePath
  }

  // 未下载完成: 走在线获取 URL
  return getOnlineMusicUrl({
    musicInfo: musicInfo.metadata.musicInfo,
    isRefresh,
    onToggleSource,
    onResolvedAudio,
    allowToggleSource,
  })
}

export const getPicUrl = async ({
  musicInfo,
  isRefresh,
  listId,
  onToggleSource = () => {},
}: {
  musicInfo: LX.Download.ListItem
  isRefresh: boolean
  listId?: string | null
  onToggleSource?: (musicInfo?: LX.Music.MusicInfoOnline) => void
}): Promise<string> => {
  if (!isRefresh) {
    const onlineMusicInfo = musicInfo.metadata.musicInfo
    if (onlineMusicInfo.meta.picUrl) return onlineMusicInfo.meta.picUrl
  }

  return getOnlinePicUrl({
    musicInfo: musicInfo.metadata.musicInfo,
    isRefresh,
    onToggleSource,
  }).then((url) => {
    return url
  })
}

export const getLyricInfo = async ({
  musicInfo,
  isRefresh,
  onToggleSource = () => {},
}: {
  musicInfo: LX.Download.ListItem
  isRefresh: boolean
  onToggleSource?: (musicInfo?: LX.Music.MusicInfoOnline) => void
}): Promise<LX.Player.LyricInfo> => {
  if (!isRefresh) {
    const lyricInfo = await getCachedLyricInfo(musicInfo.metadata.musicInfo)
    if (lyricInfo) return buildLyricInfo(lyricInfo)
  }

  return getOnlineLyricInfo({
    musicInfo: musicInfo.metadata.musicInfo,
    isRefresh,
    onToggleSource,
  }).catch(async () => {
    throw new Error('failed')
  })
}
