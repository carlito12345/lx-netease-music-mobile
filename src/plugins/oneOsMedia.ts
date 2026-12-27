import { AppState, DeviceEventEmitter, NativeModules, Platform } from 'react-native'
import { useEffect, useState, useSyncExternalStore } from 'react'
import BackgroundTimer from 'react-native-background-timer'
import playerState from '@/store/player/state'
import settingState from '@/store/setting/state'
import { initial as initializePlayer } from '@/plugins/player'
import { wantsPlayback } from '@/core/player/checkpoint'

export type OneOsSource = 1 | 2 | 3 | 6
export type OneOsCommand = 'PLAY' | 'PAUSE' | 'PREVIOUS' | 'NEXT'
export type OneOsStation = { band: number, frequency: number, name?: string | null, selector?: string | null }
export type OneOsItem = {
  id?: string | null, path?: string | null, title?: string | null, artist?: string | null,
  album?: string | null, folder?: boolean, count?: number, duration?: number,
}
export type OneOsSnapshot = {
  source: OneOsSource | 0, connected: boolean, message?: string, controlsAvailable?: boolean,
  lxOwnsTransport?: boolean, lxOwnerRevision?: number,
  vehicleModel?: string, tuner?: boolean, networkRadio?: boolean, networkRadioBrowser?: boolean,
  playing?: boolean, title?: string | null, subtitle?: string | null, id?: string | null,
  usbPath?: string | null,
  artwork?: string | null, position?: number, duration?: number, band?: number, frequency?: number, scanning?: boolean,
}

interface OneOsBridge {
  available?: boolean
  setListening: (enabled: boolean) => void
  snapshot: () => Promise<OneOsSnapshot | null>
  playbackState?: () => Promise<OneOsSnapshot | null>
  modeSources: () => Promise<OneOsSource[]>
  selectSource: (source: OneOsSource) => Promise<void>
  openNetworkRadio: () => Promise<void>
  control: (source: OneOsSource, command: OneOsCommand) => Promise<void>
  seek: (position: number) => Promise<void>
  browse: (source: 1 | 2 | 6, view: 'devices' | 'folder' | 'queue', path: string | null) => Promise<OneOsItem[]>
  playItem: (source: 1 | 6, id: string | null, path: string | null, title: string | null, artist: string | null, duration: number) => Promise<void>
  radioStations: (presets: boolean) => Promise<OneOsStation[]>
  tuneRadio: (band: number, frequency: number) => Promise<void>
  radioBand: (band: number) => Promise<void>
  scanRadio: (start: boolean) => Promise<void>
  saveRadioPreset: (band: number, frequency: number, remove: boolean) => Promise<void>
  playRadioPreset: (presets: boolean, band: number, frequency: number, selector: string | null) => Promise<void>
}

const readOnly = async (): Promise<never> => { throw new Error('请在原车多媒体中切换音源或浏览曲库') }
const native = Platform.OS === 'android' ? NativeModules.OneOsMediaBridge as OneOsBridge | undefined : undefined
// Keep old callers harmless while the UI exposes the snapshot and four delegated transport commands.
export const oneOsBridge = native && { ...native,
  selectSource: readOnly, control: (source: OneOsSource, command: OneOsCommand) => native.control(source, command), seek: readOnly, playItem: readOnly,
  tuneRadio: readOnly, radioBand: readOnly, scanRadio: readOnly, saveRadioPreset: readOnly,
  playRadioPreset: readOnly, openNetworkRadio: readOnly, browse: readOnly,
}
export const oneOsName = { 1: '原车 U 盘', 2: '蓝牙音乐', 3: '原车收音机', 6: '网络电台' }
export const oneOsIcon = { 1: 'usb', 2: 'bluetooth-audio', 3: 'radio', 6: 'radio' }
export const oneOsFrequency = ({ band, frequency }: OneOsSnapshot) => {
  if (!frequency || frequency <= 0) return ''
  if (band === 0) return `AM ${frequency} kHz`
  if (band === 1) return `FM ${(frequency / 1000).toFixed(2).replace(/0$/, '')} MHz`
  return band === 2 ? 'DAB' : ''
}
export type OneOsPlayback = OneOsSnapshot & { source: OneOsSource }
export const oneOsTitle = (value: OneOsPlayback) => value.title || oneOsFrequency(value) || oneOsName[value.source]

type State = { snapshot: OneOsSnapshot | null, active: boolean, busy: boolean, message?: string }
let state: State = { snapshot: null, active: false, busy: false }
let controlling: Promise<void> | undefined
let nativeFactoryActive = false
let nativeTransportOwner = false, nativeOwnerRevision = -1
const updateNativeOwner = (owned: unknown, revision: unknown) => {
  if (typeof owned === 'boolean' && typeof revision === 'number' && Number.isFinite(revision) && revision > nativeOwnerRevision) {
    nativeTransportOwner = owned
    nativeOwnerRevision = revision
  }
}
const idleRefresh = () => {}
let refresh = idleRefresh
let disconnectTimer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()
export const subscribeOneOsMedia = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
const snapshot = () => state
const lxOwnsPlayback = () => nativeTransportOwner || playerState.isPlay || wantsPlayback()
export const isFactoryMediaActive = () => !lxOwnsPlayback() && state.active
export const getOneOsSpectrumSource = (): 0 | null => lxOwnsPlayback() ? 0 : null
export const getOneOsUsbSpectrumTrack = () => null
export const isOneOsHandover = () => false

const publish = (value: OneOsSnapshot | null = state.snapshot, message?: string) => {
  updateNativeOwner(value?.lxOwnsTransport, value?.lxOwnerRevision)
  const active = !lxOwnsPlayback() && !!(value?.connected && value.source &&
    (value.playing || state.active && state.snapshot?.source === value.source))
  state = { snapshot: value, active, busy: !!controlling, message }
  if (active !== nativeFactoryActive) {
    nativeFactoryActive = active
    // An observation flag only; the native setter must never pause or control either player.
    NativeModules.TrackPlayerModule?.setLxFactoryMediaActive?.(active)
  }
  listeners.forEach(listener => { listener() })
}

export const useOneOsMedia = () => useSyncExternalStore(subscribeOneOsMedia, snapshot)
export const useOneOsPlayback = () => {
  const { active, snapshot: value } = useOneOsMedia()
  const playback: OneOsPlayback | undefined = active && value?.source ? { ...value, source: value.source } : undefined
  return { playback, busy: state.busy }
}

export function useOneOsConnection(inspect: boolean, keepBackground: boolean) {
  const [foreground, setForeground] = useState(AppState.currentState !== 'background')
  const enabled = inspect || oneOsBridge?.available === true
  const background = !foreground && (keepBackground || oneOsBridge?.available === true)
  useEffect(() => {
    const listener = AppState.addEventListener('change', value => { setForeground(value === 'active') })
    return () => { listener.remove() }
  }, [])
  useEffect(() => {
    if (!enabled || (!foreground && !background) || !oneOsBridge) return
    const bridge = oneOsBridge
    if (bridge.available) {
      // Create LX's usual service/session even before its first song; this does not request audio focus.
      const settings = settingState.setting
      void initializePlayer({
        volume: settings['player.volume'], playRate: settings['player.playbackRate'],
        cacheSize: settings['player.cacheSize'] ? parseInt(settings['player.cacheSize']) : 0,
        isHandleAudioFocus: settings['player.isHandleAudioFocus'],
        isEnableAudioOffload: settings['player.isEnableAudioOffload'],
      }).catch(error => { console.warn('LX media session initialization failed', error) })
    }
    let mounted = true, revision = 0
    let cancelPoll: (() => void) | undefined
    clearTimeout(disconnectTimer)
    const poll = async (token: number) => {
      try {
        const value = await bridge.snapshot()
        if (mounted && token === revision && value) publish(value)
      } catch (error) {
        if (mounted && token === revision) publish(state.snapshot && { ...state.snapshot, connected: false },
          error instanceof Error ? error.message : '无法读取原车媒体状态')
      }
      if (mounted && token === revision) {
        const delay = state.snapshot?.playing ? 950 : 2800
        if (background) {
          const timer = BackgroundTimer.setTimeout(() => { void poll(token) }, delay)
          cancelPoll = () => { BackgroundTimer.clearTimeout(timer) }
        } else {
          const timer = setTimeout(() => { void poll(token) }, delay)
          cancelPoll = () => { clearTimeout(timer) }
        }
      }
    }
    refresh = () => { bridge.setListening(true); cancelPoll?.(); void poll(++revision) }
    const changed = DeviceEventEmitter.addListener('lx-oneos-source-changed', refresh)
    const ownership = DeviceEventEmitter.addListener('lx-media-owner', ({ owned, revision }: { owned: boolean, revision: number }) => {
      updateNativeOwner(owned, revision)
      publish()
      refresh()
    })
    const playbackChanged = () => { publish() }
    global.state_event.on('playStateChanged', playbackChanged)
    refresh()
    return () => {
      mounted = false
      changed.remove()
      ownership.remove()
      global.state_event.off('playStateChanged', playbackChanged)
      refresh = idleRefresh
      cancelPoll?.()
      disconnectTimer = setTimeout(() => { if (refresh === idleRefresh) bridge.setListening(false) }, 500)
    }
  }, [enabled, foreground, background])
}
export const refreshOneOs = () => { refresh() }
// Compatibility exports reject without invoking an action or an OEM control transaction.
export const runOneOs = (_action: (current: () => boolean) => Promise<void>) => readOnly()
export const selectOneOs = (_source: OneOsSource, _before: () => Promise<void>, _resume = false) => readOnly()
export const controlOneOs = async (command: OneOsCommand) => {
  const value = state.snapshot
  if (!oneOsBridge || !value?.connected || !value.source || !value.controlsAvailable) throw new Error('原车播放控制暂不可用')
  if (controlling) throw new Error('正在等待原车多媒体响应')
  const source = value.source
  const task = Promise.resolve().then(() => oneOsBridge.control(source, command)).finally(() => {
    if (controlling === task) { controlling = undefined; publish(); refresh() }
  })
  controlling = task
  publish()
  return task
}
export const playOneOsItem = (_source: 1 | 6, _item: OneOsItem) => readOnly()
export const switchModeSource = (_playing: boolean, _pause: () => Promise<void>) => readOnly()
export const releaseModeSource = () => readOnly()
export const releaseOneOs = (_check = false) => readOnly()
export const hasActiveOneOs = () => isFactoryMediaActive()
