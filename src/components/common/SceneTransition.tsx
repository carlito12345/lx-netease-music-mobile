import { useEffect, useRef, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { Easing, FadeIn, FadeOut, ReduceMotion } from 'react-native-reanimated'

// Peer pages fade in place; navigation chrome and audio stay outside this boundary.
export default function SceneTransition({ sceneKey, children, duration = 140 }: { sceneKey: string, children: ReactNode, duration?: number }) {
  const mounted = useRef(false)
  useEffect(() => { mounted.current = true }, [])
  return <View collapsable={false} style={{ flex: 1, overflow: 'hidden' }}>
    <Animated.View key={sceneKey} collapsable={false} style={StyleSheet.absoluteFill}
      entering={mounted.current ? FadeIn.duration(duration).easing(Easing.bezierFn(0.23, 1, 0.32, 1)).reduceMotion(ReduceMotion.System) : undefined}
      exiting={FadeOut.duration(Math.min(120, duration)).reduceMotion(ReduceMotion.System)}>{children}</Animated.View>
  </View>
}
