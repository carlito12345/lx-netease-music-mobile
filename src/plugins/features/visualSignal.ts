import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { cancelAnimation, Easing, runOnUI, useSharedValue, withTiming } from 'react-native-reanimated'
import { retryAudioPermission, subscribeAudioSpectrum } from '@/components/echo/useAudioSpectrum'
import { emptyVisualFrame, visualFrame } from '@/screens/PlayDetail/visualEffects'

const LINEAR = Easing.linear

export function useVisualSignal(enabled: boolean, smoothing: number) {
  const previous = useSharedValue(emptyVisualFrame())
  const current = useSharedValue(emptyVisualFrame())
  const blend = useSharedValue(1)
  const [state, setState] = useState<'waiting' | 'live' | 'quiet' | 'error'>('waiting')
  const [error, setError] = useState<string | null>(null)
  const [usbSignal, setUsbSignal] = useState(false)
  const [micSignal, setMicSignal] = useState(false)
  const status = useRef('waiting')
  const lastInput = useRef<'usb' | 'microphone'>()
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
    lastInput.current = undefined
    setUsbSignal(false)
    setMicSignal(false)
    runOnUI(move)(emptyVisualFrame(), 0)
    if (!enabled) return
    lastFrame.current = Date.now()
    const stop = subscribeAudioSpectrum(data => {
      const frame = visualFrame(data)
      if (!frame) return
      lastFrame.current = Date.now()
      if (lastInput.current !== data.input) {
        lastInput.current = data.input
        setUsbSignal(data.input === 'usb')
        setMicSignal(data.input === 'microphone')
      }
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
  }, [enabled, smoothing, move, blend])
  const retry = retryAudioPermission
  return useMemo(() => ({ previous, current, blend, state, error, retry, usbSignal, micSignal }), [previous, current, blend, state, error, retry, usbSignal, micSignal])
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
