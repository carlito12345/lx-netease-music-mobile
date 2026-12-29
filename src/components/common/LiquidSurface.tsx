import { Platform, processColor, requireNativeComponent, StyleSheet, type ViewProps } from 'react-native'
import { usesGlassSurface, type Palette } from '@/theme/auralis'
import { useGlassOptions } from './NativeGallery'

const Surface = Platform.OS === 'android' ? requireNativeComponent<ViewProps & { configuration: string }>('LXNativeSurface') : null
export default function LiquidSurface({ palette, radius = 28 }: { palette: Palette & { material: string, isDark: boolean }, radius?: number }) {
  const glass = useGlassOptions()
  return Surface && usesGlassSurface(palette.material) ? <Surface pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}
    configuration={JSON.stringify({
      material: palette.material, isDark: palette.isDark, background: processColor(palette.background),
      surface: processColor(palette.surface), gold: processColor(palette.gold),
      accentEnd: processColor(palette.accentEnd ?? palette.gold), radius, ...glass,
    })} /> : null
}
