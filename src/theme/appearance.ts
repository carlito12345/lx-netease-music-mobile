import { Appearance } from 'react-native'
import { setTheme } from '@/core/theme'
import { updateSetting } from '@/core/common'
import { type ThemeCollection } from './auralis'

export type AppearanceMode = 'light' | 'dark' | 'system'

export function collectionAppearanceSettings(collection: ThemeCollection, appearance: AppearanceMode) {
  const isDark = appearance === 'system' ? Appearance.getColorScheme() === 'dark' : appearance === 'dark'
  return {
    'common.isAutoTheme': appearance === 'system',
    'theme.lightId': `${collection.id}_light`,
    'theme.darkId': `${collection.id}_dark`,
    'theme.id': `${collection.id}_${isDark ? 'dark' : 'light'}`,
  }
}

export function applyCollection(collection: ThemeCollection, appearance: AppearanceMode) {
  const { 'theme.id': id, ...settings } = collectionAppearanceSettings(collection, appearance)
  updateSetting(settings)
  setTheme(id)
}
