import { isRetiredMusicFreeTrack } from '@/utils/music'

export const SOURCE_NAMES: Partial<Record<LX.Source | 'bodian', string>> = {
  wy: '网易云音乐', kg: '酷狗音乐', kw: '酷我音乐', tx: 'QQ 音乐', mg: '咪咕音乐', git: 'GitCode 音乐库', local: '本地音乐',
  bodian: '波点音乐',
}

export const QISHUI_SOURCE_LABEL = '汽水音乐'

export const getQishuiSourceLabel = (track?: LX.Music.MusicInfo | null) =>
  track?.source === 'local' && track.meta.qishui ? QISHUI_SOURCE_LABEL : undefined

export const getRemoteTrackLabel = (track?: LX.Music.MusicInfo | null) =>
  track && isRetiredMusicFreeTrack(track) ? '已停用的音源' :
    track?.source === 'local' && track.meta.platformTrack ? ({ spotify: 'Spotify', youtube: 'YouTube Music', bodian: '波点音乐' }[track.meta.platformTrack.provider]) : getQishuiSourceLabel(track)
