import { SaxesParser } from 'saxes'

type Element = { name: string, attrs: Record<string, string>, children: Array<Element | string> }
type Word = { text: string, start?: number, end?: number }
type Row = { words: Word[], translation: string, romanized: string }

function readDocument(xml: string): Element | null {
  if (xml.length > 2_000_000 || /<!\s*(DOCTYPE|ENTITY)\b/i.test(xml)) return null
  const document: Element = { name: '', attrs: {}, children: [] }
  const stack = [document]
  const parser = new SaxesParser({ xmlns: false })
  parser.on('opentag', tag => {
    if (stack.length > 32) throw new Error('TTML nesting limit')
    const element: Element = { name: tag.name.split(':').pop()!, attrs: tag.attributes, children: [] }
    stack[stack.length - 1].children.push(element)
    stack.push(element)
  })
  parser.on('closetag', () => { stack.pop() })
  const appendText = (value: string) => { stack[stack.length - 1].children.push(value) }
  parser.on('text', appendText)
  parser.on('cdata', appendText)
  try { parser.write(xml).close() } catch { return null }
  return document.children.find((child): child is Element => typeof child !== 'string' && child.name === 'tt') ?? null
}

function milliseconds(value: string | undefined): number | undefined {
  if (!value) return
  const clock = /^(?:(\d+):)?(\d+):(\d{2}(?:\.\d+)?)$/.exec(value)
  if (clock) return Math.round((Number(clock[1] ?? 0) * 3600 + Number(clock[2]) * 60 + Number(clock[3])) * 1000)
  const offset = /^(\d+(?:\.\d+)?)(ms|s|m|h)$/.exec(value)
  if (offset) return Math.round(Number(offset[1]) * ({ ms: 1, s: 1000, m: 60000, h: 3600000 }[offset[2]] ?? 0))
}

function stamp(ms: number) {
  const minutes = String(Math.floor(ms / 60000)).padStart(2, '0')
  const seconds = String(Math.floor(ms / 1000) % 60).padStart(2, '0')
  return `[${minutes}:${seconds}.${String(ms % 1000).padStart(3, '0')}]`
}

export function parseTtmlLyric(xml: string): LX.Music.LyricInfo | null {
  const root = readDocument(xml)
  if (!root) return null
  const absolute = 'itunes:timing' in root.attrs
  const lines: Array<{ time: number, text: string, words?: string, translation: string, romanized: string }> = []

  function visit(nodes: Array<Element | string>, parentStart: number, row?: Row, timing?: { start: number, end: number }) {
    for (const node of nodes) {
      if (typeof node === 'string') {
        row?.words.push({ text: node.replace(/\s+/g, ' '), ...timing })
        continue
      }
      const { name, children, attrs } = node
      if (name === 'head' || attrs['ttm:role'] === 'x-bg') continue
      const begin = milliseconds(attrs.begin)
      const end = milliseconds(attrs.end)
      const start = begin == null ? parentStart : (absolute && attrs.begin.includes(':') ? begin : parentStart + begin)
      const stop = end == null ? start + (milliseconds(attrs.dur) ?? 0) : (absolute && attrs.end.includes(':') ? end : parentStart + end)
      if (name === 'p') {
        const line: Row = { words: [], translation: '', romanized: '' }
        visit(children, start, line)
        if (!Number.isSafeInteger(start) || start < 0) continue
        const first = line.words.findIndex(word => word.text.trim())
        if (first < 0) continue
        while (!line.words[line.words.length - 1].text.trim()) line.words.pop()
        line.words = line.words.slice(first)
        line.words[0].text = line.words[0].text.trimStart()
        const last = line.words[line.words.length - 1]
        last.text = last.text.trimEnd()
        const text = line.words.map(word => word.text).join('')
        const words = line.words.some(word => word.start != null)
          ? line.words.map((word, index) => {
            const from = word.start ?? line.words[index - 1]?.end ?? start
            return `<${Math.max(0, from - start)},${Math.max(1, (word.end ?? from) - from)}>${word.text.replace(/</g, '＜')}`
          }).join('') : undefined
        lines.push({ time: start, text, words, translation: line.translation, romanized: line.romanized })
      } else if (row && (attrs['ttm:role'] === 'x-translation' || attrs['ttm:role'] === 'x-roman')) {
        const annotation: Row = { words: [], translation: '', romanized: '' }
        visit(children, start, annotation)
        row[attrs['ttm:role'] === 'x-translation' ? 'translation' : 'romanized'] = annotation.words.map(word => word.text).join('').trim()
      } else if (name === 'br') {
        row?.words.push({ text: ' ', ...timing })
      } else {
        visit(children, start, row, begin != null && Number.isSafeInteger(stop) && stop > start ? { start, end: stop } : timing)
      }
    }
  }

  visit([root], 0)
  if (!lines.length) return null
  lines.sort((a, b) => a.time - b.time)
  const format = (field: 'text' | 'words' | 'translation' | 'romanized') => lines.flatMap(line => line[field] ? [`${stamp(line.time)}${line[field]}`] : []).join('\n')
  return { lyric: format('text'), lxlyric: format('words'), tlyric: format('translation'), rlyric: format('romanized') }
}
