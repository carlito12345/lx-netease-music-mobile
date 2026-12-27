import type { CatalogPlugin, InstalledPlugin } from './index'

export const extensionCategories = [
  ['all', '全部', 'layers'], ['theme', '主题', 'palette'], ['player', '播放器', 'album'],
  ['immersive', '沉浸歌词', 'lyrics'], ['font', '字体', 'format-size'], ['equalizer', 'EQ', 'graphic-eq'], ['function', '功能', 'tune'],
] as const
export type ExtensionCategory = typeof extensionCategories[number][0]
export const extensionCategory = (item: Pick<CatalogPlugin, 'id' | 'kind'>): ExtensionCategory => {
  if (item.kind === 'theme' || item.kind === 'font' || item.kind === 'equalizer') return item.kind
  if (/^visual\.(folia|mineradio)\./.test(item.id)) return 'immersive'
  if (/^lyrics\.(ink-|depth-alternate|line-focus)/.test(item.id)) return 'function'
  if (['visual.recommendation-wall', 'visual.lyric-prism', 'visual.cover-world', 'visual.cover-flow', 'visual.lyric-cleanup'].includes(item.id)) return 'function'
  return item.kind === 'lyrics' ? 'immersive' : item.kind === 'visual' ? 'player' : 'function'
}
export function extensionEntries(catalog: CatalogPlugin[], installed: InstalledPlugin[]) {
  const entries = new Map(catalog.map(item => [item.id, item]))
  for (const item of installed) if (!entries.has(item.id)) entries.set(item.id, {
    id: item.id, kind: item.kind, name: item.descriptor.name ?? item.id, version: item.version, sdk: 1, minHost: 72062, bytes: 0,
  })
  return [...entries.values()].sort((a, b) => {
    const rank = (item: CatalogPlugin) => extensionCategories.findIndex(([id]) => id === extensionCategory(item))
    return rank(a) - rank(b) || a.name.localeCompare(b.name, 'zh-CN')
  })
}
export const extensionPreviewPage = (item: Pick<CatalogPlugin, 'id' | 'kind'>) => {
  const category = extensionCategory(item)
  if (category === 'function' || item.id === 'visual.recommendation-wall' || item.id === 'visual.lyric-prism') return undefined
  return category === 'theme' ? 'themes' : category === 'font' ? 'fonts' : category === 'player' ? 'visuals' : 'lyrics'
}
