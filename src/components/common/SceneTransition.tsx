import useInterfaceMotion from './useInterfaceMotion'
import { INTERFACE_MOTION } from '@/utils/motion'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Platform, StyleSheet, View } from 'react-native'
import Animated, { Easing, FadeIn, ReduceMotion, runOnJS } from 'react-native-reanimated'
import { SceneEffectsContext, useSceneEffectsReady } from './SceneEffects'

function SceneFrame({ children, duration, animate, deferEffects }: { children: ReactNode, duration: number, animate: boolean, deferEffects: boolean }) {
  const initialMotion = useRef(animate).current
  const parentReady = useSceneEffectsReady()
  const [ready, setReady] = useState(!deferEffects)
  const mounted = useRef(true)
  const pending = useRef<number>()
  const revealEffects = useCallback(() => {
    if (!deferEffects || !mounted.current || pending.current != null) return
    pending.current = requestAnimationFrame(() => { if (mounted.current) setReady(true) })
  }, [deferEffects])
  const entering = useMemo(() => {
    if (!initialMotion) return undefined
    const fade = FadeIn.withInitialValues({ opacity: 0.9 }).duration(duration)
      .easing(Easing.bezierFn(0.23, 1, 0.32, 1)).reduceMotion(ReduceMotion.System)
    return deferEffects ? fade.withCallback(finished => { 'worklet'; if (finished) runOnJS(revealEffects)() }) : fade
  }, [initialMotion, duration, deferEffects, revealEffects])
  useEffect(() => {
    mounted.current = true
    if (!initialMotion) revealEffects()
    return () => { mounted.current = false; if (pending.current != null) cancelAnimationFrame(pending.current) }
  }, [initialMotion, revealEffects])
  return <Animated.View collapsable={false} style={StyleSheet.absoluteFill} entering={entering}>
    <SceneEffectsContext.Provider value={parentReady && ready}>{children}</SceneEffectsContext.Provider>
  </Animated.View>
}

type Props = { sceneKey: string, children: ReactNode, duration?: number, deferEffects?: boolean }
function AnimatedSceneTransition({ sceneKey, children, duration = INTERFACE_MOTION.scene, deferEffects = false }: Props) {
  const mounted = useRef(false)
  const motion = useInterfaceMotion()
  useEffect(() => { mounted.current = true }, [])
  return <View collapsable={false} style={{ flex: 1, overflow: 'hidden' }}>
    <SceneFrame key={sceneKey} duration={duration} animate={mounted.current && motion} deferEffects={deferEffects}>{children}</SceneFrame>
  </View>
}

export default function SceneTransition(props: Props) {
  return Platform.OS === 'android'
    ? <View key={props.sceneKey} style={{ flex: 1, overflow: 'hidden' }}>{props.children}</View>
    : <AnimatedSceneTransition {...props} />
}
