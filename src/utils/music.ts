import { existsFile } from './fs'

export const isRetiredMusicFreeTrack = (track: LX.Music.MusicInfo) =>
  track.source === 'local' && track.id.startsWith('musicfree:')

export const getLocalFilePath = async (musicInfo: LX.Music.MusicInfoLocal): Promise<string> => {
  if (musicInfo.meta.platformTrack) return ''
  if (await existsFile(musicInfo.meta.filePath)) return musicInfo.meta.filePath
  // 直接从应用外 intent 调用打开的文件，ogg等类型无法判断文件是否存在，但这类文件路径为纯数字
  return /\/\d+$/.test(musicInfo.meta.filePath) ? musicInfo.meta.filePath : ''
}
