import { NativeModules } from 'react-native'
import { getPlayQuality } from '@/core/music/utils'
import downloadState from '@/store/download/state'
import settingState from '@/store/setting/state'
import { getCachedMusicStream } from '@/utils/data'
import type { PlayedAudioSource } from '@/plugins/player/audioOutput'
import { existsFile } from '@/utils/fs'
import { isRetiredMusicFreeTrack } from '@/utils/music'

const urls = new Map<string, { url: string, playedSource?: PlayedAudioSource }>()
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

export const rememberStream = (track: LX.Player.PlayMusic, url: string, playedSource?: PlayedAudioSource) => {
  if (!/^https?:\/\//i.test(url)) return
  urls.delete(track.id)
  urls.set(track.id, { url, playedSource })
  if (urls.size > 128) urls.delete(urls.keys().next().value!)
}

export const offlineAudioSource = (track: LX.Player.PlayMusic, url: string): PlayedAudioSource | undefined => {
  if (!/^https?:\/\//i.test(url)) return { source: 'local', trackId: track.id }
  const prior = urls.get(track.id)
  return prior?.url === url ? prior.playedSource : undefined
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
  const stored = music.source === 'local' ? null :
    await getCachedMusicStream(music, getPlayQuality(settingState.setting['player.playQuality'], music)).catch(() => null)
  for (const stream of [remembered, stored?.url === remembered?.url ? null : stored]) {
    if (stream && stream.url !== excludedUrl && /^https?:\/\//i.test(stream.url)
      && await NativeModules.TrackPlayerModule.isLxAudioFullyCached(stream.url).catch(() => false)) {
      rememberStream(track, stream.url, stream.playedSource)
      return stream.url
    }
  }
  return null
}
