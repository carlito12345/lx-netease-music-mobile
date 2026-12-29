import { saveLyric, saveMusicUrl, getCachedMusicStream } from '@/utils/data'
import type { PlayedAudioSource } from '@/plugins/player/audioOutput'
import { updateListMusics } from '@/core/list'
import settingState from '@/store/setting/state'

import {
  buildLyricInfo,
  getPlayQuality,
  handleGetOnlineLyricInfo,
  handleGetOnlineMusicUrl,
  handleGetOnlinePicUrl,
  getCachedLyricInfo, QUALITY_RANK,
} from './utils'
import {toast} from "@/utils/tools.ts"
import {fetchAndApplyDetailedQuality} from "@/utils/musicSdk/wy/musicDetail.js"
import { cachedAccountPlayback, resolveAccountPlayback } from './accountPlayback'
import { firstPlayback } from './fastPlayback'
import { resolveAccountFusion } from './accountFusion'
import { pickQingMusicQuality } from './qingMusicConfig'
import { bestPlatformLyric } from './multiPlatformLyric'

/* export const setMusicUrl = ({ musicInfo, type, url }: {
  musicInfo: LX.Music.MusicInfo
  type: LX.Quality
  url: string
}) => {
  saveMusicUrl(musicInfo, type, url)
}

export const setPic = (datas: {
  listId: string
  musicInfo: LX.Music.MusicInfo
  url: string
}) => {
  datas.musicInfo.img = datas.url
  updateMusicInfo({
    listId: datas.listId,
    id: datas.musicInfo.songmid,
    data: { img: datas.url },
    musicInfo: datas.musicInfo,
  })
}
 */

export const getMusicUrl = async ({
  musicInfo,
  quality,
  isRefresh,
  allowToggleSource = settingState.setting['player.autoSource'],
  onToggleSource = () => {},
  onResolvedAudio,
}: {
  musicInfo: LX.Music.MusicInfoOnline
  quality?: LX.Quality
  isRefresh: boolean
  allowToggleSource?: boolean
  onToggleSource?: (musicInfo?: LX.Music.MusicInfoOnline) => void
  onResolvedAudio?: (source?: PlayedAudioSource) => void
}): Promise<string> => {
  // if (!musicInfo._types[type]) {
  //   // 兼容旧版酷我源搜索列表过滤128k音质的bug
  //   if (!(musicInfo.source == 'kw' && type == '128k')) throw new Error('该歌曲没有可播放的音频')

  //   // return Promise.reject(new Error('该歌曲没有可播放的音频'))
  // }

  let currentMusicInfo = musicInfo;
  const preferredQuality = settingState.setting['player.playQuality'];
  const qingMusicQualities = musicInfo.meta.qingMusicQualities

  // 检查是否需要获取详细音质
  const isWySource = currentMusicInfo.source === 'wy';
  const hasFullDetails = currentMusicInfo.meta._full;

  if (isWySource && !hasFullDetails) {
    const availableQualities = Object.keys(currentMusicInfo.meta._qualitys ?? {});
    const preferredQualityIndex = QUALITY_RANK.indexOf(preferredQuality);
    const maxAvailableQualityIndex = Math.min(...availableQualities.map(q => QUALITY_RANK.indexOf(q)));

    // 特殊情况：用户想要的音质比当前已知的最好音质还要高，此时需要等待获取
    if (preferredQualityIndex < maxAvailableQualityIndex) {
      console.log('用户想要的音质比当前已知的最好音质还要高，获取音质详情');
      // 阻塞式获取
      currentMusicInfo = await fetchAndApplyDetailedQuality(currentMusicInfo);
    } else {
      console.log('用户想要的音质比当前已知的最好音质还要低，无需获取音质详情');
      // 默认情况：不阻塞播放，在后台异步获取
      void fetchAndApplyDetailedQuality(currentMusicInfo);
    }
  }

  const targetQuality = qingMusicQualities?.length
    ? pickQingMusicQuality(quality ?? preferredQuality, qingMusicQualities, currentMusicInfo.meta._qualitys ?? {}, QUALITY_RANK)
    : quality ?? getPlayQuality(preferredQuality, currentMusicInfo)
  if (!targetQuality) throw new Error('青听线路没有可用的所选音质')

  const original = { source: currentMusicInfo.source, trackId: currentMusicInfo.id }
  if (!settingState.setting['common.apiSource'] && !qingMusicQualities) {
    const result = await resolveAccountFusion(currentMusicInfo, targetQuality, isRefresh, allowToggleSource)
    if (result.musicInfo.source !== currentMusicInfo.source) onToggleSource(result.musicInfo)
    onResolvedAudio?.({ source: result.musicInfo.source, trackId: result.musicInfo.id })
    return result.url
  }

  const accountUrl = await cachedAccountPlayback(currentMusicInfo, targetQuality, isRefresh)
  if (accountUrl) { onResolvedAudio?.(original); return accountUrl }

  const cached = await getCachedMusicStream(currentMusicInfo, targetQuality)
  if (cached?.url && !isRefresh) { onResolvedAudio?.(cached.playedSource); return cached.url }

  let selecting = true
  try {
    const stream = await firstPlayback<{ url: string, playedSource?: PlayedAudioSource }>(
      async () => {
        const url = await resolveAccountPlayback(currentMusicInfo, targetQuality, allowToggleSource).catch(() => null)
        return url ? { url, playedSource: original } : null
      },
      async () => {
        const result = await handleGetOnlineMusicUrl({ musicInfo: currentMusicInfo, quality: targetQuality, isRefresh, allowToggleSource,
          onToggleSource: info => { if (selecting) onToggleSource(info) },
        })
        const { playedSource } = result
        if (result.musicInfo.id !== currentMusicInfo.id && !result.isFromCache) void saveMusicUrl(result.musicInfo, result.quality, result.url, playedSource)
        void saveMusicUrl(currentMusicInfo, result.quality, result.url, playedSource)
        if (currentMusicInfo.id !== musicInfo.id) void saveMusicUrl(musicInfo, result.quality, result.url, playedSource)
        return { url: result.url, playedSource }
      }
    )
    onResolvedAudio?.(stream.playedSource)
    return stream.url
  } finally { selecting = false }
}

export const getPicUrl = async ({
  musicInfo,
  listId,
  isRefresh,
  allowToggleSource = true,
  onToggleSource = () => {},
}: {
  musicInfo: LX.Music.MusicInfoOnline
  listId?: string | null
  isRefresh: boolean
  allowToggleSource?: boolean
  onToggleSource?: (musicInfo?: LX.Music.MusicInfoOnline) => void
}): Promise<string> => {
  if (musicInfo.meta.picUrl && !isRefresh) return musicInfo.meta.picUrl
  return handleGetOnlinePicUrl({ musicInfo, onToggleSource, isRefresh, allowToggleSource }).then(
    ({ url, musicInfo: targetMusicInfo, isFromCache }) => {
      // picRequest = null
      if (listId) {
        musicInfo.meta.picUrl = url
        void updateListMusics([{ id: listId, musicInfo }])
      }
      // savePic({ musicInfo, url, listId })
      return url
    }
  )
}
export const getLyricInfo = async ({
  musicInfo,
  isRefresh,
  allowToggleSource = true,
  onToggleSource = () => {},
}: {
  musicInfo: LX.Music.MusicInfoOnline
  isRefresh: boolean
  allowToggleSource?: boolean
  onToggleSource?: (musicInfo?: LX.Music.MusicInfoOnline) => void
}): Promise<LX.Player.LyricInfo> => {
  if (!isRefresh) {
    const lyricInfo = await getCachedLyricInfo(musicInfo)
    if (lyricInfo) return buildLyricInfo(lyricInfo)
  }

  if (settingState.setting['player.lyrics.multiPlatform']) {
    const best = await bestPlatformLyric(musicInfo, isRefresh)
    if (best) { void saveLyric(musicInfo, best); return buildLyricInfo(best) }
  }

  // lrcRequest = music[musicInfo.source].getLyric(musicInfo)
  return handleGetOnlineLyricInfo({ musicInfo, onToggleSource, isRefresh, allowToggleSource }).then(
    async ({ lyricInfo, musicInfo: targetMusicInfo, isFromCache }) => {
      // lrcRequest = null
      if (isFromCache) return buildLyricInfo(lyricInfo)
      if (targetMusicInfo.id == musicInfo.id) void saveLyric(musicInfo, lyricInfo)
      else void saveLyric(targetMusicInfo, lyricInfo)

      return buildLyricInfo(lyricInfo)
    }
  )
}
