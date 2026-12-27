import { AppState, NativeModules } from 'react-native'
import playerState from '@/store/player/state'
import { getPicUrl, getLyricInfo } from '@/core/music/local'
import { readLyric, readPic, writeLyric, writePic, withLocalMetadataWrite, localMetadataPathKey } from '@/utils/localMediaMetadata'
import { downloadFile, moveFile, readFile, stat, temporaryDirectoryPath, unlink } from '@/utils/fs'
import { type LocalMusicEntry } from '@/core/localMusic'
import { getData, saveData } from './storage'

type Attempt = { revision: string, until: number }
const STORAGE_KEY = '@local_music_enrichment_v1'
const pending = new Map<string, LocalMusicEntry>()
let catalog = new Map<string, LocalMusicEntry>()
let attempts = new Map<string, Attempt>()
let loaded: Promise<void> | undefined
let running = false, started = false, sequence = 0
let timer: ReturnType<typeof setTimeout> | undefined, saveTimer: ReturnType<typeof setTimeout> | undefined
let saving = Promise.resolve()
let onChanged: (path: string) => void = () => {}
const fingerprint = (info: { size: number, lastModified: number }) => `${info.size}:${info.lastModified}`
const revision = (entry: LocalMusicEntry, stamp: string) => JSON.stringify([stamp, entry.musicInfo.name, entry.musicInfo.singer, entry.musicInfo.meta.albumName])
const isLoaded = (entry: LocalMusicEntry) => {
  const current = playerState.playMusicInfo.musicInfo
  const path = current && ('progress' in current ? current.metadata.filePath : current.source === 'local' ? current.meta.filePath : '')
  return !!path && localMetadataPathKey(path) === localMetadataPathKey(entry.musicInfo.meta.filePath)
    || !!playerState.musicInfo.id && localMetadataPathKey(playerState.musicInfo.id) === localMetadataPathKey(entry.musicInfo.id)
}
const canIdentify = (entry: LocalMusicEntry) => !!entry.musicInfo.name.trim() &&
  (!!entry.musicInfo.singer.trim().replace(/^(?:未知歌手|unknown(?: artist)?|<unknown>)$/i, '') || /\S\s*[-–—]\s*\S/.test(entry.musicInfo.name))

async function deadline<T>(promise: Promise<T>): Promise<T> {
  let timeout: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([promise, new Promise<never>((_, reject) => { timeout = setTimeout(() => { reject(new Error('Metadata lookup timed out')) }, 18000) })])
  } finally { clearTimeout(timeout) }
}

function saveAttempts() {
  clearTimeout(saveTimer)
  saving = saving.catch(() => {}).then(async () => { await saveData(STORAGE_KEY, [...attempts]) })
  return saving
}

function schedule(delay = 500) {
  clearTimeout(timer)
  if (pending.size && !running) timer = setTimeout(() => { void drain() }, delay)
}

async function complete(entry: LocalMusicEntry) {
  const path = entry.musicInfo.meta.filePath
  const original = await stat(path)
  const stamp = fingerprint(original)
  const seen = attempts.get(path)
  if (seen?.revision === revision(entry, stamp) && seen.until > Date.now()) return
  const existingLyric = await readLyric(path, false)
  const missingCover = !entry.musicInfo.meta.picUrl
  const missingLyric = !existingLyric.trim()
  let temp = '', wrote = false, lookupFailed = false
  try {
    const [cover, lyrics] = await Promise.all([
      missingCover ? deadline(getPicUrl({ musicInfo: entry.musicInfo, isRefresh: false, skipFilePic: true })).catch(() => { lookupFailed = true; return '' }) : '',
      missingLyric ? deadline(getLyricInfo({ musicInfo: entry.musicInfo, isRefresh: false })).catch(() => { lookupFailed = true; return null }) : null,
    ])
    const lyric = (lyrics?.rawlrcInfo?.lyric || lyrics?.lyric || '').trim()
    if (cover) {
      try {
      temp = `${temporaryDirectoryPath}/lx-local-cover-${Date.now()}-${++sequence}.part`
      const result = await downloadFile(cover, temp, { connectionTimeout: 10000, readTimeout: 10000 }).promise
      const picture = await stat(temp)
      if (result.statusCode !== 200 || !picture.size || picture.size > 10 * 1024 * 1024) throw new Error('Invalid cover response')
      const bytes = await readFile(temp, 'base64')
      const header = Buffer.from(bytes.slice(0, 24), 'base64')
      const extension = bytes.startsWith('/9j/') ? 'jpg' : bytes.startsWith('iVBORw0KGgo') ? 'png'
        : header.toString('ascii', 0, 4) === 'RIFF' && header.toString('ascii', 8, 12) === 'WEBP' ? 'webp' : ''
      if (!extension) throw new Error('Response is not an image')
      const picturePath = temp.replace(/\.part$/, '.' + extension)
      await moveFile(temp, picturePath); temp = picturePath
      } catch (error) {
        lookupFailed = true
        if (temp) await unlink(temp).catch(() => {})
        temp = ''
      }
    }
    let eligible = false
    await withLocalMetadataWrite(path, async () => {
      // Recheck after network IO and after waiting for a manual editor; stale matches must never write.
      if (!catalog.has(path)) return
      if (isLoaded(entry)) { pending.set(path, catalog.get(path)!); return }
      if (fingerprint(await stat(path)) !== stamp) return
      eligible = true
      if (temp) {
        try {
          if (!await readPic(path)) {
            await writePic(path, temp)
            if (!await readPic(path)) throw new Error('Cover write did not persist')
            wrote = true
          }
        } catch (error) { lookupFailed = true; console.warn('[local-library] cover write skipped', error) }
      }
      if (lyric && lyric.length <= 200000 && !isLoaded(entry)) {
        try {
          if (!((await readLyric(path, false)).trim())) {
            await writeLyric(path, lyric)
            if ((await readLyric(path, false)).replace(/\r\n/g, '\n').trim() !== lyric.replace(/\r\n/g, '\n')) throw new Error('Lyric write did not persist')
            wrote = true
          }
        } catch (error) { lookupFailed = true; console.warn('[local-library] lyric write skipped', error) }
      }
    })
    if (wrote) { console.info('[local-library] metadata embedded'); onChanged(path) }
    if (!eligible) return
    const latest = await stat(path)
    attempts.set(path, { revision: revision(entry, fingerprint(latest)), until: Date.now() + (lookupFailed ? 1 : 24) * 60 * 60000 })
  } finally { if (temp) await unlink(temp).catch(() => {}) }
}

async function drain() {
  if (running) return
  running = true
  try {
    loaded ??= getData<Array<[string, Attempt]>>(STORAGE_KEY).then(value => {
      if (Array.isArray(value)) attempts = new Map(value.filter(item => Array.isArray(item) && typeof item[0] === 'string'
        && typeof item[1]?.revision === 'string' && typeof item[1]?.until === 'number'))
    }).catch(() => {})
    await loaded
    while (pending.size) {
      const entry = [...pending.values()].find(item => !isLoaded(item))
      if (!entry) break
      if (await NativeModules.TrackPlayerModule?.isLxNetworkConnected?.().catch(() => true) === false) { scheduleRetry(); break }
      const path = entry.musicInfo.meta.filePath
      pending.delete(path)
      if (!catalog.has(path)) continue
      try { await complete(entry) }
      catch (error) {
        console.warn('[local-library] metadata completion skipped', error)
        const info = await stat(path).catch(() => null)
        if (info) attempts.set(path, { revision: revision(entry, fingerprint(info)), until: Date.now() + 60 * 60000 })
      }
      clearTimeout(saveTimer)
      saveTimer = setTimeout(() => { void saveAttempts().catch(() => {}) }, 5000)
    }
  } finally { running = false }
}

function scheduleRetry() {
  timer = setTimeout(() => { schedule(0) }, 60000)
}

export function queueLocalMetadata(entries: LocalMusicEntry[], changed: (path: string) => void) {
  onChanged = changed
  catalog = new Map(entries.map(entry => [entry.musicInfo.meta.filePath, entry]))
  for (const path of pending.keys()) if (!catalog.has(path)) pending.delete(path)
  for (const path of attempts.keys()) if (!catalog.has(path)) attempts.delete(path)
  for (const entry of entries) if (canIdentify(entry)) pending.set(entry.musicInfo.meta.filePath, entry)
  if (!started) {
    started = true
    global.state_event.on('playMusicInfoChanged', () => { schedule() })
    global.state_event.on('playerMusicInfoChanged', () => { schedule() })
    AppState.addEventListener('change', state => { if (state === 'active') schedule() })
  }
  schedule()
}
