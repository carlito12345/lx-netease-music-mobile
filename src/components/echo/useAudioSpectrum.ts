import { useEffect, useRef, useState } from 'react'
import { AppState, NativeModules, NativeEventEmitter, PermissionsAndroid, Platform } from 'react-native'
import { getOneOsSpectrumSource, subscribeOneOsMedia } from '@/plugins/oneOsMedia'

const module = NativeModules.AudioSpectrum
const emitter = module ? new NativeEventEmitter(module) : null
export type SpectrumFrame = { bins: number[], waveform?: number[], silent?: boolean, kick?: number, input?: 'usb' | 'microphone' }
type Consumer = { frame: (data: SpectrumFrame) => void, error: (message: string | null) => void, background: boolean }
const consumers = new Set<Consumer>()
let generation = 0
let permissionPrompted = false
let removeNativeListeners: (() => void) | undefined
let syncCapture: (() => void) | undefined
let retryCapture: (() => void) | undefined
export const retryAudioPermission = () => { permissionPrompted = false; retryCapture?.() }
const canCapture = (consumer: Consumer) => consumer.background || AppState.currentState === 'active'

export function subscribeAudioSpectrum(frame: Consumer['frame'], error: Consumer['error'], background = false) {
  const consumer = { frame, error, background }
  consumers.add(consumer)
  if (consumers.size === 1) {
    let requested: 0 | null = null
    let waitingForPermission = false
    const canPrompt = () => AppState.currentState === 'active' && Array.from(consumers).some(item => !item.background)
    const report = (message: string | null) => { consumers.forEach(item => { if (canCapture(item)) item.error(message) }) }
    const start = async () => {
      const token = ++generation
      waitingForPermission = false
      if (!module) { report('此设备不支持音频可视化'); return }
      report(null)
      try {
        let permission = Platform.OS !== 'android' || await PermissionsAndroid.check('android.permission.RECORD_AUDIO')
        if (token !== generation) return
        if (!permission && !permissionPrompted && canPrompt()) {
          permissionPrompted = true
          permission = await PermissionsAndroid.request('android.permission.RECORD_AUDIO', {
            title: '启用音乐可视化', message: 'Android 需要录音权限来分析 LX 播放中的音频波形与频谱。', buttonPositive: '继续',
          }) === PermissionsAndroid.RESULTS.GRANTED
        }
        if (token !== generation || !consumers.size) return
        if (!permission) {
          waitingForPermission = !permissionPrompted
          report('未获音频分析权限，视效已静止。可重新授权。')
          return
        }
        await module.start(false, token, null, 0, false)
      } catch {
        if (token === generation) report('暂时无法读取 LX 播放信号，请在播放后重试。')
      }
    }
    const stop = () => { generation++; module?.stop() }
    const data = emitter?.addListener('onSpectrum', (value: SpectrumFrame & { captureId: number }) => {
      if (value.captureId === generation) consumers.forEach(item => { if (canCapture(item)) item.frame(value) })
    })
    syncCapture = () => {
      const wanted = Array.from(consumers).some(canCapture) ? getOneOsSpectrumSource() : null
      if (requested === wanted) {
        if (wanted != null && waitingForPermission && canPrompt()) void start()
        return
      }
      if (requested != null) {
        stop()
        consumers.forEach(item => { if (canCapture(item)) item.frame({ bins: Array<number>(64).fill(0), silent: true, kick: 0 }) })
      }
      requested = wanted
      if (wanted != null) void start()
    }
    const app = AppState.addEventListener('change', syncCapture)
    const unsubscribeSource = subscribeOneOsMedia(syncCapture)
    global.state_event.on('playStateChanged', syncCapture)
    retryCapture = () => { if (requested != null) { stop(); void start() } }
    removeNativeListeners = () => {
      data?.remove(); app.remove(); unsubscribeSource()
      if (syncCapture) global.state_event.off('playStateChanged', syncCapture)
      stop()
    }
  }
  syncCapture?.()
  return () => {
    consumers.delete(consumer)
    if (!consumers.size) {
      removeNativeListeners?.()
      removeNativeListeners = undefined; syncCapture = undefined; retryCapture = undefined
    } else syncCapture?.()
  }
}
export const useAudioSpectrum = () => {
  const [bins, setBins] = useState<number[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const binsRef = useRef<number[] | null>(null)
  useEffect(() => subscribeAudioSpectrum(data => { binsRef.current = data.bins; setBins(data.bins) }, setError), [])
  return { bins, available: !!module, error, getBins: () => binsRef.current }
}
export default useAudioSpectrum
