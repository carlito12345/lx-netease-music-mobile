import React, { useEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';
import { createStyle } from '@/utils/tools';
import { useIsPlay } from '@/store/player/hook';
import useInterfaceMotion from './useInterfaceMotion'

// A status indicator, not an audio spectrum: one native clock drives all four bars.
export default ({ color = '#1cd0a6' }: { color?: string }) => {
  const isPlay = useIsPlay()
  const motion = useInterfaceMotion()
  const phase = useRef(new Animated.Value(0)).current
  useEffect(() => {
    phase.stopAnimation(); phase.setValue(0)
    if (!isPlay || !motion) return
    const loop = Animated.loop(Animated.timing(phase, {
      toValue: 1, duration: 1200, easing: Easing.linear,
      useNativeDriver: true, isInteraction: false,
    }))
    loop.start()
    return () => { loop.stop() }
  }, [isPlay, motion, phase])
  const levels = [[0.3, 0.85, 1, 0.55, 0.3], [0.8, 0.35, 0.6, 1, 0.8], [0.5, 1, 0.35, 0.8, 0.5], [0.2, 0.65, 1, 0.45, 0.2]]
  return <View style={styles.container}>
    {levels.map((outputRange, index) => <Animated.View key={index} style={[styles.bar, { backgroundColor: color,
      transform: [{ scaleY: phase.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange }) }],
    }]} />)}
  </View>
}

const styles = createStyle({
    container: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        width: 14,
        height: 14,
    },
    bar: {
        width: 2.5,
        height: '100%',
        borderRadius: 1,
    },
});
