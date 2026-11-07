export const SOURCE_NAMES: Partial<Record<LX.Source, string>> = {
  wy: '网易云音乐', kg: '酷狗音乐', kw: '酷我音乐', tx: 'QQ 音乐', mg: '咪咕音乐', git: 'GitCode 音乐库', local: '本地音乐',
}

export const QISHUI_SOURCE_LABEL = '汽水音乐'

export const getQishuiSourceLabel = (track?: LX.Music.MusicInfo | null) =>
  track?.source === 'local' && track.meta.qishui ? QISHUI_SOURCE_LABEL : undefined
