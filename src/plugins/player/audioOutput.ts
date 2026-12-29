import { NativeModules } from 'react-native'
import settingState from '@/store/setting/state'

export const loudnessSources = {
  local: '本地音乐',
  wy: '网易云音乐',
  tx: 'QQ 音乐',
  kg: '酷狗音乐',
  kw: '酷我音乐',
  mg: '咪咕音乐',
  qishui: '汽水音乐',
  bodian: '波点音乐',
  youtube: 'YouTube Music',
  subsonic: 'Subsonic',
  onedrive: 'OneDrive',
  git: 'GitCode 音乐库',
} as const
export type LoudnessSource = keyof typeof loudnessSources
export type PlayedAudioSource = { source: LoudnessSource, trackId: string }
export type SourceOffsets = Partial<Record<LoudnessSource, number>>

export const maxLoudnessBoost = (value: number) => Number.isFinite(value) ? Math.min(9, Math.max(0, value)) : 6
export const parseSourceOffsets = (value: string): SourceOffsets => {
  try {
    const parsed: unknown = JSON.parse(value)
    if (!parsed || typeof parsed !== 'object') return {}
    const result: SourceOffsets = {}
    for (const source of Object.keys(loudnessSources) as LoudnessSource[]) {
      const offset = (parsed as SourceOffsets)[source]
      if (typeof offset === 'number' && Number.isFinite(offset) && offset !== 0) result[source] = Math.max(-12, Math.min(12, offset))
    }
    return result
  } catch {
    return {}
  }
}

export const applyLoudnessControls = async () => {
  const settings = settingState.setting
  await NativeModules.TrackPlayerModule?.setLxLoudnessControls?.(
    maxLoudnessBoost(settings['player.loudnessMaxBoost']), parseSourceOffsets(settings['player.loudnessSourceOffsets']),
  )
}

export const initializeAudioOutput = async () => {
  const settings = settingState.setting
  await NativeModules.TrackPlayerModule?.setLxDecoderOptions?.(
    settings['player.floatAudioOutput'] === true, settings['player.preferSoftwareDecoder'] !== false,
  )
  await applyLoudnessControls()
  await NativeModules.UtilsModule.setLoudnessNormalization(settings['player.normalizeLoudness'])
}
