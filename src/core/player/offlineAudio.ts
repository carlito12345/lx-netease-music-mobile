import { NativeModules } from 'react-native'
import { getPlayQuality } from '@/core/music/utils'
import downloadState from '@/store/download/state'
import settingState from '@/store/setting/state'
import { getMusicUrl as getStoredUrl } from '@/utils/data'
import { existsFile } from '@/utils/fs'
import { isRetiredMusicFreeTrack } from '@/utils/music'

const urls = new Map<string, string>()
const shortStreams = new Map<string, number>()
const shortStreamKey = (track: LX.Player.PlayMusic, url: string) => JSON.stringify([track.id, url])
export const rememberShortStream = (track: LX.Player.PlayMusic, url: string) => {
  const key = shortStreamKey(track, url)
  shortStreams.delete(key)
  shortStreams.set(key, Date.now() + 10 * 60_000)
  if (shortStreams.size > 32) shortStreams.delete(shortStreams.keys().next().value!)
}
export const isShortStream = (track: LX.Player.PlayMusic, url: string) =>
  (shortStreams.get(shortStreamKey(track, url)) ?? 0) > Date.now()
const musicOf = (track: LX.Player.PlayMusic) => 'progress' in track ? track.metadata.musicInfo : track

export const isDeviceTrack = (track: LX.Player.PlayMusic) => {
  const music = musicOf(track)
  return music.source === 'local' && !music.meta.subsonic && !music.meta.qishui && !music.meta.platformTrack && !isRetiredMusicFreeTrack(music) && !('oneDrive' in music.meta)
}

export const rememberStream = (track: LX.Player.PlayMusic, url: string) => {
  if (!/^https?:\/\//i.test(url)) return
  urls.delete(track.id)
  urls.set(track.id, url)
  if (urls.size > 128) urls.delete(urls.keys().next().value!)
}

export const isNetworkConnected = async (): Promise<boolean> => {
  try { return await NativeModules.TrackPlayerModule.isLxNetworkConnected() }
  catch { return true }
}

export const findOfflineAudio = async (track: LX.Player.PlayMusic, excludedUrl?: string) => {
  const music = musicOf(track)
  const local = 'progress' in track && track.isComplate ? track.metadata.filePath
    : music.source === 'local' && isDeviceTrack(track) ? music.meta.filePath
      : undefined
  const downloads = downloadState.tasks.filter(task => task.musicInfo.id === music.id && task.status === 'completed'
    && !task.isRemoteSynced && (task.target ?? 'local') === 'local')
  for (const file of [local, ...downloads.map(task => task.filePath)]) {
    if (file && file !== excludedUrl && !/^https?:\/\//i.test(file) && await existsFile(file).catch(() => false)) return file
  }
  const remembered = urls.get(track.id)
  const stored = music.source === 'local' ? '' :
    await getStoredUrl(music, getPlayQuality(settingState.setting['player.playQuality'], music)).catch(() => '')
  for (const url of new Set([remembered, stored])) {
    if (url && url !== excludedUrl && /^https?:\/\//i.test(url)
      && await NativeModules.TrackPlayerModule.isLxAudioFullyCached(url).catch(() => false)) return url
  }
  return null
}
