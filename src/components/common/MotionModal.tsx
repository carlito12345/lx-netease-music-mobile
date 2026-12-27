import { forwardRef, useCallback, useEffect, useRef, useState } from 'react'
import { Modal, Platform, StyleSheet, View, type ModalProps } from 'react-native'
import Animated, { cancelAnimation, Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { INTERFACE_MOTION } from '@/utils/motion'
import useInterfaceMotion from './useInterfaceMotion'

export type MotionOrigin = 'center' | 'bottom' | 'top' | 'left' | 'right'
type Props = Omit<ModalProps, 'animationType'> & { origin?: MotionOrigin, scrimColor?: string }

// Retain the native dialog through its exit; obsolete close callbacks cannot hide a reopened dialog.
const AnimatedMotionModal = forwardRef<Modal, Props>(function AnimatedMotionModal({
  visible = false, children, origin = 'center', scrimColor = 'transparent', onShow, onDismiss, onRequestClose, ...props
}, ref) {
  const motion = useInterfaceMotion()
  const [present, setPresent] = useState(visible)
  const requested = useRef(visible), shown = useRef(false), generation = useRef(0)
  requested.current = visible
  const progress = useSharedValue(visible && !motion ? 1 : 0)
  const finishHide = useCallback((ticket: number) => {
    if (ticket !== generation.current || requested.current) return
    shown.current = false
    setPresent(false)
  }, [])
  const animate = useCallback((open: boolean, ticket: number) => {
    cancelAnimation(progress)
    if (!motion) {
      progress.set(open ? 1 : 0)
      if (!open) finishHide(ticket)
      return
    }
    progress.set(() => withTiming(open ? 1 : 0, {
      duration: open ? INTERFACE_MOTION.enter : INTERFACE_MOTION.exit,
      easing: Easing.bezier(...INTERFACE_MOTION.arrival),
    }, finished => { if (finished && !open) runOnJS(finishHide)(ticket) }))
  }, [motion, progress, finishHide])
  useEffect(() => {
    const ticket = ++generation.current
    if (!visible && !present) { cancelAnimation(progress); progress.set(0); return }
    if (visible) {
      setPresent(true)
      if (shown.current || !motion) animate(true, ticket)
    } else animate(false, ticket)
  }, [visible, present, motion, animate, progress])
  useEffect(() => () => { generation.current++; cancelAnimation(progress) }, [progress])
  const scrim = useAnimatedStyle(() => ({ opacity: progress.value }))
  const surface = useAnimatedStyle(() => {
    const remaining = motion ? 1 - progress.value : 0
    return { opacity: progress.value, transform: [
      { translateX: origin === 'left' ? -24 * remaining : origin === 'right' ? 24 * remaining : 0 },
      { translateY: origin === 'bottom' ? 32 * remaining : origin === 'top' ? -24 * remaining : origin === 'center' ? 8 * remaining : 0 },
      { scale: origin === 'center' ? 1 - remaining * 0.02 : 1 },
    ] }
  })
  return <Modal {...props} ref={ref} visible={visible || present} transparent animationType="none" hardwareAccelerated
    onShow={event => { shown.current = true; if (requested.current) { animate(true, generation.current); onShow?.(event) } }}
    onRequestClose={event => { if (requested.current) onRequestClose?.(event) }}
    onDismiss={() => { shown.current = false; onDismiss?.() }}>
    <View style={{ flex: 1 }}>
      {/* Static paths must not depend on an animation-clock update reaching a newly presented native window. */}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: scrimColor }, motion ? scrim : { opacity: visible ? 1 : 0 }]} />
      <Animated.View pointerEvents={visible ? 'auto' : 'none'} accessibilityElementsHidden={!visible}
        importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'} style={[{ flex: 1 }, motion ? surface : { opacity: visible ? 1 : 0, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }] }]}>{children}</Animated.View>
    </View>
  </Modal>
})

const AndroidMotionModal = forwardRef<Modal, Props>(function AndroidMotionModal({ origin, scrimColor, children, ...props }, ref) {
  const motion = useInterfaceMotion()
  return <Modal {...props} ref={ref} transparent hardwareAccelerated animationType={motion ? 'fade' : 'none'}>
    <View style={{ flex: 1, backgroundColor: scrimColor }}>{children}</View>
  </Modal>
})
export default forwardRef<Modal, Props>(function MotionModal(props, ref) {
  return Platform.OS === 'android' ? <AndroidMotionModal {...props} ref={ref} /> : <AnimatedMotionModal {...props} ref={ref} />
})
