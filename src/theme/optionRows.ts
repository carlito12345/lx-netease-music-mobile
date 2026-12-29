import { processColor } from 'react-native'
import { usesGlassSurface, type Palette } from './auralis'

type OptionPalette = Pick<Palette, 'surface' | 'raised' | 'border'> & { isDark: boolean, material: string, radius: number }

function tint(color: string, alpha: number) {
  const value = processColor(color)
  if (typeof value !== 'number') return color
  return `rgba(${(value >>> 16) & 255}, ${(value >>> 8) & 255}, ${value & 255}, ${alpha})`
}

export function optionRowColors(palette: OptionPalette) {
  const glass = usesGlassSurface(palette.material)
  return {
    fill: tint(palette.surface, palette.isDark ? glass ? 0.82 : 0.88 : glass ? 0.86 : 0.92),
    pressed: tint(palette.raised, 0.95),
    border: tint(palette.border, glass ? 0.76 : 0.62),
    radius: Math.min(22, palette.radius),
  }
}
