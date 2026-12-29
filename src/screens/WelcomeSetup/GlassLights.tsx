import { Animated, StyleSheet, View } from 'react-native'
import { GradientFill } from '@/screens/Home/Auralis/Primitives'
import { type Palette } from '@/theme/auralis'

export type WelcomeLightMotion = {
  page: Animated.Value
  drift: Animated.Value
  lastPage: number
}

export default function GlassLights({ palette, motion, dark, stage = false }: {
  palette: Palette
  motion: WelcomeLightMotion
  dark: boolean
  stage?: boolean
}) {
  const slide = motion.page.interpolate({ inputRange: [0, motion.lastPage], outputRange: [-18, 43], extrapolate: 'clamp' })
  const counter = motion.page.interpolate({ inputRange: [0, motion.lastPage], outputRange: [12, -30], extrapolate: 'clamp' })
  const float = motion.drift.interpolate({ inputRange: [0, 0.5, 1], outputRange: [-12, 21, -12] })
  const shimmer = motion.drift.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.52, 0.86, 0.52] })
  const glow = palette.glow ?? palette.gold
  const haze = palette.haze ?? palette.raised
  const reflected = dark ? palette.text : palette.surface
  return <View pointerEvents="none" importantForAccessibility="no-hide-descendants"
    style={[StyleSheet.absoluteFillObject, styles.clip, stage && { backgroundColor: palette.background }]}>
    <Animated.View style={[styles.upper, {
      opacity: stage ? 1 : 0.46, transform: [{ translateX: slide }, { translateY: float }, { rotate: '-21deg' }],
    }]}>
      <GradientFill from={glow} to={glow + '00'} radial />
    </Animated.View>
    <Animated.View style={[styles.lower, {
      opacity: stage ? 1 : 0.35, transform: [{ translateX: counter }, { translateY: float }, { rotate: '-25deg' }],
    }]}>
      <GradientFill from={haze} to={haze + '00'} radial />
    </Animated.View>
    {stage && <Animated.View style={[styles.edge, {
      opacity: shimmer, transform: [{ translateX: slide }, { translateY: float }, { rotate: '-19deg' }],
    }]}>
      <GradientFill from={reflected + '6b'} to={reflected + '00'} radial />
    </Animated.View>}
  </View>
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  upper: { position: 'absolute', start: '-30%', top: '-5%', width: '150%', height: '59%', overflow: 'hidden' },
  lower: { position: 'absolute', end: '-39%', top: '34%', width: '155%', height: '68%', overflow: 'hidden' },
  edge: { position: 'absolute', start: '-24%', top: '13%', width: '152%', height: '44%', overflow: 'hidden' },
})
