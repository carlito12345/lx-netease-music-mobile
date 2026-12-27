import { Platform, processColor, requireNativeComponent, StyleSheet, type ViewProps } from 'react-native'
import type { Palette } from '@/theme/auralis'

const Surface = Platform.OS === 'android' ? requireNativeComponent<ViewProps & { configuration: string }>('LXNativeSurface') : null
export default function LiquidSurface({ palette, radius = 28 }: { palette: Palette & { material: string, isDark: boolean }, radius?: number }) {
  return Surface && palette.material === 'liquid-glass' ? <Surface pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}
    configuration={JSON.stringify({ material: palette.material, isDark: palette.isDark, surface: processColor(palette.surface), radius })} /> : null
}
