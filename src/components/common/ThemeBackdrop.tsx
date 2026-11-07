import { Image, StyleSheet, View } from 'react-native'
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg'
import { useAuralis, type Palette } from '@/theme/auralis'

export default function ThemeBackdrop({ palette, material, player = false, artwork }: {
  palette?: Palette, material?: string, player?: boolean, artwork?: string | null,
}) {
  const active = useAuralis()
  const c = palette ?? active
  const kind = material ?? active.material
  const glow = 'glow' in c ? c.glow : undefined
  const haze = 'haze' in c ? c.haze : undefined
  const warm = kind === 'ember'
  const showArtwork = warm && player && !!artwork
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: c.background }]}>
    {showArtwork && <Image source={{ uri: artwork }} resizeMode="cover" resizeMethod="resize" blurRadius={24}
      style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '65%', opacity: active.isDark ? 0.22 : 0.12 }} />}
    {glow && haze ? <Svg width="100%" height="100%">
      <Defs>
        <RadialGradient id="theme-glow" cx={warm ? '94%' : '58%'} cy={player ? '19%' : '4%'} rx={warm ? '76%' : '79%'} ry={player ? '54%' : '38%'}>
          <Stop offset="0" stopColor={glow} stopOpacity={player ? 0.50 : 0.33} />
          <Stop offset="0.44" stopColor={glow} stopOpacity={0.20} />
          <Stop offset="1" stopColor={glow} stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id="theme-haze" cx={warm ? '14%' : '13%'} cy={warm ? '23%' : '73%'} rx={warm ? '82%' : '94%'} ry={warm ? '58%' : '48%'}>
          <Stop offset="0" stopColor={haze} stopOpacity={player ? 0.46 : 0.30} />
          <Stop offset="0.50" stopColor={haze} stopOpacity={0.16} />
          <Stop offset="1" stopColor={haze} stopOpacity={0} />
        </RadialGradient>
        {showArtwork && <LinearGradient id="theme-artwork-fade" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0.15" stopColor={c.background} stopOpacity="0" />
          <Stop offset="0.60" stopColor={c.background} />
          <Stop offset="1" stopColor={c.background} />
        </LinearGradient>}
      </Defs>
      {showArtwork && <Rect width="100%" height="100%" fill="url(#theme-artwork-fade)" />}
      <Rect width="100%" height="100%" fill="url(#theme-haze)" />
      <Rect width="100%" height="100%" fill="url(#theme-glow)" />
    </Svg> : kind !== 'classic' && <Svg width="100%" height="100%">
      <Defs><LinearGradient id="theme-material" x1="0" y1="0" x2={kind === 'metal' ? '1' : '0.65'} y2={kind === 'metal' ? '0' : '1'}>
        <Stop offset="0" stopColor={c.raised} stopOpacity="0.65" /><Stop offset="0.2" stopColor={c.surface} stopOpacity="0.2" /><Stop offset="0.5" stopColor={c.background} /><Stop offset="0.85" stopColor={c.raised} stopOpacity="0.45" /><Stop offset="1" stopColor={c.surface} stopOpacity="0.3" />
      </LinearGradient></Defs>
      <Rect width="100%" height="100%" fill="url(#theme-material)" />
      {kind === 'metal' && <><Rect x="13%" width="1" height="100%" fill={c.border} opacity="0.22" /><Rect x="87%" width="1" height="100%" fill={c.border} opacity="0.22" /></>}
    </Svg>}
  </View>
}
