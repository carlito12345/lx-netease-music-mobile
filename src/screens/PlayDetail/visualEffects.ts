import type { SkPath } from '@shopify/react-native-skia'

export const VISUAL_MODES = [
  { id: 'wave', name: '波形', icon: 'waves', detail: '真实时域波形' },
  { id: 'spectrum', name: '频谱', icon: 'equalizer', detail: '随频段起伏' },
  { id: 'dots', name: '点阵', icon: 'blur-on', detail: '音量点亮矩阵' },
  { id: 'off', name: '关闭', icon: 'visibility-off', detail: '安静听歌' },
] as const
export type VisualMode = typeof VISUAL_MODES[number]['id']
export const VISUAL_PALETTES = [
  { id: 'theme', name: '跟随主题', colors: null },
  { id: 'aurora', name: '极光', colors: ['#52e2d0', '#6b8fff'] },
  { id: 'sunset', name: '日落', colors: ['#ffb05f', '#f278b1'] },
  { id: 'ice', name: '冰蓝', colors: ['#81dfff', '#a7b3ff'] },
  { id: 'custom', name: '自定义', colors: null },
] as const
export type VisualPalette = typeof VISUAL_PALETTES[number]['id']
export const visualMode = (value: unknown): VisualMode => VISUAL_MODES.some(item => item.id === value) ? value as VisualMode : 'off'
export const visualNumber = (value: unknown, fallback: number, min: number, max: number) => typeof value === 'number' && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback
export const visualColor = (value: string) => /^#[\da-f]{6}$/i.test(value.trim()) ? value.trim().toLowerCase() : null
export function visualColors(palette: string, theme: string, customA: string, customB: string): [string, string] {
  const preset = VISUAL_PALETTES.find(item => item.id === palette)
  if (palette === 'custom') return [visualColor(customA) ?? theme, visualColor(customB) ?? theme]
  return preset?.colors ? [preset.colors[0], preset.colors[1]] : [theme, theme]
}
export type VisualFrame = { bins: number[], waveform: number[] }
export const emptyVisualFrame = (): VisualFrame => ({ bins: Array(32).fill(0), waveform: Array(64).fill(0) })
export function visualFrame(data: { bins?: unknown, waveform?: unknown }): VisualFrame | null {
  if (!Array.isArray(data.bins) || data.bins.length < 32) return null
  const bins = Array.from({ length: 32 }, (_, i) => {
    const from = Math.floor(i * (data.bins as number[]).length / 32)
    const to = Math.floor((i + 1) * (data.bins as number[]).length / 32)
    let total = 0
    for (let j = from; j < to; j++) total += visualNumber((data.bins as number[])[j], 0, 0, 1)
    return total / (to - from)
  })
  const raw = Array.isArray(data.waveform) ? data.waveform : []
  return { bins, waveform: Array.from({ length: 64 }, (_, i) => visualNumber(raw[Math.floor(i * raw.length / 64)], 0, -1, 1)) }
}

export function drawVisualPath(path: Pick<SkPath, 'moveTo' | 'lineTo' | 'addRRect' | 'addCircle'>,
  mode: VisualMode, before: VisualFrame, frame: VisualFrame, blend: number, width: number, height: number, gain: number) {
  'worklet'
  const w = Math.max(1, width - 24), h = Math.max(1, height - 16), left = 12, top = 8
  if (mode === 'wave') {
    for (let i = 0; i < 64; i++) {
      const x = left + i * w / 63
      const level = before.waveform[i] + (frame.waveform[i] - before.waveform[i]) * blend
      const y = top + h / 2 - Math.max(-1, Math.min(1, level * gain)) * h * 0.43
      if (i) path.lineTo(x, y)
      else path.moveTo(x, y)
    }
  } else if (mode === 'spectrum') {
    const gap = w / 32, bar = gap * 0.48, base = top + h
    for (let i = 0; i < 32; i++) {
      const level = before.bins[i] + (frame.bins[i] - before.bins[i]) * blend
      const barHeight = Math.max(0.008, Math.min(1, level * gain)) * h
      const radius = Math.min(bar, barHeight) / 2
      path.addRRect({ rect: { x: left + i * gap + (gap - bar) / 2, y: base - barHeight, width: bar, height: barHeight }, rx: radius, ry: radius })
    }
  } else if (mode === 'dots') {
    const step = w / 32, radius = Math.max(0.7, Math.min(step * 0.25, 3.5))
    for (let i = 0; i < 32; i++) {
      const level = before.bins[i] + (frame.bins[i] - before.bins[i]) * blend
      const rows = Math.round(Math.max(0, Math.min(1, level * gain)) * 8)
      for (let row = 0; row < rows; row++) {
        path.addCircle(left + (i + 0.5) * step, top + h - row * h / 8 - radius, radius)
      }
    }
  }
}
