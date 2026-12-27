import { useEffect, useSyncExternalStore, type ComponentType } from 'react'
import { NativeModules, Platform } from 'react-native'
import { installedPlugin, pluginSnapshot, subscribePlugins, useInstalledPlugins } from './index'
import { hostModule } from './sdk'

type RuntimeSpec = { entry: 'runtime.js', api: number, token: string }
type Views = Record<string, ComponentType<any>>
type Loaded = { key: string, views: Views }
type Waiting = { key: string, version: number, token: string, resolve: () => void, reject: (error: Error) => void, timer: ReturnType<typeof setTimeout>, promise: Promise<void> }
type SDK = { api: number, require: typeof hostModule, register: (id: string, version: number, token: string, views: Views) => void, reject: (id: string, version: number, token: string, reason: string) => void }
const loaded = new Map<string, Loaded>(), waiting = new Map<string, Waiting>(), faults = new Map<string, string>()
const nativeVisual = (id: string) => Platform.OS === 'android' && /^(lyrics\.|visual\.|background\.)/.test(id)
const listeners = new Set<() => void>()
let revision = 0
const notify = () => { revision++; listeners.forEach(fn => { fn() }) }
const snapshot = () => revision
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }
export function runtimeSpec(id: string): RuntimeSpec | undefined {
  const runtime = installedPlugin(id)?.descriptor.runtime
  return runtime?.entry === 'runtime.js' && runtime.api === 1 && /^[a-f0-9]{64}$/.test(runtime.token) ? runtime as RuntimeSpec : undefined
}
function keyFor(id: string) { const item = installedPlugin(id), spec = runtimeSpec(id); return item && spec ? `${item.version}:${spec.token}` : undefined }
function reject(id: string, version: number, token: string, reason: string) {
  const item = waiting.get(id)
  if (!item || item.version !== version || item.token !== token) return
  clearTimeout(item.timer); waiting.delete(id)
  const message = reason.includes('SDK') ? '请更新播放器后再打开此插件' : '插件暂时无法打开，可重试或回退上一版'
  faults.set(id, message); item.reject(new Error(message)); notify()
}
function initSDK() {
  const target = global as typeof global & { __LX_PLUGIN_SDK_V1?: SDK }
  if (target.__LX_PLUGIN_SDK_V1) return
  target.__LX_PLUGIN_SDK_V1 = {
    api: 1, require: hostModule, reject,
    register(id, version, token, views) {
      const item = waiting.get(id)
      if (!item || item.version !== version || item.token !== token || item.key !== keyFor(id)) return
      if (!views || !Object.keys(views).length) { reject(id, version, token, 'empty exports'); return }
      clearTimeout(item.timer); waiting.delete(id); faults.delete(id)
      loaded.set(id, { key: item.key, views }); item.resolve(); notify()
    },
  }
}
export async function ensurePluginRuntime(id: string): Promise<void> {
  if (nativeVisual(id)) return
  const item = installedPlugin(id), spec = runtimeSpec(id), key = keyFor(id)
  if (!item) throw new Error('请先下载此插件')
  if (!spec || !key) throw new Error('请先更新此插件，再打开功能')
  if (loaded.get(id)?.key === key && !faults.has(id)) return
  const previous = waiting.get(id)
  if (previous?.key === key) return previous.promise
  if (previous) reject(id, previous.version, previous.token, 'replaced runtime')
  if (typeof NativeModules.LxPlugins?.loadRuntime !== 'function') throw new Error('请先更新播放器骨架')
  initSDK(); faults.delete(id)
  let resolve!: () => void, fail!: (error: Error) => void
  const promise = new Promise<void>((done, error) => { resolve = done; fail = error })
  const timer = setTimeout(() => { reject(id, item.version, spec.token, 'runtime timeout') }, 15000)
  waiting.set(id, { key, version: item.version, token: spec.token, resolve, reject: fail, promise, timer }); notify()
  void NativeModules.LxPlugins.loadRuntime(id).catch(() => { reject(id, item.version, spec.token, 'native runtime load failed') })
  return promise
}
export function runtimeFailed(id: string) {
  loaded.delete(id); faults.set(id, '插件已暂停，基础界面仍可使用；可重试或回退上一版'); notify()
}
export const runtimeError = (id: string) => faults.get(id)
export function usePluginView(id: string, name: string) {
  useInstalledPlugins()
  useSyncExternalStore(subscribe, snapshot, snapshot)
  const item = installedPlugin(id), key = keyFor(id)
  useEffect(() => {
    if (!nativeVisual(id) && item && runtimeSpec(id) && !faults.has(id)) void ensurePluginRuntime(id).catch(() => {})
  }, [id, item?.directory, key])
  return loaded.get(id)?.key === key && !faults.has(id) ? loaded.get(id)?.views[name] : undefined
}
let installed = pluginSnapshot().installed
subscribePlugins(() => {
  if (installed === pluginSnapshot().installed) return
  installed = pluginSnapshot().installed
  let changed = false
  for (const [id, value] of loaded) if (keyFor(id) !== value.key) { loaded.delete(id); faults.delete(id); changed = true }
  for (const [id, value] of waiting) if (keyFor(id) !== value.key) reject(id, value.version, value.token, 'replaced runtime')
  if (changed) notify()
})
