import settingState from '@/store/setting/state'
import { installedPlugin } from './index'

type Rules = { standard: string, watermark: string, aggressive: string }
let raw = '', key = '', filtered = ''
/** 规则来自 melune-lyric-cleaner（Hayden Xue，MIT），由独立加密插件提供。 */
export function filterLrc(source: string, mode: 'off' | 'standard' | 'deep', rules?: Rules): string {
  if (mode === 'off' || !rules) return source
  const stamp = /^(?:\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\])+/
  const lines = source.split(/\r?\n/), timed = lines.filter(line => stamp.test(line))
  if (timed.length < 4) return source
  const standard = new RegExp(rules.standard, 'i'), watermark = new RegExp(rules.watermark, 'i'), extra = new RegExp(rules.aggressive, 'i')
  let index = 0, kept = 0
  const result = lines.filter(line => {
    if (!stamp.test(line)) return true
    const text = line.replace(stamp, '').trim(), boundary = index < 14 || index >= timed.length - 6
    index++
    const remove = text && (watermark.test(text) || boundary && (standard.test(text) || mode === 'deep' && extra.test(text)))
    if (!remove) kept++
    return !remove
  })
  return kept ? result.join('\n') : source
}
export function cleanLyric(source: string): string {
  const plugin = installedPlugin('visual.lyric-cleanup'), mode = settingState.setting?.['player.lyrics.cleanup'] ?? 'off'
  const next = mode + '/' + plugin?.directory
  if (raw === source && key === next) return filtered
  raw = source; key = next
  filtered = filterLrc(source, mode, plugin?.descriptor.cleanup)
  return filtered
}
