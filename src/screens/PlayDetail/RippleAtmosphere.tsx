import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { cancelAnimation, Easing, useAnimatedProps, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated'
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import { type LyricPalette } from './lyricStyles'

const Ring = Animated.createAnimatedComponent(Circle)
function WaterRing({ phase, offset, bottom, palette: c }: { phase: SharedValue<number>, offset: number, bottom: boolean, palette: LyricPalette }) {
  const edge = useAnimatedProps(() => {
    const t = (phase.get() + offset) % 1
    return { r: 160 + t * 690, opacity: (1 - t) * 0.18 }
  })
  const shade = useAnimatedProps(() => {
    const t = (phase.get() + offset) % 1
    return { r: 160 + t * 690, opacity: (1 - t) * 0.11 }
  })
  return <>
    <Ring animatedProps={shade} cx={bottom ? 500 : 450} cy={bottom ? 1740 : -160} fill="none" stroke={c.background} strokeWidth={56} />
    <Ring animatedProps={edge} cx={bottom ? 500 : 450} cy={bottom ? 1740 : -160} fill="none" stroke={c.text} strokeWidth={1.1} />
  </>
}
export default function RippleAtmosphere({ palette: c, animate }: { palette: LyricPalette, animate: boolean }) {
  const phase = useSharedValue(0)
  useEffect(() => {
    cancelAnimation(phase)
    if (animate) {
      const target = phase.get() + 1
      phase.set(() => withRepeat(withTiming(target, { duration: 6800, easing: Easing.linear }), -1, false))
    }
    return () => { cancelAnimation(phase) }
  }, [animate, phase])
  return <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
    <Svg width="100%" height="100%" viewBox="0 0 1000 1600" preserveAspectRatio="xMidYMid slice">
      <Defs><LinearGradient id="ripple-ground" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={c.raised} /><Stop offset="0.48" stopColor={c.surface} /><Stop offset="1" stopColor={c.background} /></LinearGradient></Defs>
      <Rect width={1000} height={1600} fill="url(#ripple-ground)" />
      {[0, 1, 2].map(index => <WaterRing key={`top-${index}`} phase={phase} offset={index / 3} bottom={false} palette={c} />)}
      {[0, 1, 2].map(index => <WaterRing key={`bottom-${index}`} phase={phase} offset={index / 3 + 0.12} bottom palette={c} />)}
    </Svg>
  </View>
}
