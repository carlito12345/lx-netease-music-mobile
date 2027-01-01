import { useSyncExternalStore } from 'react'
import { NativeEventEmitter, NativeModules, Platform } from 'react-native'

export type PluginKind = 'font' | 'theme' | 'lyrics' | 'visual' | 'equalizer' | 'source'
export type CatalogPlugin = { id: string, name: string, kind: PluginKind, version: number, bytes: number, minHost: number, sdk: number, preview?: boolean, license?: string, sourceUrl?: string, requiresAuthorization?: boolean, category?: string, sourcePath?: string, directFont?: boolean, localOnly?: boolean, localRecovery?: boolean }
export type InstalledPlugin = { id: string, kind: PluginKind, version: number, rollback: boolean, bundled?: boolean, directory: string, descriptor: Record<string, any> }
export type PluginProgress = { id: string, phase: string, fraction: number }
type Snapshot = { sdk: number, sequence: number, catalog: CatalogPlugin[], installed: InstalledPlugin[], pending: string[], progressById: Record<string, PluginProgress>, catalogConfigured?: boolean, busy?: string, progress?: PluginProgress, error?: string }
type NativeSnapshot = Pick<Snapshot, 'sdk' | 'sequence' | 'installed' | 'catalog' | 'catalogConfigured'>
type PluginNative = { snapshot: string, list: () => Promise<string>, refresh: () => Promise<string>, install: (id: string) => Promise<string>,
  importFile: (uri: string) => Promise<string>, remove: (id: string) => Promise<string>, rollback: (id: string) => Promise<string>, loadFont: (id: string) => Promise<string>, fontPreview: (id: string) => Promise<string> }
const native: PluginNative | undefined = NativeModules.LxPlugins
const listeners = new Set<() => void>()
let state: Snapshot = { sdk: 1, sequence: 0, catalog: [], installed: [], pending: [], progressById: {} }
let decodedText: string | undefined, decodedSnapshot: NativeSnapshot | undefined
function decode(value: string): NativeSnapshot {
  // Native change events and their operation promise carry the same snapshot.
  if (value === decodedText && decodedSnapshot) return decodedSnapshot
  const parsed = JSON.parse(value)
  if (parsed.sdk !== 1 || !Array.isArray(parsed.installed) || !Array.isArray(parsed.catalog)) throw new Error('插件目录格式无效')
  const sequence = parsed.sequence ?? 0
  if (sequence < state.sequence) return { sdk: state.sdk, sequence: state.sequence, installed: state.installed, catalog: state.catalog, catalogConfigured: state.catalogConfigured }
  const next = { sdk: 1, sequence, installed: parsed.installed.filter((item: InstalledPlugin) => item.descriptor?.sdk === 1 && item.kind === item.descriptor.kind), catalog: parsed.catalog, catalogConfigured: typeof parsed.catalogConfigured === 'boolean' ? parsed.catalogConfigured : undefined }
  decodedText = value; decodedSnapshot = next
  return next
}
if (native?.snapshot) { try { state = { ...state, ...decode(native.snapshot) } } catch { /* Base player stays usable. */ } }
function change(value: Partial<Snapshot>) {
  const next = { ...state, ...value }, busy = next.pending[0]
  state = { ...next, busy, progress: busy ? next.progressById[busy] : undefined }
  listeners.forEach(listener => { listener() })
}
export const subscribePlugins = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
export const pluginSnapshot = () => state
export const usePlugins = () => useSyncExternalStore(subscribePlugins, pluginSnapshot, pluginSnapshot)
const installedSnapshot = () => state.installed
export const useInstalledPlugins = () => useSyncExternalStore(subscribePlugins, installedSnapshot, installedSnapshot)
export const installedPlugin = (id: string) => state.installed.find(item => item.id === id)
export function pluginReady(id: string) {
  const item = installedPlugin(id), available = state.catalog.find(entry => entry.id === id)
  if (!item || available && item.version < available.version) return false
  if (id === 'visual.lyric-cleanup') return !!item.descriptor.cleanup
  if (Platform.OS === 'android' && /^visual\.(folia|mineradio)\./.test(id)) return item.descriptor.native?.api === 1 && item.descriptor.native?.renderer === 'original-web-v1'
  return Platform.OS !== 'android' || !/^(lyrics\.|visual\.|background\.)/.test(id) || item.descriptor.native?.api === 1
}
export const pluginData = <T extends Record<string, any>>(id: string): T | undefined => installedPlugin(id)?.descriptor as T | undefined
export function pluginFile(id: string, relative: string): string | undefined {
  const installed = installedPlugin(id)
  if (!installed || !/^[A-Za-z0-9_.\-/]+$/.test(relative) || relative.split('/').some(part => !part || part === '.' || part === '..')) return undefined
  return `${installed.directory}/${relative}`
}
export const pluginImage = (id: string, relative: string) => {
  const file = pluginFile(id, relative)
  return file ? { uri: `file://${file}` } : undefined
}
if (native) {
  const emitter = new NativeEventEmitter(NativeModules.LxPlugins)
  emitter.addListener('lxPluginsChanged', (value: string) => { try { change(decode(value)) } catch { change({ error: '插件状态读取失败，可重新打开插件中心' }) } })
  emitter.addListener('lxPluginProgress', (progress: PluginProgress) => { change({ progressById: { ...state.progressById, [progress.id]: progress } }) })
  emitter.addListener('lxPluginRetry', (id: string) => { void installPlugin(id).catch(() => {}) })
  if (typeof native.list === 'function') void native.list().then(value => { change(decode(value)) }).catch(() => {})
}
const pending = new Map<string, Promise<void>>()
async function operation(id: string, action: (module: PluginNative) => Promise<string>) {
  const existing = pending.get(id)
  if (existing) return existing
  if (!native) throw new Error('当前安装包不支持功能插件，请更新播放器')
  change({ pending: [...state.pending, id], error: undefined, progressById: { ...state.progressById, [id]: { id, phase: 'queued', fraction: 0 } } })
  const task = Promise.resolve().then(() => action(native)).then(value => { change(decode(value)) }).catch((error: unknown) => {
    change({ error: error instanceof Error ? error.message : '插件操作失败，可重试或导入本地插件' }); throw error
  }).finally(() => { pending.delete(id); const progressById = { ...state.progressById }; delete progressById[id]; change({ pending: state.pending.filter(key => key !== id), progressById }) })
  pending.set(id, task); return task
}
export const installPlugin = (id: string) => operation(id, module => module.install(id))
export async function ensurePlugin(id: string) {
  if (!pluginReady(id)) await installPlugin(id)
  if (!pluginReady(id)) throw new Error('插件尚未准备好，请重新下载后使用')
  if (installedPlugin(id)?.descriptor.runtime) await require('./runtime').ensurePluginRuntime(id)
}
export const refreshPlugins = () => operation('catalog', module => module.refresh())
let importing: Promise<void> = Promise.resolve()
export const importPlugin = (uri: string) => {
  const next = importing.catch(() => {}).then(() => operation('import', module => module.importFile(uri)))
  importing = next
  return next
}
export const removePlugin = (id: string) => operation(id, module => module.remove(id))
export const rollbackPlugin = (id: string) => operation(id, module => module.rollback(id))
export const loadPluginFont = (id: string) => native?.loadFont(id) ?? Promise.reject(new Error('字体插件不可用'))
export const fontPreview = (id: string) => native?.fontPreview(id) ?? Promise.reject(new Error('请更新播放器后预览字体'))
export const pluginSize = (bytes: number) => bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.ceil(bytes / 1024))} KB`
export { lyricPlugin, externalPlugin, visualPlugin, backgroundPlugin, lyricFontPlugin, WALL_PLUGIN, EQ_PLUGIN, LYRIC_FUNCTIONS } from './ids'
