import { NativeModules } from 'react-native'
import { createList, overwriteListMusics } from '@/core/list'
import listState from '@/store/list/state'
import { formatPlayTime } from '@/utils/common'

export type PlatformId = 'kg' | 'kw' | 'youtube' | 'spotify' | 'apple' | 'bodian'
export type PlatformUser = { id: string, name: string, publicOnly?: boolean }
export type PlatformPlaylist = { id: string, name: string, kind: string, count?: number, cover?: string, url?: string, source?: number }
export type PlatformTrack = { id: string, name: string, artist: string, cover?: string, url?: string, album?: string, duration?: number, music?: LX.Music.MusicInfo }
export type PlatformLibrary = {
  user: () => Promise<PlatformUser | null>
  logout: () => Promise<void>
  playlists: () => Promise<PlatformPlaylist[]>
  tracks: (playlist: PlatformPlaylist) => Promise<PlatformTrack[]>
}

export class PlatformAuthError extends Error {}
const revisions = new Map<PlatformId, number>()
export const platformAccountRevision = (platform: PlatformId) => revisions.get(platform) ?? 0

export async function readPlatformAccount<T>(platform: PlatformId): Promise<T | null> {
  const value: string | null = await NativeModules.CryptoModule.readMusicAccount(platform)
  return value ? JSON.parse(value) as T : null
}

export async function savePlatformAccount(platform: PlatformId, account: object | null): Promise<void> {
  revisions.set(platform, platformAccountRevision(platform) + 1)
  await NativeModules.CryptoModule.saveMusicAccount(platform, account == null ? null : JSON.stringify(account))
}

export async function savePlatformAccountIfCurrent(platform: PlatformId, account: object, revision: number) {
  if (platformAccountRevision(platform) === revision) await savePlatformAccount(platform, account)
}

export function form(fields: Record<string, string | number>) {
  return Object.entries(fields).map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`).join('&')
}

export const field = (value: unknown) => typeof value === 'string' ? value.trim() : typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : ''
export const httpsCover = (value: unknown) => {
  const url = field(value).replace(/^http:\/\//i, 'https://')
  return /^https:\/\/[\w.-]+(?:\/|$)/i.test(url) ? url : undefined
}

async function platformResponse<T>(url: string, init: RequestInit, read: (response: Response) => Promise<T>) {
  const controller = new AbortController()
  const timeout = setTimeout(() => { controller.abort() }, 15000)
  try {
    const response = await fetch(url, { ...init, signal: controller.signal })
    const body = await read(response)
    return { status: response.status, ok: response.ok, body }
  } catch {
    throw new Error('平台响应不可用，请检查车机网络后重试')
  } finally { clearTimeout(timeout) }
}

export const platformJson = (url: string, init: RequestInit = {}) => platformResponse(url, init, response => response.json())
export const platformText = (url: string, init: RequestInit = {}) => platformResponse(url, init, response => response.text())
export const platformBytes = (url: string, init: RequestInit = {}) => platformResponse(url, init, response => response.arrayBuffer())

export async function collectPages<T>(load: (cursor: string) => Promise<{ items: T[], next?: string }>, first = '') {
  const output: T[] = []
  const seen = new Set<string>()
  let cursor = first
  for (let page = 0; page < 200; page++) {
    if (seen.has(cursor)) break
    seen.add(cursor)
    const { items, next } = await load(cursor)
    output.push(...items)
    if (!next) return output
    cursor = next
  }
  throw new Error('歌单分页未读取完整，请重试')
}

export async function savePlatformPlaylist(platform: 'kg' | 'kw' | 'youtube' | 'spotify' | 'bodian', accountId: string, playlist: PlatformPlaylist, tracks: PlatformTrack[]) {
  // Foreign metadata is imported immediately; resolve a matching LX source only when a track is played.
  const list: LX.Music.MusicInfo[] = tracks.flatMap((track): LX.Music.MusicInfo[] => {
    if (track.music) return [track.music]
    if ((platform !== 'youtube' && platform !== 'spotify') || !track.id || !track.name.trim()) return []
    return [{ source: 'local', id: `platform:${platform}:${track.id}`, name: track.name, singer: track.artist,
      interval: track.duration && track.duration > 0 ? formatPlayTime(track.duration) : null,
      meta: { filePath: '', ext: '', songId: track.id, albumName: track.album ?? '', picUrl: track.cover,
        platformTrack: { provider: platform, id: track.id, url: track.url } } }]
  })
  if (!list.length) throw new Error('这张歌单没有可导入的曲目')
  const id = `userlist_${platform}_${encodeURIComponent(accountId)}_${playlist.source == null ? '' : playlist.source + '-'}${encodeURIComponent(playlist.id)}`
  if (listState.userList.some(item => item.id === id)) await overwriteListMusics(id, list)
  else await createList({ id, name: playlist.name, list })
  return list.length
}
