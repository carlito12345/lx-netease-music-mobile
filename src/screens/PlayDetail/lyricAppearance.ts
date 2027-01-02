import { useEffect, useMemo, useState } from 'react'
import { useMissingLyricFontRecovery } from '@/plugins/features/fontRecovery'
import { Platform, useWindowDimensions } from 'react-native'
import { installedPlugin, loadPluginFont, lyricFontPlugin, pluginFile, pluginSnapshot, pluginData, useInstalledPlugins } from '@/plugins/features'
import { type SkTypefaceFontProvider } from '@shopify/react-native-skia'
import { cancelAnimation, Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { useSettingValue } from '@/store/setting/hook'
import { usePlaybackAppearance } from './playbackAppearance'
import { visualColors } from './visualEffects'
import { INTERFACE_FONT } from '@/theme/interfaceFont'

export const LYRIC_FONTS = [
  { id: 'wenkai', family: 'LXGWWenKaiScreen', file: 'LXGWWenKaiScreen.ttf', name: '霞鹜文楷屏幕版', detail: '温润楷书 · 清晰耐读' },
  { id: 'serif', family: 'NotoSerifCJKsc-Regular', file: 'NotoSerifCJKsc-Regular.otf', name: 'Noto 宋体', detail: '经典宋韵 · 简繁兼顾' },
  { id: 'mashan', family: 'MaShanZheng-Regular', file: 'MaShanZheng-Regular.ttf', name: '马善政毛笔楷书', detail: '饱满笔锋 · 浓墨书意' },
  { id: 'longcang', family: 'LongCang-Regular', file: 'LongCang-Regular.ttf', name: '龙藏手书', detail: '自然手写 · 洒脱随性' },
] as const
export type LyricFontId = typeof LYRIC_FONTS[number]['id']
export function lyricFonts(): Array<{ id: string, family: string, file: string, name: string, detail: string }> {
  return [...LYRIC_FONTS, ...pluginSnapshot().installed.filter(item => item.kind === 'font' && !LYRIC_FONTS.some(font => item.id === 'font.' + font.id)).map(item => ({
    id: item.id.replace(/^font\./, ''), family: String(item.descriptor.family), file: String(item.descriptor.file),
    name: pluginSnapshot().catalog.find(entry => entry.id === item.id)?.name ?? item.descriptor.name ?? item.id, detail: '已安装字体插件 · 离线可用',
  }))]
}

const rgb = (color: string) => /^#[\da-f]{6}$/i.test(color) ? [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)) : [255, 255, 255]
export function lyricMix(from: string, to: string, amount: number) {
  const a = rgb(from), b = rgb(to), t = Math.max(0, Math.min(1, amount))
  return '#' + a.map((value, i) => Math.round(value + (b[i] - value) * t).toString(16).padStart(2, '0')).join('')
}
export function lyricContrast(a: string, b: string) {
  const luminance = (color: string) => rgb(color).reduce((sum, v, i) => {
    const n = v / 255
    return sum + (n <= 0.04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4) * [.2126, .7152, .0722][i]
  }, 0)
  const x = luminance(a), y = luminance(b)
  return (Math.max(x, y) + .05) / (Math.min(x, y) + .05)
}
export function lyricInkColors(palette: { background: string, text: string, gold: string }, preset: string, gradient: boolean): [string, string] {
  const colors = gradient ? visualColors(preset, palette.gold, palette.gold, palette.gold) : [palette.gold, palette.gold]
  for (let step = 0; step <= 20; step++) {
    const a = lyricMix(colors[0], palette.text, step / 20), b = lyricMix(colors[1], palette.text, step / 20)
    if ([0, .25, .5, .75, 1].every(t => lyricContrast(lyricMix(a, b, t), palette.background) >= 4.5)) return [a, b]
  }
  return [palette.text, palette.text]
}

export type LyricGradientPalette = { id: string, name: string, colors: string[] }
export const lyricGradientPalettes = () => pluginData<{ palettes: LyricGradientPalette[] }>('visual.lyric-prism')?.palettes ?? []
export function lyricGradientStops(palette: { background: string, text: string, gold: string }, preset: string, gradient: boolean): string[] {
  const colors = gradient && lyricGradientPalettes().find(item => item.id === preset)?.colors
  if (!colors) return lyricInkColors(palette, preset, gradient)
  return colors.map(color => {
    for (let step = 0; step <= 20; step++) { const value = lyricMix(color, palette.text, step / 20); if (lyricContrast(value, palette.background) >= 4.5) return value }
    return palette.text
  })
}
// 逐字绘制保留整句渐变的位置，各字之间连续接色。
export function lyricSegmentStops(stops: readonly string[], range: readonly [string, string] | undefined, endpoints: readonly [string, string]): readonly string[] {
  if (!range || stops.length <= 2) return range ?? stops
  const a = rgb(endpoints[0]), b = rgb(endpoints[1]), delta = b.map((v, i) => v - a[i]), length = delta.reduce((n, v) => n + v * v, 0)
  if (!length) return range
  const position = (color: string) => Math.max(0, Math.min(1, rgb(color).reduce((n, v, i) => n + (v - a[i]) * delta[i], 0) / length))
  const start = position(range[0]), end = position(range[1])
  if (end <= start) return range
  const at = (t: number) => { const n = t * (stops.length - 1), index = Math.min(stops.length - 2, Math.floor(n)); return lyricMix(stops[index], stops[index + 1], n - index) }
  const values = [at(start)]
  for (let i = 1; i < stops.length - 1; i++) if (i / (stops.length - 1) > start && i / (stops.length - 1) < end) values.push(stops[i])
  values.push(at(end)); return values
}

export function useLyricAppearance(palette: { background: string, text: string, gold: string }) {
  useInstalledPlugins()
  const savedArt = useSettingValue('player.lyrics.artFont')
  const savedFont = useSettingValue('player.lyrics.font')
  const interfaceSelected = useSettingValue('ui.font') === 'source-han', interfaceFace = installedPlugin(INTERFACE_FONT)
  const artId = savedArt ? lyricFontPlugin(savedFont) : ''
  useMissingLyricFontRecovery(artId)
  const artFace = artId ? installedPlugin(artId) : undefined
  const art = !!artFace
  const face = artFace ?? (interfaceSelected ? interfaceFace : undefined)
  const activeId = face?.id
  const family = face ? String(face.descriptor.family) : 'sans-serif'
  const path = face ? pluginFile(face.id, String(face.descriptor.file)) : undefined
  const savedGlow = useSettingValue('player.lyrics.glow')
  const enhanced = !!installedPlugin('lyrics.ink-glow')
  const savedFocus = useSettingValue('player.lyrics.focus'), focus = !!installedPlugin('lyrics.line-focus') && savedFocus
  const savedAlternate = useSettingValue('player.lyrics.alternate'), alternate = !!installedPlugin('lyrics.depth-alternate') && savedAlternate
  const savedGradient = useSettingValue('playDetail.effect.lyricGradient.enabled'), gradient = !!installedPlugin('lyrics.ink-gradient') && savedGradient
  const preset = useSettingValue('playDetail.effect.lyricGradient.preset')
  const performance = usePlaybackAppearance()
  const { fontScale } = useWindowDimensions()
  const [fontRevision, setFontRevision] = useState(0)
  useEffect(() => {
    if (!activeId || !path || Platform.OS !== 'android') return
    let mounted = true
    void loadPluginFont(activeId).then(() => { if (mounted) setFontRevision(value => value + 1) }).catch(() => {})
    return () => { mounted = false }
  }, [activeId, family, path])
  const manager = undefined as SkTypefaceFontProvider | undefined
  const stops = useMemo(() => lyricGradientStops(palette, preset, gradient), [palette.background, palette.text, palette.gold, preset, gradient, !!installedPlugin('visual.lyric-prism')])
  const colors: [string, string] = useMemo(() => [stops[0], stops[stops.length - 1]], [stops])
  return useMemo(() => ({
    art: art && Platform.OS === 'android', family: activeId && Platform.OS === 'android' ? family : 'sans-serif',
    // 两种绘制方式取得同一份字体后再切换，未下载时保留原生文字。
    manager, canvasReady: true, fontRevision,
    glow: savedGlow && enhanced && !performance.low, colors, gradientStops: stops, focus, alternate,
    focusScale: fontScale > 1.2 ? 1.06 : 1.13, fontScale,
  }), [art, activeId, family, manager, fontRevision, savedGlow, enhanced, performance.low, colors, stops, focus, alternate, fontScale])
}
export type LyricAppearance = ReturnType<typeof useLyricAppearance>

export function lyricFocusPose(distance: number, focus: boolean, alternate: boolean, moving: boolean, focusScale: number) {
  'worklet'
  const d = Math.max(-3, Math.min(3, Number.isFinite(distance) ? distance : 0)), near = Math.max(0, 1 - Math.abs(d))
  return {
    scale: focus ? moving ? .93 + (focusScale - .93) * near : Math.abs(d) < .5 ? focusScale : 1 : 1,
    angle: alternate && moving ? Math.max(-24, Math.min(24, d * -14)) : 0,
  }
}
export function useLyricFocus(distance: number, appearance: LyricAppearance, moving: boolean) {
  const { focus, alternate, focusScale } = appearance
  const position = focus || alternate ? Math.max(-3, Math.min(3, distance)) : 0
  const depth = useSharedValue(position)
  useEffect(() => {
    const jump = Math.abs(depth.get() - position) > 2
    cancelAnimation(depth)
    if (moving && !jump) depth.set(() => withTiming(position, { duration: 260, easing: Easing.bezier(.23, 1, .32, 1), reduceMotion: ReduceMotion.System }))
    else depth.set(position)
    return () => { cancelAnimation(depth) }
  }, [depth, position, moving])
  return useAnimatedStyle(() => {
    const pose = lyricFocusPose(depth.get(), focus, alternate, moving, focusScale)
    return { transform: [{ perspective: 800 }, { rotateX: `${pose.angle}deg` }, { scale: pose.scale }] }
  }, [focus, alternate, focusScale, moving])
}
