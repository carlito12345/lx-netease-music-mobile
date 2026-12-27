import { toNewMusicInfo } from '@/utils'
import { arrShuffle } from '@/utils/common'
import { searchMusic } from '@/utils/musicSdk'
import type { SearchResult } from '@/store/search/music/action'

// 复用 LX 的多平台搜索和临时电台队列，搜索结果按页随机播放。
export function createGenreFeed(genre: string) {
  let page = 1, maxPage = Infinity
  return async (): Promise<LX.Music.MusicInfo[]> => {
    if (page > maxPage) return []
    const results: SearchResult[] = await searchMusic({ name: genre, singer: '', source: 'local', page, limit: 20, timeoutMs: 4500 })
    if (!results.length) throw new Error(`${genre}歌曲暂未加载，请检查网络后重试`)
    const tracks = results.flatMap(result => result.list.map(toNewMusicInfo))
    maxPage = Math.max(0, ...results.map(result => result.allPage))
    page++
    return arrShuffle(tracks)
  }
}
