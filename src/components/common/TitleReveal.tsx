import { useEffect, useRef } from 'react'
import { View, type TextProps } from 'react-native'
import Animated, { Easing, FadeInUp, ReduceMotion } from 'react-native-reanimated'
import useInterfaceMotion from './useInterfaceMotion'

export default function TitleReveal({ trackId, ...props }: TextProps & { trackId: string }) {
  const mounted = useRef(false)
  const motion = useInterfaceMotion()
  useEffect(() => { mounted.current = true }, [])
  return <View style={{ overflow: 'hidden' }}><Animated.Text key={trackId} {...props}
    entering={mounted.current && motion ? FadeInUp.duration(180).withInitialValues({ opacity: 0.85, transform: [{ translateY: 7 }] }).easing(Easing.bezierFn(0.23, 1, 0.32, 1)).reduceMotion(ReduceMotion.System) : undefined} /></View>
}
