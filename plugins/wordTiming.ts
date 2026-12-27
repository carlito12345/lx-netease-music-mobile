export type WordSpan = { from: number, to: number, start: number, end: number }
/** LX 逐字协议：[mm:ss.xxx]<相对起点,时长>文本。 */
export function wordSpans(raw: string, text: string, at: number, fallbackStart: number, fallbackEnd: number): WordSpan[] {
  let closest: { time: number, body: string } | undefined
  const normalized = text.replace(/\s/g, '')
  for (const line of raw.split('\n')) {
    const match = /^\[(\d+):(\d+(?:\.\d+)?)\](.*)$/.exec(line)
    if (!match || match[3].replace(/<\d+,\d+>/g, '').replace(/\s/g, '') !== normalized) continue
    const time = (Number(match[1]) * 60 + Number(match[2])) * 1000
    if (!closest || Math.abs(time - at) < Math.abs(closest.time - at)) closest = { time, body: match[3] }
  }
  if (closest) {
    const words = [...closest.body.matchAll(/<(\d+),(\d+)>([^<]*)/g)]
    if (words.map(word => word[3]).join('') === text) {
      let from = 0
      return words.map(word => { const to = from + word[3].length, span = { from, to, start: closest!.time + Number(word[1]), end: closest!.time + Number(word[1]) + Math.max(1, Number(word[2])) }; from = to; return span }).slice(0, 160)
    }
  }
  return [{ from: 0, to: text.length, start: fallbackStart, end: Math.max(fallbackStart + 1, fallbackEnd) }]
}
