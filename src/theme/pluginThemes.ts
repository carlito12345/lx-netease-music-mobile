import base from './coreCollections.json'
import frostedGlass from './frostedGlass.json'
import { pluginSnapshot, subscribePlugins } from '@/plugins/features'

export type ThemePalette = { background: string, surface: string, raised: string, border: string, text: string, muted: string, gold: string, onGold: string, accentEnd?: string, glow?: string, haze?: string }
export type ThemeCollection = { id: string, name: string, description: string, material: string, radius: number, dark: ThemePalette, light: ThemePalette }
export const BUNDLED_THEME_COLLECTIONS: ThemeCollection[] = [...base, frostedGlass]
export const THEME_COLLECTIONS: ThemeCollection[] = [...BUNDLED_THEME_COLLECTIONS]
const roles = ['background', 'surface', 'raised', 'border', 'text', 'muted', 'gold', 'onGold'] as const
let previous: unknown
function refresh() {
  const installed = pluginSnapshot().installed
  if (installed === previous) return
  previous = installed
  const extra = installed.filter(item => item.kind === 'theme').map(item => item.descriptor.collection as ThemeCollection).filter(item => item &&
    /^[a-z][a-z0-9-]+$/.test(item.id) && typeof item.name === 'string' && typeof item.material === 'string' && Number.isFinite(item.radius) &&
    ['light', 'dark'].every(mode => roles.every(role => /^#[\da-f]{6}$/i.test(item[mode as 'light' | 'dark']?.[role]))))
  const collections = new Map([...BUNDLED_THEME_COLLECTIONS, ...extra].map(item => [item.id, item]))
  THEME_COLLECTIONS.splice(0, THEME_COLLECTIONS.length, ...collections.values())
}
refresh(); subscribePlugins(refresh)
export const collectionFor = (id: string) => THEME_COLLECTIONS.find(item => id === `${item.id}_dark` || id === `${item.id}_light`)
export const installedThemes = (): LX.Theme[] => pluginSnapshot().installed.filter(item => item.kind === 'theme').flatMap(item => Array.isArray(item.descriptor.themes) ? item.descriptor.themes as LX.Theme[] : [])
