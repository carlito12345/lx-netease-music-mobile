import { createList, removeUserList } from '@/core/list'
import { updateSetting } from '@/core/common'
import { scanAudioFiles, readMetadata, readPic, withLocalMetadataWrite, type MusicMetadataFull } from '@/utils/localMediaMetadata'
import settingState from '@/store/setting/state'
import { toast } from '@/utils/tools'
import { formatPlayTime2 } from '@/utils'

/**
 * 简单的字符串 hash，用于生成稳定的 musicId
 */
const strHash = (str: string): string => {
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i)
    hash = ((hash << 5) - hash) + char
    hash = hash & hash // Convert to 32bit integer
  }
  return 'local_' + Math.abs(hash).toString(36)
}

/**
 * 构建 MusicInfoLocal 对象，缺失信息用假数据填充
 */
const buildLocalMusicInfo = (filePath: string, metadata: MusicMetadataFull | null): LX.Music.MusicInfoLocal => {
  const ext = filePath.substring(filePath.lastIndexOf('.') + 1)
  const fileName = filePath.split('/').pop()?.replace(/\.[^.]+$/, '') ?? '未知歌曲'

  return {
    id: strHash(filePath),
    name: metadata?.name || fileName,
    singer: metadata?.singer || '未知歌手',
    source: 'local',
    interval: metadata ? formatPlayTime2(metadata.interval) : '0:00',
    meta: {
      albumName: metadata?.albumName || '未知专辑',
      filePath,
      songId: filePath,
      picUrl: '',
      ext: metadata?.ext || ext,
    },
  }
}

export const getFolderPath = (): string => {
  return settingState.setting['localMusic.folderPath'] || ''
}

export const setFolderPath = (path: string) => {
  updateSetting({ 'localMusic.folderPath': path })
}

export const getListId = (): string => {
  return settingState.setting['localMusic.listId'] || ''
}

export interface ScanProgress {
  current: number
  total: number
  currentFile: string
}

export interface ScanResult {
  total: number
  success: number
  failed: number
}

let lastScanResult: ScanResult = { total: 0, success: 0, failed: 0 }

export const getScanResult = (): ScanResult => lastScanResult

/**
 * 执行扫描：扫描文件夹 → 读取标签 → 创建/更新列表
 */
export const startScan = async(onProgress?: (progress: ScanProgress) => void): Promise<ScanResult> => {
  const folderPath = getFolderPath()
  if (!folderPath) {
    toast(global.i18n.t('setting_localMusic_no_folder'), 'long')
    return { total: 0, success: 0, failed: 0 }
  }

  // 1. 扫描音频文件
  const files = await scanAudioFiles(folderPath)
  if (!files.length) {
    toast(global.i18n.t('setting_localMusic_empty'), 'long')
    lastScanResult = { total: 0, success: 0, failed: 0 }
    return lastScanResult
  }

  const total = files.length
  const musicInfos: LX.Music.MusicInfoLocal[] = []
  const failedPaths: string[] = []

  // 2. 逐个读取元数据
  for (let i = 0; i < files.length; i++) {
    const file = files[i]
    onProgress?.({
      current: i + 1,
      total,
      currentFile: file.name,
    })

    try {
      const metadata = await readMetadata(file.path)
      musicInfos.push(buildLocalMusicInfo(file.path, metadata))
    } catch {
      // 读取失败也用假数据填充
      musicInfos.push(buildLocalMusicInfo(file.path, null))
      failedPaths.push(file.path)
    }
  }

  // 3. 查找并删除旧的"本地音乐"列表
  const oldListId = getListId()
  if (oldListId) {
    try {
      await removeUserList([oldListId])
    } catch {
      // 旧列表可能已被手动删除，忽略错误
    }
  }

  // 4. 创建新的"本地音乐"列表
  const listName = global.i18n.t('setting_localMusic_list_name')
  const newListId = `userlist_${Date.now()}`
  await createList({
    name: listName,
    id: newListId,
    list: musicInfos,
    position: 0,
  })

  // 5. 保存新列表 ID
  updateSetting({ 'localMusic.listId': newListId })

  const success = total - failedPaths.length
  lastScanResult = { total, success, failed: failedPaths.length }

  if (failedPaths.length) {
    toast(global.i18n.t('setting_localMusic_scan_complete', { total }) + '\n' + global.i18n.t('setting_localMusic_scan_failed', { failed: failedPaths.length }), 'long')
  } else {
    toast(global.i18n.t('setting_localMusic_scan_complete', { total }), 'long')
  }

  return lastScanResult
}

import { readDir, type FileType } from '@/utils/fs'

export interface LocalMusicEntry {
  musicInfo: LX.Music.MusicInfoLocal
  modifiedAt: number
  size?: number
  // 本地文件的实际码率，单位 kbps；未知时不推断高音质。
  bitrate: number
}

// 由共享曲库服务保存和更新；页面卸载不清空、不取消正在进行的索引。
export const localMusicCache: { key: string, entries: LocalMusicEntry[], errors: string[], checkedAt: number, loading: boolean } = {
  key: '', entries: [], errors: [], checkedAt: 0, loading: false,
}

// 目录和本机下载文件变化才使缓存失效，远程记录和下载进度不触发全盘扫描。
export const getLocalMusicScanKey = (paths: string[], tasks: LX.Download.DownloadTask[]) => JSON.stringify([
  [...paths].sort(),
  tasks.filter(task => !task.isRemoteSynced && (task.target ?? 'local') === 'local')
    .map(task => [normalizeLocalPath(task.filePath), task.status === 'completed']).sort(),
])

// 保留 URI 原样；普通路径统一末尾分隔符，避免重复扫描同一目录。
export const normalizeLocalPath = (path: string) => path.startsWith('content://') ? path : path.replace(/\/+$/, '') || '/'

export const parseLocalPaths = (value: string): string[] => {
  try {
    const paths: unknown = JSON.parse(value)
    return Array.isArray(paths) ? [...new Set(paths.filter((path): path is string => typeof path === 'string' && !!path.trim()).map(normalizeLocalPath))] : []
  } catch {
    return []
  }
}

const isAudioFile = (file: FileType) => file.isFile && (
  file.mimeType?.startsWith('audio/') || /\.(mp3|flac|m4a|aac|ogg|opus|wav|wma|ape|aiff|aif|alac)$/i.test(file.name)
)

export const scanLocalMusic = async (
  paths: string[],
  excludedPaths: Set<string>,
  isCancelled: () => boolean = () => false,
  previous: LocalMusicEntry[] = [],
  changedPaths: Set<string> = new Set(),
): Promise<{ entries: LocalMusicEntry[], errors: string[] }> => {
  const pending = [...new Set(paths.map(normalizeLocalPath))]
  const visited = new Set<string>()
  const files = new Map<string, FileType>()
  const errors: string[] = []
  // 父目录和子目录同时添加时，目录和文件分别去重。
  while (pending.length && !isCancelled()) {
    const path = pending.shift()!
    if (visited.has(path)) continue
    visited.add(path)
    try {
      for (const file of await readDir(path)) {
        if (file.isDirectory) pending.push(normalizeLocalPath(file.path))
        else if (isAudioFile(file) && !excludedPaths.has(normalizeLocalPath(file.path))) files.set(normalizeLocalPath(file.path), file)
      }
    } catch {
      errors.push(path)
    }
  }

  const entries: LocalMusicEntry[] = []
  const cached = new Map(previous.map(entry => [normalizeLocalPath(entry.musicInfo.meta.filePath), entry]))
  const sortedFiles = [...files.values()].sort((a, b) => (b.lastModified || 0) - (a.lastModified || 0) || a.path.localeCompare(b.path))
  // 限制元信息读取并发；无标签或标签损坏时仍以文件名展示。
  for (let index = 0; index < sortedFiles.length && !isCancelled(); index += 8) {
    entries.push(...await Promise.all(sortedFiles.slice(index, index + 8).map(async file => {
      const old = cached.get(normalizeLocalPath(file.path))
      if (old && file.lastModified > 0 && old.modifiedAt === file.lastModified && old.size === file.size
        && !changedPaths.has(normalizeLocalPath(file.path))) return old
      // 封面读取独立容错，没有内嵌封面时仍显示歌曲和默认封面。
      const [metadata, picUrl] = await withLocalMetadataWrite(file.path, async () => Promise.all([
        readMetadata(file.path).catch(() => null),
        readPic(file.path).catch(() => ''),
      ]))
      return {
        modifiedAt: file.lastModified || 0,
        size: file.size,
        bitrate: Number(metadata?.bitrate) || 0,
        musicInfo: {
          id: file.path,
          name: metadata?.name || file.name.replace(/\.[^.]+$/, ''),
          singer: metadata?.singer || '',
          source: 'local' as const,
          interval: metadata?.interval ? formatPlayTime2(metadata.interval) : null,
          meta: {
            albumName: metadata?.albumName || '', filePath: file.path, songId: file.path,
            picUrl, ext: metadata?.ext || file.name.split('.').pop() || '',
          },
        },
      }
    })))
  }
  return { entries, errors }
}
