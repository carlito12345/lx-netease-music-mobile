import { StyleSheet, View } from 'react-native'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import { useAuralis, type Palette } from '@/theme/auralis'

export default function ThemeBackdrop({ palette, material }: { palette?: Palette, material?: string }) {
  const active = useAuralis()
  const c = palette ?? active
  const kind = material ?? active.material
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: c.background }]}>
    {kind !== 'classic' && <Svg width="100%" height="100%">
      <Defs><LinearGradient id="theme-material" x1="0" y1="0" x2={kind === 'metal' ? '1' : '0.65'} y2={kind === 'metal' ? '0' : '1'}>
        <Stop offset="0" stopColor={c.raised} stopOpacity="0.65" /><Stop offset="0.2" stopColor={c.surface} stopOpacity="0.2" /><Stop offset="0.5" stopColor={c.background} /><Stop offset="0.85" stopColor={c.raised} stopOpacity="0.45" /><Stop offset="1" stopColor={c.surface} stopOpacity="0.3" />
      </LinearGradient></Defs>
      <Rect width="100%" height="100%" fill="url(#theme-material)" />
      {kind === 'metal' && <><Rect x="13%" width="1" height="100%" fill={c.border} opacity="0.22" /><Rect x="87%" width="1" height="100%" fill={c.border} opacity="0.22" /></>}
    </Svg>}
  </View>
}
