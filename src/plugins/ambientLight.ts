import { AppState, NativeModules } from 'react-native'
import BackgroundTimer from 'react-native-background-timer'
import { subscribeAudioSpectrum } from '@/components/echo/useAudioSpectrum'
import { ambientColors, ambientCustomKey, ambientFrame, getAmbientStops } from '@/screens/Home/Auralis/ambientPalette'
import playerState from '@/store/player/state'
import settingState from '@/store/setting/state'
import { getOneOsSpectrumSource, isFactoryMediaActive, subscribeOneOsMedia } from './oneOsMedia'

export type AmbientHardware = {
  power?: boolean, dynamic: boolean, rgb?: number, theme?: number, colorControl: boolean, themeControl: boolean,
}
type AmbientControl = {
  connect: () => Promise<AmbientHardware | null>
  command: (operation: number, value: number) => Promise<void>
  frame: (rgb: number, preferFactoryRhythm: boolean) => Promise<'running' | 'factory' | 'released' | false>
  release: () => void
}

const nativeControl = NativeModules.AmbientLightControl as AmbientControl | undefined
const request = async <T>(work: Promise<T>): Promise<T> => {
  let timer: ReturnType<typeof BackgroundTimer.setTimeout> | undefined
  try {
    return await Promise.race([work, new Promise<never>((_resolve, reject) => {
      timer = BackgroundTimer.setTimeout(() => { reject(new Error('原车灯光响应超时，正在重试')) }, 6000)
    })])
  } finally {
    if (timer != null) BackgroundTimer.clearTimeout(timer)
  }
}
export const ambientControl: AmbientControl | undefined = nativeControl && {
  connect: () => request(nativeControl.connect()),
  command: (operation, value) => request(nativeControl.command(operation, value)),
  frame: (rgb, preferFactoryRhythm) => request(nativeControl.frame(rgb, preferFactoryRhythm)),
  release: () => { nativeControl.release() },
}
export const ambientRgb = (color: string) => Number.parseInt(color.slice(1), 16)

export function runAmbientGradient(colors: string[], stops: readonly number[], rhythm: boolean, background: boolean,
  onColor: (color: string) => void, onAudioError: (error: boolean) => void, progress = { phase: 0 }, shouldCapture = () => true) {
  let level = 0
  let last = performance.now()
  let lastSignal = last
  let captureError = false
  let stopAudio: (() => void) | undefined
  const capture = () => subscribeAudioSpectrum(({ kick, silent }) => {
    if (silent) level = 0
    else {
      lastSignal = performance.now()
      if (typeof kick === 'number' && Number.isFinite(kick)) level = Math.max(level * 0.9, Math.min(1, kick))
    }
  }, error => { captureError = !!error }, background)
  const tick = () => {
    const now = performance.now()
    if (rhythm && shouldCapture()) {
      if (!stopAudio) { lastSignal = now; stopAudio = capture() }
      onAudioError(captureError || now - lastSignal > 2500)
    } else if (stopAudio) {
      stopAudio()
      stopAudio = undefined
      level = 0
      captureError = false
    }
    progress.phase = (progress.phase + Math.min(0.45, (now - last) / 1000) * (0.072 + level * 0.55)) % 2
    last = now
    level *= 0.55
    onColor(colors[ambientFrame(stops, progress.phase, colors.length)])
  }
  let stopTimer: () => void
  if (background) {
    const timer = BackgroundTimer.setInterval(tick, 340)
    stopTimer = () => { BackgroundTimer.clearInterval(timer) }
  } else {
    const timer = setInterval(tick, 340)
    stopTimer = () => { clearInterval(timer) }
  }
  tick()
  return () => {
    stopTimer()
    stopAudio?.()
  }
}

type GradientState = {
  status: 'idle' | 'factory' | 'connecting' | 'running' | 'error'
  color?: string
  error?: string
  audioError?: boolean
}

const idle: GradientState = { status: 'idle' }
let gradient = idle
const listeners = new Set<() => void>()
export const getAmbientGradient = () => gradient
export const subscribeAmbientGradient = (listener: () => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
const publish = (next: GradientState) => {
  gradient = next
  listeners.forEach(listener => { listener() })
}

let initialized = false
export function initAmbientLight() {
  const hardware = ambientControl
  if (!hardware || initialized) return
  initialized = true
  let foreground = AppState.currentState === 'active'
  let activeKey: string | undefined
  let stopFrames: (() => void) | undefined
  let generation = 0
  let retry: ReturnType<typeof BackgroundTimer.setTimeout> | undefined
  let scene = ''
  const progress = { phase: 0 }
  const cancelRetry = () => {
    if (retry != null) BackgroundTimer.clearTimeout(retry)
    retry = undefined
  }
  const sync = () => {
    const settings = settingState.setting
    const source = getOneOsSpectrumSource()
    const factory = isFactoryMediaActive()
    const playing = source === 0 && playerState.isPlay
    if (!settings['ambientLight.gradientEnabled'] || factory || !playing) {
      cancelRetry()
      if (activeKey != null) {
        ++generation
        activeKey = undefined
        scene = ''
        stopFrames?.()
        stopFrames = undefined
        hardware.release()
      }
      const next = factory && settings['ambientLight.gradientEnabled'] ? 'factory' : 'idle'
      if (gradient.status !== next) publish(next === 'idle' ? idle : { status: next })
      return
    }
    const palette = settings['ambientLight.palette'] === 'kx' ? 'kx' : 'ex'
    const stops = getAmbientStops(palette, settings['ambientLight.preset'], settings[ambientCustomKey(palette)])
    const rhythm = settings['ambientLight.rhythm'] && playing
    const preferFactoryRhythm = false
    const nextScene = `${palette}:${stops.join(',')}`
    const key = `${nextScene}:${rhythm}:${foreground}:${factory}:${preferFactoryRhythm}`
    if (key === activeKey) return
    cancelRetry()
    if (nextScene !== scene) {
      scene = nextScene
      progress.phase = 0
    }
    activeKey = key
    const token = ++generation
    stopFrames?.()
    stopFrames = undefined
    publish({ status: 'connecting' })
    const fail = (message: string, canRetry = true) => {
      if (token !== generation) return
      ++generation
      activeKey = key
      stopFrames?.()
      stopFrames = undefined
      hardware.release()
      publish({ status: 'error', error: message })
      if (canRetry) retry = BackgroundTimer.setTimeout(() => { retry = undefined; activeKey = undefined; sync() }, 2000)
    }
    void hardware.connect().then(state => {
      if (token !== generation) return
      if (!state?.colorControl || !state.dynamic) {
        fail('原车未提供可恢复的渐变灯光状态', false)
        return
      }
      let inFlight = false
      stopFrames = runAmbientGradient(ambientColors[palette], stops, rhythm, !foreground, color => {
        if (inFlight || token !== generation) return
        inFlight = true
        void hardware.frame(ambientRgb(color), preferFactoryRhythm).then(status => {
          inFlight = false
          if (token !== generation) return
          if (!status) fail('原车未确认渐变，正在重试')
          else if (status === 'released') fail('原车灯效已更改，渐变联动已让出', false)
          else if (status === 'factory') {
            if (gradient.status !== 'factory') publish({ status })
          } else if (gradient.color !== color || gradient.status !== 'running') publish({ ...gradient, color, status })
        }).catch((error: unknown) => {
          inFlight = false
          fail(error instanceof Error ? error.message : '原车灯光暂不可用，正在重试')
        })
      }, error => {
        if (token === generation && gradient.status !== 'factory' && gradient.audioError !== error) publish({ ...gradient, audioError: error })
      }, progress, () => gradient.status === 'running')
    }).catch((error: unknown) => { fail(error instanceof Error ? error.message : '原车灯光暂不可用') })
  }
  global.state_event.on('configUpdated', keys => {
    if (keys.some(key => key.startsWith('ambientLight.'))) sync()
  })
  global.state_event.on('playStateChanged', sync)
  subscribeOneOsMedia(sync)
  AppState.addEventListener('change', state => {
    foreground = state === 'active'
    sync()
  })
  sync()
}
