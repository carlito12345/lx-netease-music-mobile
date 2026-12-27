import { NativeModules } from 'react-native'
import { ensurePlugin, pluginData } from '@/plugins/features'
import { getListMusicSync, getListMusics } from '@/utils/listManage'
import listState from '@/store/list/state'
import playerState from '@/store/player/state'

export type CoverMode = 'mosaic' | 'flow'
let modeRequest = 0
export const coverPlugin = (mode: CoverMode) => mode === 'flow' ? 'visual.cover-flow' : 'visual.cover-world'
export const coverTrack = (song: LX.Music.MusicInfo, listId: string, index: number) => ({ id: song.id, listId, index, title: song.name, label: song.name,
  artist: song.singer, detail: song.singer, album: song.meta.albumName ?? '', artwork: song.meta.picUrl ?? '', previewUri: song.meta.picUrl ?? '' })
export async function openCoverWorld(mode: CoverMode, theme: Record<string, any>) {
  modeRequest++
  await ensurePlugin(coverPlugin(mode))
  const listId = playerState.playInfo.playerListId ?? ''
  const queue = getListMusicSync(listId).map((song, index) => coverTrack(song, listId, index))
  const upcoming = playerState.tempPlayList.map((entry, temp) => { const song = 'progress' in entry.musicInfo ? entry.musicInfo.metadata.musicInfo : entry.musicInfo; return { ...coverTrack(song, '', temp), temp } })
  const playlists = listState.allList.map(list => { const songs = getListMusicSync(list.id); return { kind: 'playlist', listId: list.id, title: list.name, artist: '点按打开歌单', artwork: songs.find(song => song.meta.picUrl)?.meta.picUrl ?? '' } })
  NativeModules.NativeImmersiveLyrics.openCoverWorld(JSON.stringify({ mode, theme, profile: pluginData(coverPlugin(mode))?.native, queue: [...upcoming, ...queue], playlists }))
}
export async function switchCoverMode(mode: CoverMode) {
  const request = ++modeRequest
  await ensurePlugin(coverPlugin(mode))
  if (request === modeRequest) NativeModules.NativeImmersiveLyrics.coverWorldMode(JSON.stringify({ mode, profile: pluginData(coverPlugin(mode))?.native }))
}
export async function coverCollection(listId: string) {
  const list = listState.allList.find(list => list.id === listId)
  if (!list) throw new Error('歌单已移除，请重新打开封面视界')
  const songs = await getListMusics(listId)
  NativeModules.NativeImmersiveLyrics.coverWorldData(JSON.stringify({ listId, title: list.name, tracks: songs.map((song, index) => coverTrack(song, listId, index)) }))
}
