import { useSettingValue } from '@/store/setting/hook'

export const BACKGROUNDS = [
  { id: 'theme', name: '主题背景', detail: '使用当前主题与歌词样式的背景' },
  { id: 'cover', name: '封面氛围', detail: '专辑封面的柔和色彩' },
  { id: 'aurora', name: '四季流彩', detail: '从封面取色，舒展的色带缓慢流动' },
  { id: 'metal', name: '液态金属', detail: '封面色彩与细腻金属折光' },
  { id: 'fluid', name: '流光背景', detail: '封面取色，柔和流动的光影 · 独立插件' },
] as const

export function appearancePolicy(performance: string, motion: boolean, blur: boolean, spring: boolean, coverAnimation: boolean, fps: number) {
  const low = performance === 'low-memory'
  return {
    low, motion: !low && motion, blur: !low && blur, spring: !low && spring,
    coverAnimation: !low && coverAnimation, width: low ? 384 : 720,
    fps: low ? 0 : fps === 20 ? 20 : 30, windowSize: low ? 3 : 7,
  }
}

// Pick the lightest scrim that keeps body text readable even on an entirely
// white or black cover. Album artwork must not choose the text contrast.
export function backgroundScrim(palette: { background: string, text: string, muted: string }) {
  const rgb = (color: string) => /^#[\da-f]{6}$/i.test(color)
    ? [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16) / 255) : null
  const luminance = (channels: number[]) => channels.reduce((sum, value, i) =>
    sum + (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][i], 0)
  const base = rgb(palette.background), text = rgb(palette.text), muted = rgb(palette.muted)
  if (!base || !text || !muted) return 1
  const foregrounds = [luminance(text), luminance(muted)]
  for (let step = 20; step <= 50; step++) {
    const alpha = step / 50
    const low = luminance(base.map(value => value * alpha))
    const high = luminance(base.map(value => value * alpha + 1 - alpha))
    if (foregrounds.every(value => value > high && (value + 0.05) / (high + 0.05) >= 4.5 ||
      value < low && (low + 0.05) / (value + 0.05) >= 4.5)) return alpha
  }
  return 1
}

export function usePlaybackAppearance() {
  const performance = useSettingValue('player.appearance.performance')
  const background = useSettingValue('player.appearance.background')
  const motion = useSettingValue('player.appearance.motion')
  const blur = useSettingValue('player.appearance.lyricBlur')
  const spring = useSettingValue('player.appearance.lyricSpring')
  const coverAnimation = useSettingValue('player.appearance.coverAnimation')
  const fps = useSettingValue('player.appearance.fps')
  // Runtime overrides never overwrite saved individual preferences.
  return { background, performance, ...appearancePolicy(performance, motion, blur, spring, coverAnimation, fps) }
}
