import type { SkPath } from '@shopify/react-native-skia'

export const VISUAL_MODES = [
  { id: 'wave', name: '波形', icon: 'waves', detail: '真实时域波形' },
  { id: 'spectrum', name: '频谱', icon: 'equalizer', detail: '随频段起伏' },
  { id: 'dots', name: '点阵', icon: 'blur-on', detail: '音量点亮矩阵' },
  { id: 'aero-shards', name: '浮光碎片', icon: 'auto-awesome', detail: '多层玻璃碎片随音乐流动' },
  { id: 'particle-lyrics', name: '粒子化歌词', icon: 'flare', detail: '滑动封面，粒子飞出并聚成真实歌词' },
  { id: 'cover-ring', name: '3D 封面环', icon: 'view-carousel', detail: '左右拖动浏览播放队列' },
  { id: 'blinds', name: '渐变百叶', icon: 'equalizer', detail: '柔和条纹随音乐明暗变化' },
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
export const visualMode = (value: unknown): VisualMode => {
  if (value === 'threads') return 'cover-ring'
  if (value === 'dot-grid') return 'aero-shards'
  return VISUAL_MODES.some(item => item.id === value) ? value as VisualMode : 'off'
}
export const visualNumber = (value: unknown, fallback: number, min: number, max: number) => typeof value === 'number' && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback
export const visualColor = (value: string) => /^#[\da-f]{6}$/i.test(value.trim()) ? value.trim().toLowerCase() : null
export function visualColors(palette: string, theme: string, customA: string, customB: string): [string, string] {
  const preset = VISUAL_PALETTES.find(item => item.id === palette)
  if (palette === 'custom') return [visualColor(customA) ?? theme, visualColor(customB) ?? theme]
  return preset?.colors ? [preset.colors[0], preset.colors[1]] : [theme, theme]
}
export type VisualFrame = { bins: number[], waveform: number[] }
export const emptyVisualFrame = (): VisualFrame => ({ bins: Array(32).fill(0), waveform: Array(64).fill(0) })
export const sampleVisualFrame: VisualFrame = {
  bins: Array.from({ length: 32 }, (_, i) => 0.11 + 0.46 * Math.abs(Math.sin(i * 0.49)) * (1 - i / 42)),
  waveform: Array.from({ length: 64 }, (_, i) => Math.sin(i * 0.48) * Math.cos(i * 0.11) * 0.58),
}
// Native capture normally uses one fixed shape. Retain only that shape, never audio data.
let visualSampling: { bins: number, waveform: number, starts: number[], ends: number[], samples: number[] } | undefined
export function visualFrame(data: { bins?: unknown, waveform?: unknown }): VisualFrame | null {
  if (!Array.isArray(data.bins) || data.bins.length < 32) return null
  const rawBins = data.bins, raw = Array.isArray(data.waveform) ? data.waveform : []
  if (visualSampling?.bins !== rawBins.length || visualSampling.waveform !== raw.length) visualSampling = {
    bins: rawBins.length, waveform: raw.length,
    starts: Array.from({ length: 32 }, (_, i) => Math.floor(i * rawBins.length / 32)),
    ends: Array.from({ length: 32 }, (_, i) => Math.floor((i + 1) * rawBins.length / 32)),
    samples: Array.from({ length: 64 }, (_, i) => Math.floor(i * raw.length / 64)),
  }
  const plan = visualSampling, bins: number[] = new Array(32), waveform: number[] = new Array(64)
  for (let i = 0; i < 32; i++) {
    const from = plan.starts[i], to = plan.ends[i]
    let total = 0
    for (let j = from; j < to; j++) total += visualNumber(rawBins[j], 0, 0, 1)
    bins[i] = total / (to - from)
  }
  for (let i = 0; i < 64; i++) waveform[i] = visualNumber(raw[plan.samples[i]], 0, -1, 1)
  return { bins, waveform }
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
  } else if (mode === 'blinds') {
    const count = 26
    const step = w / count
    for (let i = 0; i < count; i++) {
      const level = Math.min(1, (before.bins[i] + (frame.bins[i] - before.bins[i]) * blend) * gain)
      const length = h * (0.34 + Math.sin((i + 2) * Math.PI / 30) * 0.35 + level * 0.26)
      const bar = step * (0.24 + level * 0.54)
      path.addRRect({ rect: { x: left + i * step + (step - bar) / 2, y: top + (h - length) / 2, width: bar, height: length }, rx: bar / 2, ry: bar / 2 })
    }
  }
}

const shardSeeds = Array.from({ length: 33 }, (_, index) => {
  const layer = Math.floor(index / 11), seed = index % 11 * 2.37 + layer * 4.21
  return { sin: Math.sin(seed), cos: Math.cos(seed), scale: .46 + layer * .25 + Math.sin(seed) * .16, aspect: .32 + .16 * Math.cos(seed) }
})
export function drawAeroShards(face: SkPath, width: number, height: number, phase: number, level: number, pulse: number) {
  'worklet'
  const unit = Math.min(width / 11, height / 3.8)
  const sine = Math.sin(phase * 12), cosine = Math.cos(phase * 12), gain = 1 + level * .28 + pulse * .13
  for (let layer = 0; layer < 3; layer++) {
    for (let i = 0; i < 11; i++) {
      const seed = shardSeeds[layer * 11 + i]
      const t = ((i / 11 + layer * 0.091 + phase * (layer + 1)) % 1 + 1) % 1
      const x = t * (width + 3 * unit) - 1.5 * unit
      const y = height * (0.49 + (layer - 1) * 0.18 + Math.sin(t * 5.7 + layer * 0.75 + phase * 3) * (0.14 + level * 0.09))
      const scale = seed.scale * gain
      const w = unit * scale
      const h = w * seed.aspect
      const tilt = w * (0.33 + 0.16 * (seed.sin * cosine + seed.cos * sine))
      face.moveTo(x - w, y + tilt)
      face.lineTo(x + w * 0.53, y - h - tilt)
      face.lineTo(x + w, y - tilt)
      face.lineTo(x - w * 0.42, y + h + tilt)
      face.close()
    }
  }
}
