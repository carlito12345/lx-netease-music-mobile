import { getPlayerLyric, saveLyric } from '@/utils/data'
import {
  buildLyricInfo,
  existTimeExp,
  getOnlineOtherSourceLyricInfo,
  getOtherSource,
} from './utils'
import { getLocalFilePath } from '@/utils/music'
import { readLyric, readPic, waitForLocalMetadataWrite } from '@/utils/localMediaMetadata'
import { stat } from '@/utils/fs'
import { readSidecarLyric } from './localLyricFile'
import { matchLrcLib } from './lrclib'
import { getLocalLyricOptions } from './localLyricOptions'
import { getQishuiCoverUrl, getQishuiLyricContent } from '@/core/qishui'
import { parseKrcLyric } from '@/utils/musicSdk/kg/lyric'
import { getPicUrl as getOnlinePicUrl } from './online'
import { bestPlatformLyric } from './multiPlatformLyric'
import settingState from '@/store/setting/state'

async function getQishuiLyric(trackId: string | number): Promise<LX.Music.LyricInfo | null> {
  const content = await getQishuiLyricContent(trackId)
  const lyric = /^\[\d+,\d+\]/m.test(content) ? parseKrcLyric(content) : { lyric: content }
  return existTimeExp.test(lyric.lyric) ? { ...lyric, provider: 'qishui' } : null
}

const matchLocalLyric = async (musicInfo: LX.Music.MusicInfoLocal, isRefresh: boolean,
  onToggleSource: (musicInfo?: LX.Music.MusicInfoOnline) => void): Promise<LX.Music.LyricInfo | null> => {
  // Follow GD Lyrics Companion's metadata-first search, then clean filename queries.
  const artist = (musicInfo.singer ?? '').trim().replace(/^(?:未知歌手|unknown(?: artist)?|<unknown>)$/i, '')
  if (settingState.setting['player.lyrics.multiPlatform'] && artist) {
    const matched = await bestPlatformLyric(musicInfo, isRefresh)
    if (matched) return matched
  }
  const seen = new Set<string>()
  const search = async (name: string, singer: string) => {
    const key = JSON.stringify([name.toLowerCase(), singer.toLowerCase()])
    if (!name || seen.has(key) || (!singer && !/[1-9]/.test(musicInfo.interval ?? ''))) return null
    seen.add(key)
    const musicInfos = await getOtherSource({ ...musicInfo, name, singer }, isRefresh, true).catch(() => [])
    if (!musicInfos.length) return null
    const hit = await getOnlineOtherSourceLyricInfo({ musicInfos: [...musicInfos], isRefresh, onToggleSource }).catch(() => null)
    const info = hit?.lyricInfo
    return info && 'rawlrcInfo' in info && existTimeExp.test(info.rawlrcInfo.lyric) ? info.rawlrcInfo : info ?? null
  }
  const tagged = await search(musicInfo.name.trim(), artist)
  if (tagged) return tagged

  const path = musicInfo.meta.filePath
  const fileName: string = (path ? (await stat(path).catch(() => null))?.name : '') ?? path.split(/[\\/]/).at(-1) ?? ''
  for (const candidate of [musicInfo.name, fileName.replace(/\.[^.]+$/, '')]) {
    const cleaned = candidate.normalize('NFKC').replace(/^\s*(?:(?:cd|disc)\s*\d+[ ._-]+)?(?:track\s*)?\d{1,4}\s*[._、-]\s*/i, '')
      .replace(/\s*[[(【](?:hi[ -]?res|lossless|flac|wav|mp3|hq|sq|无损|\d+\s*(?:kbps|bit))[\])】]/gi, ' ').trim()
    const parts = cleaned.split(/\s+[-–—]\s+|[–—]|__(?=\S)/, 2).map(part => part.trim())
    if (parts.length === 1 && !artist && /^[^-]+-[^-]+$/.test(cleaned)) parts.splice(0, 1, ...cleaned.split('-').map(part => part.trim()))
    if (parts.length === 2 && parts.every(Boolean)) {
      const [left, right] = parts
      const split = artist
        ? left.toLowerCase() === artist.toLowerCase() ? await search(right, artist)
          : right.toLowerCase() === artist.toLowerCase() ? await search(left, artist) : null
        : await search(right, left) ?? await search(left, right)
      if (split) return split
    }
    const fallback = await search(cleaned, artist)
    if (fallback) return fallback
  }
  return null
}

export const getMusicUrl = async ({
  musicInfo,
  isRefresh,
  allowToggleSource = true,
  onToggleSource = () => {},
}: {
  musicInfo: LX.Music.MusicInfoLocal
  isRefresh: boolean
  onToggleSource?: (musicInfo?: LX.Music.MusicInfoOnline) => void
  allowToggleSource?: boolean
}): Promise<string> => {
  // 本地歌曲: 直接用本地文件路径播放, 不走网络
  const path = await getLocalFilePath(musicInfo)
  if (path) { await waitForLocalMetadataWrite(path); return path }

  // 本地文件不存在: 直接失败, 不再尝试网络匹配
  throw new Error('source not found')
}

export const getPicUrl = async ({
  musicInfo,
  listId,
  isRefresh,
  skipFilePic,
  onToggleSource = () => {},
}: {
  musicInfo: LX.Music.MusicInfoLocal
  listId?: string | null
  isRefresh: boolean
  skipFilePic?: boolean
  onToggleSource?: (musicInfo?: LX.Music.MusicInfoOnline) => void
}): Promise<string> => {
  if (musicInfo.meta.qishui) {
    if (!isRefresh && musicInfo.meta.picUrl) return musicInfo.meta.picUrl
    return getQishuiCoverUrl(musicInfo.meta.songId).catch(() => '')
  }

  // 本地歌曲: 优先读文件内置封面, 无则返回空(不抛错)
  if (!isRefresh && !skipFilePic) {
    let pic = await readPic(musicInfo.meta.filePath).catch(() => null)
    if (pic) {
      if (pic.startsWith('/')) pic = `file://${pic}`
      return pic
    }

    if (musicInfo.meta.picUrl) return musicInfo.meta.picUrl
    // Playback stays local and immediate; the editor/background queue explicitly requests online matching.
    return ''
  }

  const artist = musicInfo.singer.trim().replace(/^(?:未知歌手|unknown(?: artist)?|<unknown>)$/i, '')
  const queries = [{ name: musicInfo.name.trim(), singer: artist }]
  if (!artist) {
    const parts = musicInfo.name.replace(/^\s*\d{1,4}\s*[._、-]\s*/, '').split(/\s*[-–—]\s*/, 2).map(part => part.trim())
    if (parts.length === 2 && parts.every(Boolean)) queries.unshift({ name: parts[1], singer: parts[0] }, { name: parts[0], singer: parts[1] })
  }
  for (const query of queries) {
    if (!query.name || (!query.singer && !/[1-9]/.test(musicInfo.interval ?? ''))) continue
    const matches = await getOtherSource({ ...musicInfo, ...query }, isRefresh, true).catch(() => [])
    for (const match of matches.slice(0, 3)) {
      const pic = await getOnlinePicUrl({ musicInfo: match, isRefresh: false, allowToggleSource: false }).catch(() => '')
      if (/^https?:\/\//i.test(pic)) return pic
    }
  }
  return ''
}

const resolveLyricInfo = async ({
  musicInfo,
  isRefresh,
  skipFileLyric,
  onToggleSource = () => {},
}: {
  musicInfo: LX.Music.MusicInfoLocal
  skipFileLyric?: boolean
  isRefresh: boolean
  onToggleSource?: (musicInfo?: LX.Music.MusicInfoOnline) => void
}): Promise<LX.Player.LyricInfo> => {
  let embedded: string | null = null
  let cached: LX.Player.LyricInfo | null = null
  if (!isRefresh) {
    cached = await getPlayerLyric(musicInfo).catch(() => null)
    if (cached?.lyric && cached.lyric !== cached.rawlrcInfo.lyric) return buildLyricInfo(cached)
    if (!skipFileLyric) {
      const file = musicInfo.meta.filePath
      const sidecar = await readSidecarLyric(file)
      if (sidecar) return buildLyricInfo(sidecar)
      embedded = await readLyric(file).catch(() => null)
      if (embedded && existTimeExp.test(embedded)) return buildLyricInfo({ lyric: embedded })
    }
  }

  if (musicInfo.meta.qishui && cached?.provider !== 'qishui') {
    const original = await getQishuiLyric(musicInfo.meta.songId).catch(() => null)
    if (original) {
      await saveLyric(musicInfo, original).catch(() => {})
      return buildLyricInfo(original)
    }
  }
  if (cached?.lyric && existTimeExp.test(cached.lyric)) return buildLyricInfo(cached)

  const matched = await matchLocalLyric(musicInfo, isRefresh, onToggleSource) ?? await matchLrcLib(musicInfo).catch(() => null)
  if (matched) {
    await saveLyric(musicInfo, matched).catch(() => {})
    return buildLyricInfo(matched)
  }
  return buildLyricInfo({ lyric: embedded ?? '' })
}

export const getLyricInfo = async (params: Parameters<typeof resolveLyricInfo>[0]): Promise<LX.Player.LyricInfo> => {
  const { selection } = await getLocalLyricOptions(params.musicInfo.id)
  return selection ? buildLyricInfo({ lyric: selection.lyric }) : resolveLyricInfo(params)
}
