import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { PixelRatio, Platform, StyleSheet, View } from 'react-native'
import Animated, { cancelAnimation, Easing, runOnUI, useAnimatedProps, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated'
import { Blend, Canvas, Circle, Group, LinearGradient, Path, RadialGradient, Skia, vec } from '@shopify/react-native-skia'
import Svg, { Circle as SvgCircle } from 'react-native-svg'
import { retryAudioPermission, subscribeAudioSpectrum } from '@/components/echo/useAudioSpectrum'
import { drawVisualPath, emptyVisualFrame, visualFrame, type VisualMode } from './visualEffects'

const AnimatedCircle = Animated.createAnimatedComponent(SvgCircle)
const LINEAR = Easing.linear
const MAX_VISUAL_PIXELS = 720_000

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
  const retry = useCallback(() => { retryAudioPermission(); setAttempt(value => value + 1) }, [])
  return useMemo(() => ({ previous, current, blend, state, error, retry }), [previous, current, blend, state, error, retry])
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
  return useMemo(() => ({ x, y, progress, tap }), [x, y, progress, tap])
}
export type VisualTouch = ReturnType<typeof useVisualTouch>

export default memo(function PlayerVisualEffects({ signal, mode, colors, gain, glow, opacity, touch, width, height, preview = false }: {
  signal: VisualSignal, mode: VisualMode, colors: [string, string], gain: number, glow: boolean, opacity: number,
  touch?: VisualTouch, width: number, height: number, preview?: boolean,
}) {
  const { previous, current, blend } = signal
  const touchX = touch?.x, touchY = touch?.y, touchProgress = touch?.progress
  const sceneWidth = !preview && width > height ? width * 0.50 : width
  const sceneHeight = preview ? height : Math.min(380, height * 0.42)
  const top = preview ? 0 : height * 0.16
  const spectrum = mode === 'spectrum'
  const haloRadius = sceneHeight * (spectrum ? 0.8 : 1.3)
  const haloY = top + sceneHeight * 0.6
  const canvasTop = glow ? Math.max(0, Math.min(top, haloY - haloRadius)) : top
  const canvasBottom = Math.min(height, glow ? Math.max(top + sceneHeight, haloY + haloRadius) : top + sceneHeight)
  const canvasWidth = Math.min(width, sceneWidth * (glow ? 1.15 : 1))
  const canvasHeight = canvasBottom - canvasTop
  // Bound the texture size on large Android displays while keeping the visual layout in dp.
  const pixels = canvasWidth * canvasHeight * PixelRatio.get() ** 2
  const resolution = Platform.OS === 'android' && pixels > MAX_VISUAL_PIXELS ? Math.sqrt(MAX_VISUAL_PIXELS / pixels) : 1
  const [startColor, endColor] = colors
  const glowColors = useMemo(() => {
    const inner = Skia.Color(startColor), middle = Skia.Color(endColor), outer = Skia.Color(endColor)
    inner[3] *= 0.8; middle[3] *= 0.22; outer[3] = 0
    return [inner, middle, outer]
  }, [startColor, endColor])
  const path = useDerivedValue(() => {
    const geometry = Skia.Path.Make()
    drawVisualPath(geometry, mode, previous.get(), current.get(), blend.get(), sceneWidth, sceneHeight, gain)
    return geometry
  }, [mode, gain, sceneWidth, sceneHeight])
  const halo = useDerivedValue(() => {
    const values = current.get().bins
    return 0.10 + values.reduce((sum, value) => sum + value, 0) / 32 * 0.26
  })
  const ripple = useAnimatedProps(() => ({ cx: touchX?.get() ?? 0, cy: touchY?.get() ?? 0, r: 16 + (touchProgress?.get() ?? 1) * 145, opacity: (1 - (touchProgress?.get() ?? 1)) * 0.55 }))
  if (mode === 'off' || canvasWidth <= 0 || canvasBottom <= canvasTop) return null
  const wave = mode === 'wave'
  const ink = <LinearGradient start={vec(12, 0)} end={vec(Math.max(13, sceneWidth - 12), 0)} colors={colors} />
  return <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
    <Canvas style={{ position: 'absolute', left: 0, top: canvasTop, width: canvasWidth * resolution, height: canvasHeight * resolution,
      transformOrigin: 'left top', transform: [{ scale: 1 / resolution }] }}>
      <Group opacity={preview ? 1 : opacity} transform={[{ scale: resolution }]}>
        {glow && <Group opacity={halo} transform={[{ translateX: sceneWidth * 0.5 }, { translateY: haloY - canvasTop },
          { scaleX: sceneWidth * 0.65 }, { scaleY: haloRadius }]}>
          <Circle r={1} cx={0} cy={0}><RadialGradient c={vec(0, 0)} r={1} colors={glowColors} positions={[0, 0.55, 1]} /></Circle>
        </Group>}
        <Group transform={[{ translateY: top - canvasTop }]}>
          <Path path={path} style={wave ? 'stroke' : 'fill'} strokeWidth={wave ? preview ? 2.5 : 3 : 0} strokeJoin="round" strokeCap="round">
            {spectrum ? <Blend mode="dstIn">
              {ink}
              <LinearGradient start={vec(0, 8)} end={vec(0, sceneHeight - 8)} colors={['#ffffff', '#ffffff', '#ffffff28']} positions={[0, 0.60, 1]} />
            </Blend> : ink}
          </Path>
        </Group>
      </Group>
    </Canvas>
    {touch && <Svg width={width} height={height}><AnimatedCircle animatedProps={ripple} fill="none" stroke={startColor} strokeWidth={2} /></Svg>}
  </View>
})
