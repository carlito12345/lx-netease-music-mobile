import { useEffect, type Ref } from 'react'
import { Image, StyleSheet, View } from 'react-native'
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated'
import Svg, { Circle, Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg'
import { type LyricPalette, type LyricStyle, type RippleMaterial } from './lyricStyles'
import RippleAtmosphere, { type RippleAtmosphereHandle } from './RippleAtmosphere'

export default function LyricAtmosphere({ palette: c, style, animate, pic, material = 'chrome', rippleRef }: {
  palette: LyricPalette, style: LyricStyle, animate: boolean, pic?: string | null, material?: RippleMaterial,
  rippleRef?: Ref<RippleAtmosphereHandle>,
}) {
  const drift = useSharedValue(0)
  useEffect(() => {
    cancelAnimation(drift)
    // Reanimated 3.16's set(fn) treats animation factories as functional updates.
    // Return the factory so it is constructed on UI, never evaluated on JS.
    if (animate && style !== 'ripple') drift.set(() => withRepeat(withTiming(1, { duration: 14000, easing: Easing.inOut(Easing.sin) }), -1, true))
    else drift.set(0)
    return () => { cancelAnimation(drift) }
  }, [animate, drift, style])
  const atmosphere = useAnimatedStyle(() => ({ transform: [{ translateX: -18 + drift.get() * 36 }, { translateY: 10 - drift.get() * 20 }, { scale: 1.04 + drift.get() * 0.04 }] }))
  const stars = useAnimatedStyle(() => ({ opacity: 0.6 + drift.get() * 0.35 }))
  if (style === 'ripple') return <RippleAtmosphere ref={rippleRef} palette={c} animate={animate} material={material} />
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden', backgroundColor: c.background }]}>
    {(style === 'sleeve' || style === 'depth') && pic ? <Image source={{ uri: pic }} blurRadius={28} resizeMode="cover" style={[StyleSheet.absoluteFill, { opacity: style === 'depth' ? 0.10 : 0.17 }]} /> : null}
    <Animated.View style={[{ position: 'absolute', left: '-15%', right: '-15%', top: 0, bottom: '-22%' }, atmosphere]}>
      <Svg width="100%" height="100%" viewBox="0 0 1000 1000" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id="lyric-glow-a"><Stop offset="0" stopColor={c.gold} stopOpacity={c.isDark ? 0.32 : 0.40} /><Stop offset="0.52" stopColor={c.gold} stopOpacity={c.isDark ? 0.15 : 0.22} /><Stop offset="1" stopColor={c.gold} stopOpacity={0} /></RadialGradient>
          <RadialGradient id="lyric-glow-b"><Stop offset="0" stopColor={c.raised} stopOpacity={0.9} /><Stop offset="0.65" stopColor={c.raised} stopOpacity={0.45} /><Stop offset="1" stopColor={c.raised} stopOpacity={0} /></RadialGradient>
        </Defs>
        <Ellipse cx="680" cy={style === 'focus' ? 680 : 880} rx="650" ry="650" fill="url(#lyric-glow-b)" />
        <Ellipse cx="270" cy={style === 'focus' ? 730 : 940} rx="570" ry="680" fill="url(#lyric-glow-a)" />
      </Svg>
    </Animated.View>
    {style === 'cosmos' && <Animated.View style={[StyleSheet.absoluteFill, stars]}>
      <Svg width="100%" height="100%" viewBox="0 0 1000 1000" preserveAspectRatio="none">
        {Array.from({ length: 64 }, (_, index) => <Circle key={index} cx={(index * 193 + 29) % 1000} cy={(index * 317 + 67) % 1000} r={index % 7 === 0 ? 1.8 : 0.8} fill={c.text} opacity={0.16 + (index % 5) * 0.12} />)}
      </Svg>
    </Animated.View>}
  </View>
}
