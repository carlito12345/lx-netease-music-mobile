import colors from './ambientColors.json'

export type AmbientPalette = keyof typeof colors

// Ordered command RGBs from the two palettes in oneOS Settings GlyMycarColorConfig.
export const ambientColors = {
  ex: colors.ex.split(' ').map(hex => '#' + hex),
  kx: colors.kx.split(' ').map(hex => '#' + hex),
}

// Original theme commands have the same IDs regardless of the custom palette.
export const ambientThemes = [
  { name: '红', color: '#ff0000' }, { name: '橙', color: '#ff8d00' }, { name: '绿', color: '#00ff2f' },
  { name: '蓝', color: '#0054ff' }, { name: '紫', color: '#aa4aff' },
]

export const ambientDefaultColor = { ex: 13, kx: 23 }

export const ambientGradients = [
  { name: '极光', stops: { ex: [41, 44, 47, 51], kx: [55, 61, 0, 8] } },
  { name: '余晖', stops: { ex: [7, 13, 17, 20], kx: [14, 20, 28, 34] } },
  { name: '星云', stops: { ex: [48, 51, 53, 57], kx: [1, 7, 13, 19] } },
]

export const customAmbientPreset = ambientGradients.length
export const maxAmbientStops = 6
export const ambientCustomKey = (palette: AmbientPalette) =>
  palette === 'ex' ? 'ambientLight.customEx' : 'ambientLight.customKx'

export const getAmbientStops = (palette: AmbientPalette, preset: number, custom: string): readonly number[] => {
  if (preset === customAmbientPreset && typeof custom === 'string' && custom.length > 0) {
    const parts = custom.split(',')
    if (parts.length >= 2 && parts.length <= maxAmbientStops &&
      parts.every(value => /^\d+$/.test(value) && Number(value) < ambientColors[palette].length)) {
      return parts.map(Number)
    }
  }
  return (ambientGradients[preset] ?? ambientGradients[0]).stops[palette]
}

// Follow the palette's shortest arc and reverse at the ends.
export function ambientFrame(stops: readonly number[], phase: number, count: number) {
  const t = phase % 2
  const distance = (t < 1 ? t : 2 - t) * (stops.length - 1)
  const segment = Math.min(stops.length - 2, Math.floor(distance))
  const start = stops[segment]
  const arc = (stops[segment + 1] - start + count * 1.5) % count - count / 2
  return (Math.round(start + arc * (distance - segment)) + count) % count
}
