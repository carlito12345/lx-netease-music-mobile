import { forwardRef, useEffect, useState, type ElementRef } from 'react'
import { Platform, Pressable, StyleSheet, type PressableProps } from 'react-native'
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { INTERFACE_MOTION } from '@/utils/motion'
import useInterfaceMotion from './useInterfaceMotion'

const AnimatedPressable = Animated.createAnimatedComponent(Pressable)
type Props = PressableProps & { feedback?: 'opacity' | 'scale' }

// Keeps the real Pressable's hit box, ref, long press, cancellation and callbacks.
const AnimatedMotionPressable = forwardRef<ElementRef<typeof Pressable>, Props>(function AnimatedMotionPressable({
  style, disabled, feedback = 'opacity', onPressIn, onPressOut, ...props
}, ref) {
  const motion = useInterfaceMotion()
  const down = useSharedValue(0)
  const [pressed, setPressed] = useState(false)
  const resolved = typeof style === 'function' ? style({ pressed }) : style
  const base = StyleSheet.flatten(resolved)
  const opacity = typeof base?.opacity === 'number' ? base.opacity : 1
  const scale = feedback === 'scale' && !base?.transform
  useEffect(() => {
    cancelAnimation(down); down.set(0); setPressed(false)
    return () => { cancelAnimation(down) }
  }, [down, disabled, motion])
  const animated = useAnimatedStyle(() => ({
    opacity: opacity * (1 - down.value * 0.18),
    ...(scale ? { transform: [{ scale: 1 - (motion ? down.value * 0.03 : 0) }] } : {}),
  }))
  const press = (value: number) => {
    if (typeof style === 'function') setPressed(!!value)
    down.set(() => motion ? withTiming(value, {
      duration: value ? INTERFACE_MOTION.pressIn : INTERFACE_MOTION.pressOut,
      easing: Easing.bezier(...INTERFACE_MOTION.feedback),
    }) : value)
  }
  return <AnimatedPressable {...props} ref={ref} disabled={disabled}
    onPressIn={event => { press(1); onPressIn?.(event) }}
    onPressOut={event => { press(0); onPressOut?.(event) }} style={[resolved, animated]} />
})

export default forwardRef<ElementRef<typeof Pressable>, Props>(function MotionPressable({ style, feedback, ...props }, ref) {
  if (Platform.OS !== 'android') return <AnimatedMotionPressable {...props} feedback={feedback} style={style} ref={ref} />
  return <Pressable {...props} ref={ref} android_ripple={props.android_ripple ?? { color: '#80808024' }}
    style={state => {
      const resolved = typeof style === 'function' ? style(state) : style
      const base = StyleSheet.flatten(resolved)
      const opacity = typeof base?.opacity === 'number' ? base.opacity : 1
      return [resolved, state.pressed && { opacity: opacity * 0.82 }]
    }} />
})
