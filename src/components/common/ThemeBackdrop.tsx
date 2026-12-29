import { Image, Platform, requireNativeComponent, StyleSheet, View, type ViewProps } from 'react-native'
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg'
import { useAuralis, type Palette } from '@/theme/auralis'
import { usePlayerMusicInfo } from '@/store/player/hook'
const Atmosphere = Platform.OS === 'android' ? requireNativeComponent<ViewProps>('LXNativeAtmosphere') : null

export default function ThemeBackdrop({ palette, material, player = false, artwork }: {
  palette?: Palette, material?: string, player?: boolean, artwork?: string | null,
}) {
  const active = useAuralis()
  const music = usePlayerMusicInfo()
  const c = palette ?? active
  const kind = material ?? active.material
  const glow = 'glow' in c ? c.glow : undefined
  const haze = 'haze' in c ? c.haze : undefined
  const warm = kind === 'ember'
  const cobalt = kind === 'cobalt'
  const collage = kind === 'collage'
  const liquid = kind === 'liquid-glass'
  const frosted = kind === 'frosted-glass'
  const image = artwork ?? (liquid ? music.pic : undefined)
  const showArtwork = ((warm || cobalt) && player || liquid) && !!image
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: c.background }]}>
    {showArtwork && <Image source={{ uri: image! }} resizeMode="cover" resizeMethod="resize" blurRadius={liquid ? 0 : 24}
      style={[StyleSheet.absoluteFill, { opacity: liquid ? active.isDark ? 0.34 : 0.15 : active.isDark ? 0.22 : 0.12 }]} />}
    {glow && haze ? <Svg width="100%" height="100%">
      <Defs>
        <RadialGradient id="theme-glow" cx={warm || collage || frosted ? '94%' : '58%'} cy={frosted ? '86%' : cobalt && player ? '86%' : player ? '19%' : '4%'} rx={warm ? '76%' : '79%'} ry={player || frosted ? '54%' : '38%'}>
          <Stop offset="0" stopColor={glow} stopOpacity={frosted ? 0.48 : player ? 0.50 : 0.33} />
          <Stop offset="0.44" stopColor={glow} stopOpacity={frosted ? 0.28 : 0.20} />
          <Stop offset="1" stopColor={glow} stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id="theme-haze" cx={warm ? '14%' : '13%'} cy={warm ? '23%' : frosted ? '68%' : '73%'} rx={warm ? '82%' : '94%'} ry={warm ? '58%' : '48%'}>
          <Stop offset="0" stopColor={haze} stopOpacity={frosted ? 0.40 : player ? 0.46 : 0.30} />
          <Stop offset="0.50" stopColor={haze} stopOpacity={frosted ? 0.24 : 0.16} />
          <Stop offset="1" stopColor={haze} stopOpacity={0} />
        </RadialGradient>
        {showArtwork && <LinearGradient id="theme-artwork-fade" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0.15" stopColor={c.background} stopOpacity="0" />
          <Stop offset="0.80" stopColor={c.background} stopOpacity="0.75" />
          <Stop offset="1" stopColor={c.background} stopOpacity={liquid ? 0.45 : 1} />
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
    {Atmosphere && <Atmosphere style={StyleSheet.absoluteFill} pointerEvents="none" importantForAccessibility="no-hide-descendants" />}
  </View>
}
