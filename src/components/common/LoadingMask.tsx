import { useState, useEffect, useCallback, useMemo, useRef, forwardRef, useImperativeHandle } from 'react'
import { Animated } from 'react-native'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import { createStyle } from '@/utils/tools'
import Loading from './Loading'
import useInterfaceMotion from './useInterfaceMotion'
import { INTERFACE_MOTION } from '@/utils/motion'

// interface LoadingMaskProps {

// }

export interface LoadingMaskType {
  setVisible: (visible: boolean) => void
}

export default forwardRef<LoadingMaskType, {}>((props, ref) => {
  const theme = useTheme()
  const t = useI18n()
  const motion = useInterfaceMotion()
  const requested = useRef(false)
  const generation = useRef(0)
  const animFade = useRef(new Animated.Value(0)).current
  const [maskVisible, setMaskVisible] = useState(false)

  const transition = useCallback((visible: boolean) => {
    if (requested.current === visible) return
    const ticket = ++generation.current
    requested.current = visible
    animFade.stopAnimation()
    if (visible) setMaskVisible(true)
    Animated.timing(animFade, {
      toValue: visible ? 1 : 0,
      duration: motion ? visible ? INTERFACE_MOTION.scene : INTERFACE_MOTION.exit : 0,
      useNativeDriver: true, isInteraction: false,
    }).start(({ finished }) => {
      if (finished && ticket === generation.current && !visible && !requested.current) setMaskVisible(false)
    })
  }, [animFade, motion])
  useImperativeHandle(ref, () => ({ setVisible: transition }), [transition])
  useEffect(() => {
    if (!motion) {
      generation.current++
      animFade.stopAnimation(); animFade.setValue(requested.current ? 1 : 0)
      setMaskVisible(requested.current)
    }
    return () => { generation.current++; animFade.stopAnimation() }
  }, [animFade, motion])

  const maskComponent = useMemo(
    () => (
      <Animated.View
        style={{
          ...styles.container,
          backgroundColor: theme['c-main-background'],
          opacity: animFade,
        }}
      >
        <Loading size={25} label={t('list_loading')} />
      </Animated.View>
    ),
    [animFade, t, theme]
  )

  return maskVisible ? maskComponent : null
})

const styles = createStyle({
  container: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: '100%',
    height: '100%',
    zIndex: 10,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
  },
})
