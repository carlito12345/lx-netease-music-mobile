import { useTheme } from '@/store/theme/hook'
import { useInstalledPlugins } from '@/plugins/features'
import { collectionFor, type ThemeCollection } from './pluginThemes'
import { createContext, useContext } from 'react'

export const PlayerClearance = createContext(132)

export { THEME_COLLECTIONS, collectionFor, type ThemeCollection } from './pluginThemes'
export type Palette = ThemeCollection['dark']
export const usesGlassSurface = (material: string) => material === 'liquid-glass' || material === 'frosted-glass'
export const navigationUsesUnderline = (material: string) => ['record', 'cinema', 'metal', 'glass'].includes(material)

export const discoveryFeatureCount = (material: string) => {
  switch (material) {
    case 'collage': return 4
    case 'satin': return 3
    case 'record':
    case 'ember': return 5
    case 'cinema':
    case 'cobalt':
    case 'nightwave':
    case 'ceramic':
    case 'glass':
    case 'metal': return 1
    default: return 0
  }
}

export const playerComposition = (material: string) => {
  switch (material) {
    case 'cobalt': return 'disc'
    case 'record': return 'sleeve'
    case 'collage': return 'panel'
    case 'cinema': return 'wide'
    case 'nightwave': return 'wave'
    case 'metal': return 'deck'
    default: return 'cover'
  }
}

// Measured from the supplied 2.7.0 reference at 720 × 960 dp.
export const AURALIS = {
  dark: { background: '#080d13', surface: '#101925', raised: '#162130', border: '#273242', text: '#f3f5f8', muted: '#a0adbf', gold: '#e8b94f', onGold: '#17130a' },
  light: { background: '#f5f6f8', surface: '#ffffff', raised: '#e9edf3', border: '#cdd5e0', text: '#19202b', muted: '#566479', gold: '#8b5f11', onGold: '#ffffff' },
  gutter: 22.5,
  gap: 18,
  miniClearance: 132,
} as const

export const useAuralis = () => {
  useInstalledPlugins()
  const miniClearance = useContext(PlayerClearance)
  const theme = useTheme()
  const collection = collectionFor(theme.id)
  const palette = collection ? collection[theme.isDark ? 'dark' : 'light'] : {
    background: theme['c-content-background'], surface: theme['c-main-background'],
    raised: theme['c-primary-background'], border: theme['c-border-background'],
    text: theme['c-font'], muted: theme['c-font-label'], gold: theme['c-primary'], onGold: theme['c-primary-font-on-primary'],
  }
  return { ...palette, isDark: theme.isDark, material: collection?.material ?? 'classic', radius: collection?.radius ?? 22, collection, miniClearance }
}
