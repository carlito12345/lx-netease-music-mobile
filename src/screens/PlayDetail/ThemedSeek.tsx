import { type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedProps } from 'react-native-reanimated'
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg'
import { useAuralis } from '@/theme/auralis'
import { type VisualSignal } from './PlayerVisualEffects'

const AnimatedPath = Animated.createAnimatedComponent(Path)

export default function ThemedSeek({ signal, fraction, children }: { signal: VisualSignal, fraction: number, children: ReactNode }) {
  const c = useAuralis()
  const cold = c.material === 'nightwave'
  const { previous, current, blend, state } = signal
  const waveform = useAnimatedProps(() => {
    if (state !== 'live') return { d: 'M 1 25 H 319' }
    const before = previous.get().waveform
    const after = current.get().waveform
    const mix = blend.get()
    let path = ''
    for (let index = 0; index < 48; index++) {
      const sample = Math.floor(index * 63 / 47)
      const level = Math.abs(before[sample] + (after[sample] - before[sample]) * mix)
      const height = 1 + Math.min(23, level * 32)
      const x = 2 + index * 316 / 47
      path += `M${x} ${25 - height}V${25 + height}`
    }
    return { d: path }
  }, [previous, current, blend, state])
  const played = `${fraction * 100}%`
  return <View style={s.seek}>
    <View pointerEvents="none" importantForAccessibility="no-hide-descendants" style={s.paint}>
      <Svg width="100%" height="100%" viewBox="0 0 320 50" preserveAspectRatio="none">
        <Defs><LinearGradient id="transport-progress" x1="0%" y1="0%" x2="100%" y2="0%">
          <Stop offset="0" stopColor={cold ? c.gold : c.isDark ? '#cba2ff' : '#7550a5'} />
          <Stop offset={played} stopColor={c.gold} />
          <Stop offset={played} stopColor={c.muted} stopOpacity={cold ? 0.55 : 0.30} />
          <Stop offset="100%" stopColor={c.muted} stopOpacity={cold ? 0.55 : 0.30} />
        </LinearGradient></Defs>
        {cold ? <AnimatedPath animatedProps={waveform} stroke="url(#transport-progress)" strokeWidth={1.7} strokeLinecap="round" />
          : <Rect x={0} y={23} width={320} height={4} rx={2} fill="url(#transport-progress)" />}
      </Svg>
    </View>
    {children}
  </View>
}

const s = StyleSheet.create({
  seek: { height: 50, width: '100%', justifyContent: 'center' },
  paint: { position: 'absolute', top: 0, bottom: 0, left: 16, right: 16 },
})
