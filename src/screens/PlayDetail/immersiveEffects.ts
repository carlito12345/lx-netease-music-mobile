export const MINERADIO_MODES = [
  ['emily_cover', '艾米莉封面'], ['tunnel', '滚筒'], ['planet', '星球'], ['void', '虚空'],
  ['vinyl', '唱片'], ['star_river', '星河'], ['skull', '安魂'],
  ['sonic_topography', '音域回响·地形'], ['sonic_workshop', '音域回响·壁纸版'],
] as const

export const FOLIA_MODES = [
  ['cadenza', '心象'], ['cappella', '群唱'], ['claddagh', '回环'], ['classic', '流光'], ['diorama', '镜台'],
  ['nebbia', '雾笺'], ['fume', '浮名'], ['hanabi', '花火'], ['lumiere', '绘光'], ['machi', '町景'],
  ['monet', '莫奈'], ['partita', '云阶'], ['pendolo', '时计'], ['sonnet', '商籁'],
  ['still', '静止'], ['tempera', '凝彩'], ['tilt', '倾诉'],
] as const

export const FOLIA_BACKGROUNDS = [
  ['common', '通用'], ['latent', '隐现'], ['monet', '莫奈'], ['nomand', '漫游'], ['sora', '留空'], ['url', '嵌入网页'],
] as const

// Built-in lyric styles and these external engines are mutually exclusive looks.
// Keep one catalogue so every picker entry shows the same set of options.
export const EFFECT_GROUPS: Array<{ engine: 'mineradio' | 'folia', title: string, modes: ReadonlyArray<readonly [string, string]> }> = [
  { engine: 'mineradio', title: 'Mineradio', modes: MINERADIO_MODES },
  { engine: 'folia', title: 'Folia', modes: FOLIA_MODES },
]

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
  if (engine !== 'mineradio' && engine !== 'folia') return null
  const entry = (engine === 'mineradio' ? MINERADIO_MODES : FOLIA_MODES).find(([id]) => id === mode)
  return entry ? { engine, mode: entry[0], label: entry[1] } : null
}
