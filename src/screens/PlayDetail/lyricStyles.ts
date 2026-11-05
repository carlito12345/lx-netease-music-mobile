import { type Palette, type useAuralis } from '@/theme/auralis'

export type LyricStyle = LX.AppSetting['ui.immersiveLyricStyle']
export type RippleMaterial = LX.AppSetting['ui.immersiveRippleMaterial']
export type LyricPalette = Palette & { isDark: boolean }
export const RIPPLE_MATERIALS: Array<{ id: RippleMaterial, name: string, detail: string }> = [
  { id: 'chrome', name: '液态铬', detail: '柔光贴着弯曲的水面流动' },
  { id: 'gradient', name: '渐变波', detail: '层叠的绸缎波浪向远处淡去' },
  { id: 'slices', name: '切片波', detail: '细长光片沿着波形起伏' },
  { id: 'molten', name: '熔融金属', detail: '细亮熔纹缓缓卷入深色背景' },
  { id: 'grid', name: '涟漪网格', detail: '光线组成的网格随水波弯折' },
]
export const resolveRippleMaterial = (value: unknown): RippleMaterial => RIPPLE_MATERIALS.find(item => item.id === value)?.id ?? 'chrome'
export const LYRIC_STYLES: Array<{ id: LyricStyle, name: string, detail: string }> = [
  { id: 'flow', name: '流光', detail: '左对齐歌词、时钟与柔和流光' },
  { id: 'sleeve', name: '专辑写真', detail: '封面居中，让歌词接续专辑的故事' },
  { id: 'focus', name: '律动歌词', detail: '放大当前句，随歌曲逐句聚焦' },
  { id: 'cosmos', name: '星空漫游', detail: '深色星空里，留下歌声与时间' },
  { id: 'depth', name: '景深双语', detail: '清晰当前句，原文与译文渐入远景' },
  { id: 'pet', name: '萌宠陪伴', detail: '一只温柔小狗，陪你听完这首歌' },
  { id: 'ripple', name: '涟漪', detail: '居中歌词，可切换五种流动背景' },
]
const own: Record<LyricStyle, LyricPalette> = {
  flow: { background: '#eceff3', surface: '#f6f7fa', raised: '#e8d5e4', border: '#bcc0cb', text: '#16181d', muted: '#565761', gold: '#ad3655', onGold: '#ffffff', isDark: false },
  sleeve: { background: '#152d2b', surface: '#23423d', raised: '#3c6354', border: '#638a77', text: '#f4faf5', muted: '#bfd5c7', gold: '#b5dfb9', onGold: '#12332a', isDark: true },
  focus: { background: '#e9edf9', surface: '#f9faff', raised: '#d4c9ee', border: '#acaacb', text: '#202c4c', muted: '#545c7d', gold: '#4a58a0', onGold: '#ffffff', isDark: false },
  cosmos: { background: '#060f20', surface: '#111f35', raised: '#1d3452', border: '#3c5674', text: '#edf5ff', muted: '#a8bdd7', gold: '#96d9ff', onGold: '#0b2b40', isDark: true },
  depth: { background: '#202335', surface: '#30364c', raised: '#526581', border: '#6b7996', text: '#f0f2fa', muted: '#bdc6db', gold: '#a6b8ff', onGold: '#202746', isDark: true },
  pet: { background: '#54427f', surface: '#63518f', raised: '#8a70b0', border: '#a18cbe', text: '#fff8ff', muted: '#ddd1f0', gold: '#f8e3a2', onGold: '#42301b', isDark: true },
  ripple: { background: '#2b131b', surface: '#8b2d3b', raised: '#f65165', border: '#b76a77', text: '#fff1df', muted: '#f1c6c6', gold: '#ffe2c0', onGold: '#3e101b', isDark: true },
}
const materialPalettes: Record<Exclude<RippleMaterial, 'chrome'>, LyricPalette> = {
  gradient: { background: '#11172f', surface: '#252d55', raised: '#5868a6', border: '#7181b8', text: '#f4f2ff', muted: '#c7cbe6', gold: '#d4d9ff', onGold: '#202952', isDark: true },
  slices: { background: '#081c27', surface: '#12343e', raised: '#37a39d', border: '#4e8788', text: '#effcf9', muted: '#b5d6d6', gold: '#99efdf', onGold: '#123439', isDark: true },
  molten: { background: '#210f15', surface: '#482322', raised: '#bf643e', border: '#9c6153', text: '#fff4e6', muted: '#efc9b7', gold: '#ffc594', onGold: '#462013', isDark: true },
  grid: { background: '#111729', surface: '#252b43', raised: '#506595', border: '#64769f', text: '#f0f5ff', muted: '#c1cfe8', gold: '#add9ff', onGold: '#152743', isDark: true },
}
export function lyricPalette(theme: ReturnType<typeof useAuralis>, style: LyricStyle, follow: boolean, material: RippleMaterial = 'chrome'): LyricPalette {
  if (!follow) return style === 'ripple' && material !== 'chrome' ? materialPalettes[material] : own[style]
  // The star scene remains a night scene; its hue still comes from the chosen
  // global collection, and does not change that collection's light/dark setting.
  if (style === 'cosmos') return { ...(theme.collection?.dark ?? own.cosmos), isDark: true }
  return theme
}

export interface LyricToken { text: string, start: number, end: number }
export interface TimedLyric { time: number, text: string, tokens: LyricToken[] }

// LX's existing providers normalize YRC/QRC to [mm:ss.xxx]<offset,duration>word.
export function parseTimedLyrics(raw: string | null | undefined): TimedLyric[] {
  const result: TimedLyric[] = []
  for (const line of (raw ?? '').split(/\r?\n/)) {
    const stamp = /^\[(\d+):(\d+)(?:\.(\d+))?\]/.exec(line)
    if (!stamp) continue
    const time = Number(stamp[1]) * 60000 + Number(stamp[2]) * 1000 + Number((stamp[3] ?? '').padEnd(3, '0').slice(0, 3))
    const tokens: LyricToken[] = []
    const matcher = /<(\d+),(\d+)>([^<]*)/g
    let word: RegExpExecArray | null
    while ((word = matcher.exec(line.slice(stamp[0].length)))) {
      if (word[3]) tokens.push({ text: word[3], start: time + Number(word[1]), end: time + Number(word[1]) + Math.max(1, Number(word[2])) })
    }
    if (tokens.length) result.push({ time, text: tokens.map(token => token.text).join(''), tokens })
  }
  return result
}

function splitToken(token: LyricToken): LyricToken[] {
  // Permit CJK wrapping and keep ordinary Latin words together. Long unbroken
  // words are split into smaller runs so large system text can still wrap.
  const pieces = token.text.match(/[\u2e80-\u9fff\uac00-\ud7af]|[^\s\u2e80-\u9fff\uac00-\ud7af]{1,8}\s*|\s+/gu) ?? [token.text]
  let consumed = 0
  return pieces.map(text => {
    const start = token.start + (token.end - token.start) * consumed / token.text.length
    consumed += text.length
    return { text, start, end: token.start + (token.end - token.start) * consumed / token.text.length }
  })
}

export function lyricTokens(text: string, start: number, end: number, timed: TimedLyric[]): LyricToken[] {
  const match = timed.find(line => Math.abs(line.time - start) < 20 && line.text.replace(/\s/g, '') === text.replace(/\s/g, ''))
  // Line-only LRC has no word timing. Its continuous wipe represents the line's
  // time span, never a claim that syllable timestamps exist.
  return (match?.tokens ?? [{ text, start, end: Math.max(start + 1, end) }]).flatMap(splitToken)
}
export const immersiveDelaySeconds = (value: number) => Math.max(1, Math.min(30, Number.isFinite(value) ? Math.round(value) : 15))

