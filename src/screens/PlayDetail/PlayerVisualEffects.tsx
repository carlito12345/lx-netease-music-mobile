import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { cancelAnimation, Easing, runOnUI, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated'
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg'
import { retryAudioPermission, subscribeAudioSpectrum } from '@/components/echo/useAudioSpectrum'
import { emptyVisualFrame, visualFrame, visualPath, type VisualMode } from './visualEffects'

const AnimatedPath = Animated.createAnimatedComponent(Path)
const AnimatedCircle = Animated.createAnimatedComponent(Circle)
const AnimatedGroup = Animated.createAnimatedComponent(G)
const LINEAR = Easing.linear

export function useVisualSignal(enabled: boolean, smoothing: number) {
  const previous = useSharedValue(emptyVisualFrame())
  const current = useSharedValue(emptyVisualFrame())
  const blend = useSharedValue(1)
  const [state, setState] = useState<'waiting' | 'live' | 'quiet' | 'error'>('waiting')
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const status = useRef('waiting')
  const lastFrame = useRef(0)
  const move = useCallback((next: ReturnType<typeof emptyVisualFrame>, duration: number) => {
    'worklet'
    const t = blend.get(), before = previous.get(), now = current.get()
    previous.set({ bins: now.bins.map((value, i) => before.bins[i] + (value - before.bins[i]) * t), waveform: now.waveform.map((value, i) => before.waveform[i] + (value - before.waveform[i]) * t) })
    current.set(next)
    blend.set(0)
    blend.set(() => withTiming(1, { duration, easing: LINEAR }))
  }, [blend, previous, current])
  useEffect(() => {
    status.current = 'waiting'; setState('waiting'); setError(null)
    runOnUI(move)(emptyVisualFrame(), 0)
    if (!enabled) return
    lastFrame.current = Date.now()
    const stop = subscribeAudioSpectrum(data => {
      const frame = visualFrame(data)
      if (!frame) return
      lastFrame.current = Date.now()
      runOnUI(move)(frame, smoothing)
      const next = data.silent || Math.max(...frame.bins, ...frame.waveform.map(Math.abs)) < 0.003 ? 'quiet' : 'live'
      if (status.current !== next) { status.current = next; setState(next); setError(null) }
    }, message => {
      setError(message)
      if (message) { status.current = 'error'; setState('error'); runOnUI(move)(emptyVisualFrame(), 0) }
    })
    const timer = setInterval(() => {
      if (Date.now() - lastFrame.current > 1500 && status.current !== 'error' && status.current !== 'waiting') {
        status.current = 'waiting'; setState('waiting'); runOnUI(move)(emptyVisualFrame(), smoothing)
      }
    }, 500)
    return () => { stop(); clearInterval(timer); cancelAnimation(blend) }
  }, [enabled, smoothing, attempt, move, blend])
  return { previous, current, blend, state, error, retry: () => { retryAudioPermission(); setAttempt(value => value + 1) } }
}
export type VisualSignal = ReturnType<typeof useVisualSignal>

export function useVisualTouch(reduced: boolean) {
  const x = useSharedValue(0), y = useSharedValue(0), progress = useSharedValue(1)
  const tap = useCallback((nextX: number, nextY: number) => {
    if (reduced) return
    x.set(nextX); y.set(nextY); progress.set(0)
    progress.set(() => withTiming(1, { duration: 650, easing: Easing.bezier(0.23, 1, 0.32, 1) }))
  }, [x, y, progress, reduced])
  useEffect(() => { if (reduced) { cancelAnimation(progress); progress.set(1) } }, [reduced, progress])
  useEffect(() => () => { cancelAnimation(progress) }, [progress])
  return { x, y, progress, tap }
}
export type VisualTouch = ReturnType<typeof useVisualTouch>

export default function PlayerVisualEffects({ signal, mode, colors, gain, glow, opacity, touch, width, height, preview = false }: {
  signal: VisualSignal, mode: VisualMode, colors: [string, string], gain: number, glow: boolean, opacity: number,
  touch?: VisualTouch, width: number, height: number, preview?: boolean,
}) {
  const id = useId().replace(/:/g, '')
  const { previous, current, blend } = signal
  const touchX = touch?.x, touchY = touch?.y, touchProgress = touch?.progress
  const sceneWidth = !preview && width > height ? width * 0.50 : width
  const sceneHeight = preview ? height : Math.min(380, height * 0.42)
  const top = preview ? 0 : height * 0.16
  const path = useAnimatedProps(() => {
    const t = blend.get(), before = previous.get(), now = current.get()
    const frame = { bins: now.bins.map((v, i) => before.bins[i] + (v - before.bins[i]) * t), waveform: now.waveform.map((v, i) => before.waveform[i] + (v - before.waveform[i]) * t) }
    return { d: visualPath(mode, frame, sceneWidth, sceneHeight, gain) }
  }, [mode, gain, sceneWidth, sceneHeight])
  const halo = useAnimatedProps(() => {
    const values = current.get().bins
    return { opacity: 0.10 + values.reduce((sum, value) => sum + value, 0) / 32 * 0.26 }
  })
  const ripple = useAnimatedProps(() => ({ cx: touchX?.get() ?? 0, cy: touchY?.get() ?? 0, r: 16 + (touchProgress?.get() ?? 1) * 145, opacity: (1 - (touchProgress?.get() ?? 1)) * 0.55 }))
  if (mode === 'off') return null
  return <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
      <Defs>
        <LinearGradient id={`ink-${id}`} x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor={colors[0]} /><Stop offset="1" stopColor={colors[1]} /></LinearGradient>
        <RadialGradient id={`glow-${id}`}><Stop offset="0" stopColor={colors[0]} stopOpacity={0.8} /><Stop offset="0.55" stopColor={colors[1]} stopOpacity={0.22} /><Stop offset="1" stopColor={colors[1]} stopOpacity={0} /></RadialGradient>
      </Defs>
      <G opacity={preview ? 1 : opacity}>
        {glow && <AnimatedGroup animatedProps={halo}><Ellipse cx={sceneWidth * 0.5} cy={top + sceneHeight * 0.6} rx={sceneWidth * 0.65} ry={sceneHeight * 1.3} fill={`url(#glow-${id})`} /></AnimatedGroup>}
        <G y={top}><AnimatedPath animatedProps={path} fill={mode === 'wave' ? 'none' : `url(#ink-${id})`} stroke={mode === 'wave' ? `url(#ink-${id})` : 'none'} strokeWidth={mode === 'wave' ? preview ? 2.5 : 3 : 0} strokeLinejoin="round" strokeLinecap="round" /></G>
      </G>
      {touch && <AnimatedCircle animatedProps={ripple} fill="none" stroke={colors[0]} strokeWidth={2} />}
    </Svg>
  </View>
}
