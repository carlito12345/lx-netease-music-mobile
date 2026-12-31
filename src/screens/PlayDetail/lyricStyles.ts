import { pluginData, lyricPlugin } from '@/plugins/features'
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
  { id: 'rhythm', name: '弦光', detail: '多层音律光线、虚空粒子和逐字歌词' },
]
export function lyricPalette(theme: ReturnType<typeof useAuralis>, style: LyricStyle, follow: boolean, material: RippleMaterial = 'chrome'): LyricPalette {
  const data = pluginData<{ palettes: Partial<Record<LyricStyle, LyricPalette>>, materialPalettes: Partial<Record<RippleMaterial, LyricPalette>> }>(lyricPlugin(style, material))
  const own = data?.palettes?.[style] ?? theme
  if (!follow) return style === 'ripple' && material !== 'chrome' ? data?.materialPalettes?.[material] ?? own : own
  // The star scene remains a night scene; its hue still comes from the chosen
  // global collection, and does not change that collection's light/dark setting.
  if (style === 'cosmos' || style === 'rhythm') return { ...(theme.collection?.dark ?? own), isDark: true }
  return theme
}

export interface LyricToken { text: string, start: number, end: number }
export interface TimedLyric { time: number, text: string, tokens: LyricToken[] }

const cjk = /[\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\u{20000}-\u{323af}]/u
export const isHanLyric = (text: string) => /[\u3400-\u9fff\uf900-\ufaff\u{20000}-\u{323af}]/u.test(text)
const suffix = /[\p{Mark}\u{1f3fb}-\u{1f3ff}\u{e0100}-\u{e01ef}]/u

export function lyricCharacters(text: string): string[] {
  const characters: string[] = []
  for (const char of text) {
    const last = characters.length - 1
    if (last >= 0 && (suffix.test(char) || char === '\u200d' || characters[last].endsWith('\u200d'))) characters[last] += char
    else characters.push(char)
  }
  return characters
}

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
  const characters = lyricCharacters(token.text)
  const pieces: string[][] = []
  let word: string[] = []
  for (const char of characters) {
    if (cjk.test(char) || (/\s/u.test(char) && !word.length)) {
      if (word.length) pieces.push(word)
      word = []
      pieces.push([char])
    } else {
      word.push(char)
      if (word.length >= 8 || /\s/u.test(char)) {
        pieces.push(word)
        word = []
      }
    }
  }
  if (word.length) pieces.push(word)
  let consumed = 0
  return pieces.map(piece => {
    const start = token.start + (token.end - token.start) * consumed / characters.length
    consumed += piece.length
    return { text: piece.join(''), start, end: token.start + (token.end - token.start) * consumed / characters.length }
  })
}

export function matchTimedLyric(text: string, start: number, timed: TimedLyric[]) {
  return timed.find(line => Math.abs(line.time - start) < 20 && line.text.replace(/\s/g, '') === text.replace(/\s/g, ''))
}

export function lyricTokens(text: string, start: number, end: number, timed: TimedLyric[]): LyricToken[] {
  const match = matchTimedLyric(text, start, timed)
  // Line-only LRC has no word timing. Its continuous wipe represents the line's
  // time span, never a claim that syllable timestamps exist.
  return (match?.tokens ?? [{ text, start, end: Math.max(start + 1, end) }]).flatMap(splitToken)
}

export function rhythmLyricTokens(tokens: LyricToken[]): LyricToken[] {
  return tokens.flatMap(token => {
    // Keep joined scripts and emoji sequences together while splitting ordinary lyrics into glyphs.
    if (/[\u0590-\u08ff]/u.test(token.text)) return [token]
    const characters = lyricCharacters(token.text)
    const duration = (token.end - token.start) / characters.length
    return characters.map((text, index) => ({ text, start: token.start + duration * index, end: token.start + duration * (index + 1) }))
  })
}
export const immersiveDelaySeconds = (value: number) => Math.max(1, Math.min(30, Number.isFinite(value) ? Math.round(value) : 15))

export const lyricDragIndex = (start: number, dy: number, count: number) => Math.max(0, Math.min(count - 1, start - Math.round(dy / 44)))

