export const MINERADIO_MODES = [
  ['emily_cover', 'Emily Cover'], ['tunnel', 'Tunnel'], ['planet', 'Orbit'], ['void', 'Void'],
  ['vinyl', 'Vinyl'], ['star_river', 'Star River'], ['skull', 'Skull'],
  ['sonic_topography', 'Sonic Topography'], ['sonic_workshop', 'Sonic Workshop'],
] as const

export const FOLIA_MODES = [
  'cadenza', 'cappella', 'claddagh', 'classic', 'diorama', 'nebbia', 'fume', 'hanabi', 'lumiere',
  'machi', 'monet', 'partita', 'pendolo', 'sonnet', 'still', 'tempera', 'tilt',
] as const

export const FOLIA_BACKGROUNDS = ['common', 'latent', 'monet', 'nomand', 'sora', 'url'] as const

export type ExternalEffect = { engine: 'folia' | 'mineradio', mode: string, label: string }
export const effectTitle = (name: string) => name[0].toUpperCase() + name.slice(1)
export function foliaEmbedUrl(value: unknown) {
  if (typeof value !== 'string') return ''
  const url = value.trim()
  const host = /^https:\/\/([^\s/?#@]+)[^\s]*$/i.exec(url)?.[1]
  return host && !host.toLowerCase().startsWith('appassets.androidplatform.net') ? url : ''
}

export function resolveExternalEffect(value: unknown): ExternalEffect | null {
  if (typeof value !== 'string') return null
  const [engine, mode] = value.split(':')
  if (engine === 'folia' && FOLIA_MODES.some(item => item === mode)) return { engine, mode, label: effectTitle(mode) }
  const entry = engine === 'mineradio' ? MINERADIO_MODES.find(([id]) => id === mode) : undefined
  return entry ? { engine: 'mineradio', mode: entry[0], label: entry[1] } : null
}
