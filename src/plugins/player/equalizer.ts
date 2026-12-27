import { NativeModules } from 'react-native'
import settingState from '@/store/setting/state'
import { installedPlugin, subscribePlugins } from '@/plugins/features'

export type AudioMeter = [
  inputRms: number, outputRms: number, inputPeak: number, outputPeak: number,
  boost: number, protectedPercent: number, sampleRate: number, channels: number,
  peakReductionDb?: number,
  auditionTrimDb?: number,
  auditionReady?: number,
]

export const getAudioMeter = async (enabled: boolean): Promise<AudioMeter | null> =>
  NativeModules.TrackPlayerModule.getLxAudioMeter(enabled)

export const setEqualizerBypass = (bypass: boolean, matchLevel = false) => {
  NativeModules.TrackPlayerModule.setLxEqualizerBypass(bypass, matchLevel)
}

export const equalizerFrequencies = ['31.5 Hz', '63 Hz', '125 Hz', '250 Hz', '500 Hz', '1 kHz', '2 kHz', '4 kHz', '8 kHz', '16 kHz']
export const flatEqualizer = '0,0,0,0,0,0,0,0,0,0'
export const previousSeparationPreset = '1,2.5,-1,-2.5,-1,0,1.5,2,1.5,0'

// Order matches the native filter type constants.
export const parametricTypes = ['peak', 'lowShelf', 'highShelf', 'highPass', 'lowPass', 'bandPass'] as const
export type ParametricBand = {
  type: typeof parametricTypes[number]
  frequency: number
  gain: number
  q: number
}
export const maxParametricBands = 10
export const defaultParametricBand: ParametricBand = { type: 'peak', frequency: 1000, gain: 0, q: 1.4 }
export const hasBandGain = (type: ParametricBand['type']) =>
  type === 'peak' || type === 'lowShelf' || type === 'highShelf'

export const encodeParametricBands = (bands: ParametricBand[]) =>
  bands.flatMap(band => [parametricTypes.indexOf(band.type), band.frequency, band.gain, band.q])

export const parseParametricBands = (stored: string): ParametricBand[] => {
  try {
    const bands: unknown = JSON.parse(stored)
    if (!Array.isArray(bands)) return []
    return bands.slice(0, maxParametricBands).filter((band: Partial<ParametricBand> | null): band is ParametricBand =>
      band != null && band.type != null && parametricTypes.includes(band.type) &&
      typeof band.frequency === 'number' && band.frequency >= 20 && band.frequency <= 20000 &&
      typeof band.gain === 'number' && band.gain >= -15 && band.gain <= 15 &&
      typeof band.q === 'number' && band.q >= 0.1 && band.q <= 10)
  } catch {
    return []
  }
}

export const parseEqualizer = (stored: string) => {
  const gains = typeof stored === 'string'
    ? (stored === previousSeparationPreset ? flatEqualizer : stored).split(',').map(Number) : []
  return equalizerFrequencies.map((_, index) => {
    const gain = gains[index]
    return gains.length === equalizerFrequencies.length && Number.isFinite(gain) ? Math.max(-6, Math.min(6, gain)) : 0
  })
}

export const applyEqualizer = async (enabled: boolean, gains: number[], extraDb: number, oem = false) => {
  try {
    const settings = settingState.setting
    const filters = oem || !!installedPlugin(settings['player.equalizerMode'] === 'parametric' ? 'equalizer.parametric' : 'equalizer.graphic') || !!installedPlugin('equalizer.presets')
    const spatial = !oem && !!installedPlugin('equalizer.spatial')
    if (!filters) gains = settings['player.equalizerMode'] === 'parametric' ? [] : equalizerFrequencies.map(() => 0)
    if (!filters && !spatial) enabled = false
    if (!installedPlugin('equalizer.gain')) extraDb = 0
    if (typeof NativeModules.TrackPlayerModule.setLxSpatial === 'function') {
      await NativeModules.TrackPlayerModule.setLxSpatial(spatial ? settings['player.eqBalance'] ?? 0 : 0, spatial ? settings['player.eqReverb'] ?? 0 : 0)
    }
    await NativeModules.TrackPlayerModule.setLxEqualizer(enabled === true, gains, Number.isFinite(extraDb) ? extraDb : 0, oem,
      !!installedPlugin('equalizer.bass-dynamics') && !oem && settings['player.bassDynamics'] === true, spatial ? settings['player.eqSeparation'] ?? 0 : 0, spatial ? settings['player.eqSpace'] ?? 0 : 0)
    return true
  } catch (error) {
    console.warn('LX equalizer unavailable', error)
    return false
  }
}

export const applySavedEqualizer = (oem = settingState.setting['player.equalizerEngine'] === 'oem') => {
  const current = settingState.setting
  const controls = current['player.equalizerMode'] === 'parametric'
    ? encodeParametricBands(parseParametricBands(current['player.parametricEqualizerBands']))
    : parseEqualizer(current['player.equalizerGains'])
  return applyEqualizer(current['player.equalizerEnabled'], controls, current['player.playbackGainDb'], oem)
}

const equalizerRevision = () => ['graphic', 'parametric', 'presets', 'spatial', 'gain', 'bass-dynamics'].map(id => installedPlugin('equalizer.' + id)?.directory ?? '').join(':')
let studioRevision = equalizerRevision()
subscribePlugins(() => {
  const next = equalizerRevision()
  if (next === studioRevision) return
  studioRevision = next
  if (settingState.setting) void applySavedEqualizer()
})
