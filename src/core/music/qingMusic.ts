import { searchQishui } from '@/core/qishui'
import { getData, saveData } from '@/plugins/storage'
import type { SearchResult } from '@/store/search/music/action'
import { toNewMusicInfo } from '@/utils'
import musicSdk from '@/utils/musicSdk'
import { isMusicSourceEnabled } from './sourceAvailability'
import { parseQingMusicConfig, type QingMusicLine } from './qingMusicConfig'

const configKey = '@qingmusic_config_v1'

export function readQingMusicConfig() {
  return getData<ReturnType<typeof parseQingMusicConfig>>(configKey)
}

export async function importQingMusicConfig(input: unknown) {
  const config = parseQingMusicConfig(input)
  if (!config.lines.length) throw new Error('这份配置没有 LX 可用的青听线路')
  await saveData(configKey, config)
  return config
}

export function isQingMusicLineEnabled(line: QingMusicLine, disabled?: string) {
  return line.enabled && isMusicSourceEnabled(line.id === 'qs' ? 'qishui' : line.id, disabled)
}

export async function searchQingMusic(line: QingMusicLine, query: string, page: number, cursor: string) {
  if (!isQingMusicLineEnabled(line)) throw new Error('这条青听线路已停用')
  if (line.id === 'qs') {
    const result = await searchQishui(query, 'track', cursor || '0')
    return { tracks: result.tracks, hasMore: !!result.cursor && result.cursor !== cursor, cursor: result.cursor }
  }
  const result: SearchResult = await musicSdk[line.id].musicSearch.search(query, page)
  const tracks = result.list.map(item => {
    const track = (item.meta?.songId != null && typeof item.id === 'string' && item.id ? item : toNewMusicInfo(item)) as LX.Music.MusicInfoOnline
    return { ...track, meta: { ...track.meta, qingMusicQualities: line.qualities } } as LX.Music.MusicInfoOnline
  })
  return { tracks, hasMore: result.allPage > page, cursor: '' }
}
