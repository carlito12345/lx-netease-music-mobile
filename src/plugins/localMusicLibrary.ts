import { AppState, DeviceEventEmitter, NativeModules } from 'react-native'
import RNFetchBlob from 'rn-fetch-blob'
import settingState from '@/store/setting/state'
import downloadState from '@/store/download/state'
import { updateSetting } from '@/core/common'
import { getLocalMusicScanKey, localMusicCache, normalizeLocalPath, parseLocalPaths, scanLocalMusic, type LocalMusicEntry } from '@/core/localMusic'
import { getData, saveData } from './storage'
import { findUsbMusicDirectories } from './usbMusic'
import { queueLocalMetadata } from './localMusicEnrichment'

const STORAGE_KEY = '@local_music_library_v1'
const VERIFY_INTERVAL = 15 * 60 * 1000
const listeners = new Set<() => void>()
const within = (path: string, root: string) => path === root || path.startsWith(root.endsWith('/') ? root : root + '/')
let loaded: Promise<void> | undefined
let ensuring: Promise<void> | undefined
let started = false, validated = false
let resetWatches = false
let pendingFull = false, pendingForce = false
let running: Promise<void> | undefined
let timer: ReturnType<typeof setTimeout> | undefined
const changed = new Set<string>()

export function getLocalLibraryPaths() {
  const music = normalizeLocalPath(RNFetchBlob.fs.dirs.MusicDir)
  const downloads = normalizeLocalPath(settingState.setting['download.path'] || music + '/LX-N Music')
  return [...new Set([music, ...(!within(downloads, music) ? [downloads] : []), ...parseLocalPaths(settingState.setting['localMusic.paths'])])]
}

const notify = () => { for (const listener of listeners) listener() }
export function subscribeLocalLibrary(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function loadLocalLibrary() {
  loaded ??= (async () => {
    try {
      const data = await getData<{ version: number, key: string, entries: LocalMusicEntry[], errors: string[], checkedAt: number }>(STORAGE_KEY)
      if (data?.version === 1 && typeof data.key === 'string' && Array.isArray(data.entries)
        && data.entries.every(entry => entry?.musicInfo?.source === 'local' && typeof entry.musicInfo.meta?.filePath === 'string'
          && typeof entry.musicInfo.id === 'string' && typeof entry.musicInfo.name === 'string' && typeof entry.musicInfo.singer === 'string'
          && typeof entry.musicInfo.meta.ext === 'string' && typeof entry.musicInfo.meta.albumName === 'string'
          && Number.isFinite(entry.modifiedAt) && Number.isFinite(entry.bitrate))) {
        Object.assign(localMusicCache, { key: data.key, entries: data.entries,
          errors: Array.isArray(data.errors) ? data.errors.filter(path => typeof path === 'string') : [], checkedAt: Number(data.checkedAt) || 0 })
      }
    } catch (error) { console.warn('[local-library] cache load failed', error) }
    notify()
  })()
  return loaded
}

const persist = async () => {
  const { key, entries, errors, checkedAt } = localMusicCache
  await saveData(STORAGE_KEY, { version: 1, key, entries, errors, checkedAt })
}

// One queue outlives the screen: switching sources neither cancels nor restarts an index update.
export async function refreshLocalLibrary(force = false, paths?: string[]) {
  await loadLocalLibrary()
  if (paths) for (const path of paths) changed.add(normalizeLocalPath(path))
  else pendingFull = true
  pendingForce ||= force
  clearTimeout(timer)
  if (running) return running
  running = (async () => {
    try {
      while (pendingFull || changed.size) {
        const roots = getLocalLibraryPaths()
        const key = getLocalMusicScanKey(roots, downloadState.tasks)
        const full = pendingFull || key !== localMusicCache.key
        const forceRead = pendingForce
        const dirty = new Set(changed)
        pendingFull = false; pendingForce = false; changed.clear()
        const scopes = full ? roots : [...new Set([...dirty].flatMap(path => roots.filter(root => within(path, root)).map(root => {
          const parent = path.substring(0, path.lastIndexOf('/'))
          return within(parent, root) ? parent : root
        })))].filter((path, index, all) => !all.some((parent, other) => other !== index && within(path, parent)))
        if (!scopes.length) continue
        localMusicCache.loading = forceRead || !localMusicCache.key
        notify()
        const rewatch = resetWatches || forceRead
        resetWatches = false
        await NativeModules.USBModule?.watchMusicDirectories?.(roots, rewatch).catch((error: unknown) => { console.warn('[local-library] watcher unavailable', error) })
        const excluded = new Set(downloadState.tasks.filter(task => !task.isRemoteSynced && (task.target ?? 'local') === 'local'
          && task.status !== 'completed').map(task => normalizeLocalPath(task.filePath)))
        const result = await scanLocalMusic(scopes, excluded, () => false, forceRead ? [] : localMusicCache.entries, dirty)
        const retained = full ? [] : localMusicCache.entries.filter(entry => !scopes.some(root => within(entry.musicInfo.meta.filePath, root))
          && !excluded.has(normalizeLocalPath(entry.musicInfo.meta.filePath)))
        localMusicCache.entries = [...retained, ...result.entries]
        localMusicCache.errors = [...new Set([...(full ? [] : localMusicCache.errors.filter(path => !scopes.some(root => within(path, root)))), ...result.errors])]
        localMusicCache.key = key
        if (full) { localMusicCache.checkedAt = Date.now(); validated = true }
        console.info('[local-library] indexed', full ? 'verify' : 'changed', 'directories=' + scopes.length, 'songs=' + localMusicCache.entries.length)
        notify()
        try { await persist() } catch (error) { console.warn('[local-library] cache save failed', error) }
        queueLocalMetadata(localMusicCache.entries, path => { queueChange(path) })
      }
    } finally { localMusicCache.loading = false; notify() }
  })().finally(() => { running = undefined })
  return running
}

function queueChange(path?: string) {
  if (path) {
    changed.add(normalizeLocalPath(path))
    if (path.startsWith('content://')) pendingFull = true
  }
  else pendingFull = true
  clearTimeout(timer)
  timer = setTimeout(() => { void refreshLocalLibrary(false, []).catch(error => { console.warn('[local-library] update failed', error) }) }, 750)
}

export async function discoverUsbMusic(manual = false, mountedPath?: string) {
  const saved = parseLocalPaths(settingState.setting['localMusic.paths'])
  const directories = await findUsbMusicDirectories(saved, mountedPath)
  const added = directories.filter(path => !getLocalLibraryPaths().includes(path))
  if (added.length) updateSetting({ 'localMusic.paths': JSON.stringify([...new Set([...saved, ...added])]) })
  if (manual || added.length || mountedPath) await refreshLocalLibrary(manual)
  return directories
}

async function initializeLibrary() {
  await loadLocalLibrary()
  if (!started) {
    started = true
    DeviceEventEmitter.addListener('onLocalMusicFilesChanged', (event: { path?: string }) => { queueChange(event.path) })
    DeviceEventEmitter.addListener('onUSBMounted', (event: { path?: string }) => {
      resetWatches = true
      void discoverUsbMusic(false, event.path).catch(error => { console.warn('[local-library] USB mount failed', error) })
    })
    DeviceEventEmitter.addListener('onUSBUnmounted', () => { resetWatches = true; queueChange() })
    global.app_event.on('download_status_update', ({ id, status }: { id: string, status: LX.Download.DownloadTask['status'] }) => {
      const task = downloadState.tasks.find(item => item.id === id)
      if (status === 'completed' && task && !task.isRemoteSynced && (task.target ?? 'local') === 'local') queueChange(task.filePath)
    })
    global.state_event.on('configUpdated', keys => {
      if (keys.some(key => key === 'localMusic.paths' || key === 'download.path')) queueChange()
    })
    AppState.addEventListener('change', state => {
      if (validated && state === 'active' && (changed.size || pendingFull || Date.now() - localMusicCache.checkedAt >= VERIFY_INTERVAL)) {
        if (Date.now() - localMusicCache.checkedAt >= VERIFY_INTERVAL) pendingFull = true
        void refreshLocalLibrary(false, []).catch(error => { console.warn('[local-library] foreground verify failed', error) })
      }
    })
    await NativeModules.USBModule?.startListening?.().catch(() => {})
    await discoverUsbMusic()
  }
  // SAF/providers and missed OS events get a low-frequency check. Re-entry alone never invalidates the cache.
  if (!validated || localMusicCache.key !== getLocalMusicScanKey(getLocalLibraryPaths(), downloadState.tasks)
    || Date.now() - localMusicCache.checkedAt >= VERIFY_INTERVAL) {
    await refreshLocalLibrary()
  } else if (changed.size || pendingFull) await refreshLocalLibrary(false, [])
  notify()
}

export function ensureLocalLibrary() {
  ensuring ??= initializeLibrary().finally(() => { ensuring = undefined })
  return ensuring
}
