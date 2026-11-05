import { useEffect, useRef, useState } from 'react'
import { AppState, NativeModules, NativeEventEmitter, PermissionsAndroid, Platform } from 'react-native'

const module = NativeModules.AudioSpectrum
const emitter = module ? new NativeEventEmitter(module) : null
export type SpectrumFrame = { bins: number[], waveform?: number[], silent?: boolean }
type Consumer = { frame: (data: SpectrumFrame) => void, error: (message: string | null) => void }
const consumers = new Set<Consumer>()
let generation = 0
let permissionPrompted = false
let removeNativeListeners: (() => void) | undefined
export const retryAudioPermission = () => { permissionPrompted = false }

// One native capture session, even when a preview and player share the signal.
export function subscribeAudioSpectrum(frame: Consumer['frame'], error: Consumer['error']) {
  const consumer = { frame, error }
  consumers.add(consumer)
  if (consumers.size === 1) {
    const start = async () => {
      const token = ++generation
      if (AppState.currentState !== 'active') return
      if (!module) { consumers.forEach(item => { item.error('此设备不支持音频可视化') }); return }
      consumers.forEach(item => { item.error(null) })
      try {
        let permission = Platform.OS !== 'android' || await PermissionsAndroid.check('android.permission.RECORD_AUDIO')
        if (!permission && !permissionPrompted) {
          permissionPrompted = true
          permission = await PermissionsAndroid.request('android.permission.RECORD_AUDIO', {
            title: '启用音乐可视化', message: 'Android 需要录音权限来读取本播放器的音频波形与频谱。不会采集麦克风或保存录音。', buttonPositive: '允许', buttonNegative: '取消',
          }) === PermissionsAndroid.RESULTS.GRANTED
        }
        if (token !== generation || !consumers.size) return
        if (!permission) { consumers.forEach(item => { item.error('未获音频分析权限，视效已静止。可重新授权。') }); return }
        await module.start()
      } catch {
        if (token === generation) consumers.forEach(item => { item.error('暂时无法读取播放信号，请在播放后重试。') })
      }
    }
    const stop = () => { generation++; module?.stop() }
    const data = emitter?.addListener('onSpectrum', (value: SpectrumFrame) => { consumers.forEach(item => { item.frame(value) }) })
    const failure = emitter?.addListener('onSpectrumError', () => { consumers.forEach(item => { item.error('音频分析暂不可用，请重试。') }) })
    const app = AppState.addEventListener('change', state => { if (state === 'active') void start(); else stop() })
    removeNativeListeners = () => { data?.remove(); failure?.remove(); app.remove(); stop() }
    void start()
  }
  return () => {
    consumers.delete(consumer)
    if (!consumers.size) { removeNativeListeners?.(); removeNativeListeners = undefined }
  }
}

// Kept for existing consumers; the new player forwards frames to UI shared values.
export const useAudioSpectrum = () => {
  const [bins, setBins] = useState<number[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const binsRef = useRef<number[] | null>(null)
  useEffect(() => subscribeAudioSpectrum(data => { binsRef.current = data.bins; setBins(data.bins) }, setError), [])
  return { bins, available: !!module, error, getBins: () => binsRef.current }
}
export default useAudioSpectrum
