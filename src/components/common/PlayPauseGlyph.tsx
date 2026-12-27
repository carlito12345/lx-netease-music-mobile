import { useEffect } from 'react'
import Svg, { Path } from 'react-native-svg'
import Animated, { cancelAnimation, Easing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated'
import useInterfaceMotion from './useInterfaceMotion'
import { playPausePoints } from './playPauseShape'

const AnimatedPath = Animated.createAnimatedComponent(Path)
export default function PlayPauseGlyph({ playing, size, color }: { playing: boolean, size: number, color: string }) {
  const motion = useInterfaceMotion()
  const progress = useSharedValue(playing ? 1 : 0)
  useEffect(() => {
    progress.value = motion ? withTiming(playing ? 1 : 0, { duration: 180, easing: Easing.bezier(0.23, 1, 0.32, 1) }) : playing ? 1 : 0
    return () => { cancelAnimation(progress) }
  }, [playing, motion, progress])
  const left = useAnimatedProps(() => ({ d: 'M ' + playPausePoints(progress.value) + ' Z' }))
  const right = useAnimatedProps(() => ({ d: 'M ' + playPausePoints(progress.value, true) + ' Z' }))
  return <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false} pointerEvents="none">
    <AnimatedPath animatedProps={left} fill={color} /><AnimatedPath animatedProps={right} fill={color} />
  </Svg>
}
