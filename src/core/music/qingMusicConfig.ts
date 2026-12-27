const handlers = {
  kw: ['fetchSearchMusic', 'fetchMusicDetail'],
  kg: ['kgSearchMusic', 'kgMusicDetail'],
  wy: ['wySearchMusic', 'wyMusicDetail'],
  tx: ['txSearchMusic', 'txMusicDetail'],
  qs: ['searchQsMusic', 'qsMusicDetail'],
  mg: ['mgSearchMusic', 'mgMusicDetail'],
} as const

const levels: Partial<Record<string, LX.Quality>> = {
  standard: '128k', exhigh: '320k', lossless: 'flac', hires: 'hires',
  atmos: 'atmos', atmos_plus: 'atmos_plus', master: 'master',
}
export const MAX_QING_MUSIC_CONFIG_SIZE = 256_000

export type QingMusicLine = {
  id: keyof typeof handlers
  name: string
  enabled: boolean
  qualities: LX.Quality[]
}

export function parseQingMusicConfig(input: unknown) {
  if (typeof input === 'string' && input.length > MAX_QING_MUSIC_CONFIG_SIZE) throw new Error('青听音源配置不能超过 256 KB')
  const config = typeof input === 'string' ? JSON.parse(input.trim().replace(/^\/\*[\s\S]*?\*\/\s*/, '')) as unknown : input
  const lines = (config as { lines?: unknown } | null)?.lines
  if (!Array.isArray(lines) || !lines.length || lines.length > 50) throw new Error('青听配置需要包含 1 至 50 条线路')

  const supported = new Map<QingMusicLine['id'], QingMusicLine>()
  const unsupported = new Set<string>()
  for (const line of lines) {
    if (!line || typeof line.id !== 'string' || typeof line.name !== 'string' || !line.name.trim() ||
        typeof line.searchApi !== 'string' || typeof line.detailApi !== 'string' || !Array.isArray(line.levels)) {
      throw new Error('青听线路缺少名称、接口或音质配置')
    }
    const name = line.name.trim().slice(0, 80)
    const id = line.id as QingMusicLine['id']
    const handler = Object.prototype.hasOwnProperty.call(handlers, id) ? handlers[id] : undefined
    const qualities = [...new Set<LX.Quality>(line.levels.flatMap((level: unknown) =>
      typeof level === 'string' && Object.prototype.hasOwnProperty.call(levels, level) ? [levels[level]!] : []))]
    if (!handler || line.searchApi !== handler[0] || line.detailApi !== handler[1] || !qualities.length) {
      unsupported.add(name)
      continue
    }
    supported.set(id, { id, name, enabled: line.enabled !== false, qualities })
  }
  return { lines: [...supported.values()], unsupported: [...unsupported] }
}

export function pickQingMusicQuality(
  preferred: string, configured: LX.Quality[], available: LX.Music.MusicInfoOnline['meta']['_qualitys'],
  ranked: readonly LX.Quality[],
) {
  const availableQualities = Object.keys(available)
  const choices = ranked.filter(quality => configured.includes(quality) &&
    (!availableQualities.length || !!available[quality]))
  const permitted = choices.length ? choices : ranked.filter(quality => configured.includes(quality))
  const preferredIndex = ranked.findIndex(quality => quality === preferred)
  return permitted.find(quality => ranked.indexOf(quality) >= preferredIndex) ?? permitted[permitted.length - 1]
}
