import { useTheme } from '@/store/theme/hook'

// Measured from the supplied 2.7.0 reference at 720 × 960 dp.
export const AURALIS = {
  dark: { background: '#080d13', surface: '#101925', raised: '#162130', border: '#273242', text: '#f3f5f8', muted: '#a0adbf', gold: '#e8b94f', onGold: '#17130a' },
  light: { background: '#f5f6f8', surface: '#ffffff', raised: '#e9edf3', border: '#cdd5e0', text: '#19202b', muted: '#566479', gold: '#8b5f11', onGold: '#ffffff' },
  gutter: 22.5,
  gap: 18,
  miniClearance: 132,
} as const

export const useAuralis = () => useTheme().isDark ? AURALIS.dark : AURALIS.light
