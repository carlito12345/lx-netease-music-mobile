import { externalStorageDirectoryPath, getExternalStoragePaths } from '@/utils/fs'
import { NativeModules } from 'react-native'

const usbDirectory = (value: string) => {
  if (typeof value !== 'string') return null
  const path = value.replace(/^\/mnt\/media_rw\//, '/storage/').replace(/\/+$/, '')
  if (path.startsWith('content://com.android.externalstorage.documents/tree/')) {
    try { return /^(primary|home)(:|$)/i.test(decodeURIComponent(path.split('/tree/')[1].split('/')[0])) ? null : path } catch { return null }
  }
  if (path === externalStorageDirectoryPath || path.startsWith(externalStorageDirectoryPath + '/')) return null
  if (/^\/storage\/(emulated|self)(\/|$)/.test(path)) return null
  return /^\/storage\/[^/]+|^\/mnt\/usb(\/|$)/.test(path) ? path : null
}

/** Reuse the file chooser's removable-volume API; known roots also cover vendor USB mounts and SAF grants. */
export async function findUsbMusicDirectories(known: string[] = [], mountedPath?: string) {
  const detected: string[] = await (NativeModules.USBModule?.getExternalStoragePaths?.() ?? getExternalStoragePaths(true))
    .catch(() => getExternalStoragePaths(true).catch((): string[] => []))
  const directories = [...new Set([...detected, ...known, ...(mountedPath ? [mountedPath] : [])]
    .map(usbDirectory).filter((path): path is string => path != null))].sort((a, b) => a.length - b.length)
  return directories.filter((path, index) => !directories.slice(0, index).some(root => path.startsWith(root + '/')))
}
