import chinese from '@/utils/simplify-chinese-main/chinese'

const simplified = new Map(Object.entries(chinese).map(([simple, traditional]) => [traditional, simple]))
const variants = { 裡: '里', 裏: '里', 臺: '台', 檯: '台', 颱: '台', 週: '周' }
const simplify = text => [...String(text || '').normalize('NFKC')].map(char => variants[char] || simplified.get(char) || char).join('')
const normalize = text => simplify(text).toLowerCase().replace(/[\s'.,，&"、()（）`~\-<>|/\][!?！？:：·]+/g, '')
const version = /\b(?:live|remix|mix|cover|instrumental|acoustic|demo|piano|edit|version)\b|现场|演唱会|翻唱|钢琴|伴奏|混音/i
const presentation = /^(?:official(?:\s+(?:music|lyric))?\s*(?:video|audio|mv)|lyric(?:s|\s+video)?|music\s+video|mv|m\/v|audio|hd|4k|1080p|官方(?:mv|音频|视频|音乐录影带|完整版)|高清|中[英]?字幕|歌词版|(?:\d{4}\s+)?remaster(?:ed)?(?:\s+\d{4})?)$/i
const artistName = text => normalize(String(text || '').replace(/\s*-\s*Topic$/i, ''))

// Remove presentation labels and bilingual translations; retain performance/version labels.
export function platformSongTitle(name, singer) {
  let title = simplify(name).replace(/[\[(【]([^\])】]+)[\])】]/g, (whole, label) => presentation.test(label.trim()) ? '' : whole).trim()
  title = title.replace(/\s+[-–—]\s+((?:official|\d{4}\s+remaster|remaster)[^()]*)$/i,
    (whole, label) => presentation.test(label.trim()) ? '' : whole).trim()
  const prefix = /^(.{1,100}?)\s*[-–—]\s*(.+)$/.exec(title)
  if (prefix && artistName(prefix[1]) === artistName(singer)) title = prefix[2].trim()
  const quoted = /^(.*?)《([^》]+)》\s*$/.exec(title)
  if (quoted && artistName(quoted[1]) === artistName(singer) && !version.test(quoted[2])) title = quoted[2]
  title = title.replace(/\s*\(([a-z][a-z\d\s.,'!?-]{3,})\)\s*$/i,
    (whole, translation) => /[\u3400-\u9fff]/.test(title.slice(0, -whole.length)) && !version.test(translation) ? '' : whole).trim()
  return title || simplify(name)
}
const seconds = text => String(text || '').split(':').reduce((sum, part) => sum * 60 + Number(part), 0)
const han = text => /[\u3400-\u9fff]/.test(text)
const latin = text => /[a-z]/i.test(text) && !han(text)

// Foreign libraries often publish an English artist and a traditional Chinese title.
// Keep this policy separate from exact local-file/lyric matching.
export async function findPlatformMusic(info, search) {
  const title = platformSongTitle(info.name, info.singer)
  const name = normalize(title), singer = artistName(info.singer), album = normalize(info.albumName)
  const duration = seconds(info.interval)
  if (!name) return []
  const collect = lists => lists.flatMap(row => row.list || []).filter(row => normalize(platformSongTitle(row.name, row.singer)) === name)
  const difference = row => duration > 0 && seconds(row.interval) > 0 ? Math.abs(duration - seconds(row.interval)) : Infinity
  const artistMatches = row => [row.singer, ...(Array.isArray(row.singerAliases) ? row.singerAliases : [])].some(value => {
    const artist = artistName(value)
    return !!singer && !!artist && (singer === artist || (artist.includes(singer) || singer.includes(artist))
      && /[()（）]/.test(String(value) + String(info.singer)))
  })
  const strong = row => (artistMatches(row) && (difference(row) < 5 || !duration || !seconds(row.interval)))
    || !!album && normalize(row.albumName) === album && difference(row) < 5
  const first = collect(await search({ name: title, singer: String(info.singer || '').replace(/\s*-\s*Topic$/i, ''), source: info.source, limit: 25, timeoutMs: 4000 }))
  let matches = first.filter(strong)
  if (!matches.length) {
    const all = [...first, ...collect(await search({ name: title, singer: '', source: info.source, limit: 50, timeoutMs: 4000 }))]
    matches = all.filter(strong)
    if (!matches.length && latin(info.singer) && duration > 0) {
      // Accept a translated artist only when two platforms agree on one artist and the same recording length.
      const candidates = all.filter(row => han(row.singer) && difference(row) <= 2)
      const groups = new Map()
      for (const row of candidates) {
        const artist = artistName(row.singer)
        if (!groups.has(artist)) groups.set(artist, [])
        groups.get(artist).push(row)
      }
      const agreed = [...groups.values()].filter(rows => new Set(rows.map(row => row.source)).size >= 2)
      if (agreed.length === 1) matches = agreed[0]
    }
  }
  const seen = new Set()
  return matches.sort((a, b) => Number(artistMatches(b)) - Number(artistMatches(a)) || difference(a) - difference(b))
    .filter(row => { const key = `${row.source}:${row.songmid ?? row.id}`; if (seen.has(key)) return false; seen.add(key); return true })
}
