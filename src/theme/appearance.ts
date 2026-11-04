import { Appearance } from 'react-native'
import { setTheme } from '@/core/theme'
import { updateSetting } from '@/core/common'
import { type ThemeCollection } from './auralis'

export type AppearanceMode = 'light' | 'dark' | 'system'

export function applyCollection(collection: ThemeCollection, appearance: AppearanceMode) {
  const isDark = appearance === 'system' ? Appearance.getColorScheme() === 'dark' : appearance === 'dark'
  updateSetting({
    'common.isAutoTheme': appearance === 'system',
    'theme.lightId': `${collection.id}_light`,
    'theme.darkId': `${collection.id}_dark`,
  })
  setTheme(`${collection.id}_${isDark ? 'dark' : 'light'}`)
}
