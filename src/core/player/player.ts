import { skipRecommendation } from '@/core/recommendations'
import { AppState } from 'react-native'
import {
  isInitialized,
  initial as playerInitial,
  isEmpty,
  isTempId,
  setPause,
  setPlay,
  getPosition,
  setResource,
  setStop, initTrackInfo,
} from '@/plugins/player'
import { getCurrentTrack } from '@/plugins/player/playList'
import { setStatusText } from '@/core/player/playStatus'
import playerState from '@/store/player/state'
import settingState from '@/store/setting/state'
import { getList, setPlayMusicInfo, setMusicInfo, setPlayListId } from '@/core/player/playInfo'
import { clearPlayedList, addPlayedList, removePlayedList } from '@/core/player/playedList'
import { clearTempPlayeList, removeTempPlayList } from '@/core/player/tempPlayList'
import { getMusicUrl, getPicPath, getLyricInfo } from '@/core/music'
import { SubsonicAccountError } from '@/core/subsonic'
import { QishuiAuthError } from '@/core/qishui'
import { requestMsg } from '@/utils/message'
import { getRandom } from '@/utils/common'
import { filterList } from './utils'
import BackgroundTimer from 'react-native-background-timer'
import {
  checkIgnoringBatteryOptimization,
  checkNotificationPermission,
  debounceBackgroundTimer,
  tipDialog,
} from '@/utils/tools'
import { LIST_IDS } from '@/config/constant'
import { addListMusics, removeListMusics } from '@/core/list'
import { addDislikeInfo, hasDislike } from '@/core/dislikeList'
import { savePlaybackCheckpoint, setPlaybackIntent, wantsPlayback } from './checkpoint'
import { findOfflineAudio, isDeviceTrack, isNetworkConnected, isShortStream, offlineAudioSource, rememberStream } from './offlineAudio'
import type { PlayedAudioSource } from '@/plugins/player/audioOutput'
import { setNowPlayTime, setProgress } from './progress'
import { activeQishuiRadio, nextQishuiRadioTrack, peekQishuiRadioTrack } from './qishuiRadio'
import { AccountFusionError } from '@/core/music/accountFusion'
import { AccountPlaybackError } from '@/core/music/accountPlayback'
import { applyLocalLyricOffset, getLocalLyricOptions } from '@/core/music/localLyricOptions'
import { getOnlineOtherSourceMusicUrl, getOtherSource } from '@/core/music/utils'
import { isRetiredMusicFreeTrack } from '@/utils/music'
import { YouTubeAudioUnavailable } from '@/core/youtubeAudio'

// import { checkMusicFileAvailable } from '@renderer/utils/music'

let urlRevision = 0
let failedTrack: LX.Player.PlayMusic | null = null
let startingTrack = false

export const hasPlaybackFailure = () => failedTrack != null && failedTrack === playerState.playMusicInfo.musicInfo

const cancelUrl = (reason: string) => {
  urlRevision++
  console.log('[LX media] URL revision', reason, urlRevision)
  global.lx.gettingUrlId = ''
}

export const failPlayback = (message: string) => {
  failedTrack = playerState.playMusicInfo.musicInfo
  startingTrack = false
  global.lx.playerError = true
  cancelUrl('failure')
  setPlaybackIntent(false)
  savePlaybackCheckpoint()
  void setPause().catch(() => {})
  global.app_event.error()
  setStatusText(message)
}

const playbackFailureMessage = (track: LX.Player.PlayMusic, error: unknown, connected: boolean) => {
  if (isDeviceTrack(track) || ('progress' in track && track.isComplate)) return '本地音频无法读取，请检查 U 盘或文件后重试'
  const music = 'progress' in track ? track.metadata.musicInfo : track
  if (isRetiredMusicFreeTrack(music)) return 'MusicFree 音源已停用'
  if (!connected) return '网络已断开，联网后可重试原曲'
  if (error instanceof AccountPlaybackError || error instanceof AccountFusionError) return error.message
  if (error instanceof QishuiAuthError) return error.needsLogin ? '汽水授权已失效，请重新登录后重试' : '汽水暂时拒绝播放，可重试原曲'
  if (error instanceof SubsonicAccountError) return '请检查 NAS 曲库账号或服务器地址后重试'
  if (error instanceof YouTubeAudioUnavailable) return 'YouTube 原音频暂不可用，也未找到可匹配音源，请稍后重试'
  const reason = error instanceof Error ? error.message : undefined
  if (reason === requestMsg.tooManyRequests) return '请求过于频繁，请稍后重试原曲'
  if (reason === 'source init failed') return '音源初始化失败，请在音源管理重新启用或切换音源'
  if (reason === 'source-empty-url') return '音源未返回播放地址，可切换音源或重试原曲'
  if (reason === 'source-invalid-url') return '音源返回的播放地址无效，可切换音源或重试原曲'
  if (reason === 'source-timeout') return '音源响应超时，可重试原曲'
  if (reason === 'short-stream') return '当前地址只有试听片段，可切换音源后重试'
  if (music.source === 'local' && music.meta.platformTrack?.provider === 'spotify') return 'Spotify 歌曲暂无可用匹配音源，可重试原曲'
  return music.source === 'tx' ? 'QQ 音乐暂时无法播放，可检查账号或重试原曲' : '当前音源无法播放，可重试原曲'
}

export const setMusicUrl = (track: LX.Player.PlayMusic, isRefresh = false, offlineUrl?: string, excludedUrl?: string) => {
  if (track !== playerState.playMusicInfo.musicInfo || !wantsPlayback()) return
  if (global.lx.gettingUrlId && !isRefresh) return
  const revision = ++urlRevision
  const current = () => revision === urlRevision && track === playerState.playMusicInfo.musicInfo && wantsPlayback() && !global.lx.isPlayedStop
  global.lx.gettingUrlId = track.id
  setStatusText(global.i18n.t('player__getting_url'))
  let connected = true
  let timer: number | undefined
  const offlineStream = (url: string) => ({ url, playedSource: offlineAudioSource(track, url) })
  const resolve = async (): Promise<{ url: string, playedSource?: PlayedAudioSource }> => {
    if (offlineUrl) return offlineStream(offlineUrl)
    const local = isDeviceTrack(track) || ('progress' in track && track.isComplate)
    connected = local || await isNetworkConnected()
    if (local || !connected) {
      const url = await findOfflineAudio(track, excludedUrl)
      if (url && !isShortStream(track, url)) return offlineStream(url)
      throw new Error(local ? 'local-file-unavailable' : 'offline')
    }

    const music = 'progress' in track ? track.metadata.musicInfo : track
    const alternate = music.meta.toggleMusicInfo
    if (alternate) {
      const stream = await resolveTrackUrl({ musicInfo: alternate, isRefresh, allowToggleSource: false }).catch(() => null)
      if (stream?.url && !isShortStream(track, stream.url)) return stream
    }
    const options = {
      musicInfo: track,
      isRefresh,
      excludedUrl,
      onToggleSource() {
        if (current()) setStatusText(global.i18n.t('toggle_source_try'))
      },
    }
    const stream = await resolveTrackUrl(options)
    if (!isShortStream(track, stream.url)) return stream
    const fresh = isRefresh ? stream : await resolveTrackUrl({ ...options, isRefresh: true })
    if (!isShortStream(track, fresh.url)) return fresh
    if (settingState.setting['player.autoSource'] && music.source !== 'local' && current()) {
      const matches = await getOtherSource(music, false, true).catch(() => [])
      if (matches.length && current()) {
        const other = await getOnlineOtherSourceMusicUrl({
          musicInfos: [...matches], isRefresh: true, onToggleSource: options.onToggleSource,
          retryedSource: [music.source],
        }).catch(() => null)
        if (other && !isShortStream(track, other.url)) return other
      }
    }
    throw new Error('short-stream')
  }
  void Promise.race([
    resolve().then(stream => {
      if (typeof stream.url !== 'string' || !stream.url.trim()) throw new Error('source-empty-url')
      return stream
    }),
    new Promise<never>((_, reject) => {
      const music = 'progress' in track ? track.metadata.musicInfo : track
      timer = BackgroundTimer.setTimeout(() => { reject(new Error('source-timeout')) },
        music.source === 'local' && music.meta.platformTrack ? (music.meta.platformTrack.provider === 'spotify' ? 60000 : 40000) : 25000)
    }),
  ]).catch(async error => {
    if (!current()) return null
    console.warn('[LX media] URL resolution failed', error instanceof Error ? error.message : String(error))
    const offline = await findOfflineAudio(track, excludedUrl).catch(() => null)
    if (offline && !isShortStream(track, offline)) return offlineStream(offline)
    connected = await isNetworkConnected()
    if (current()) {
      const message = playbackFailureMessage(track, error, connected)
      failPlayback(message)
      if (connected && AppState.currentState === 'active' && error instanceof AccountPlaybackError && error.restricted) {
        void tipDialog({ title: '播放受限', message }).catch(() => {})
      }
    }
    return null
  }).then(stream => {
    if (!stream || !current()) return
    rememberStream(track, stream.url, stream.playedSource)
    global.app_event.playerLoadstart()
    setResource(track, stream.url, playerState.progress.nowPlayTime, stream.playedSource)
  }).finally(() => {
    if (timer != null) BackgroundTimer.clearTimeout(timer)
    if (revision === urlRevision) global.lx.gettingUrlId = ''
  })
}

async function resolveTrackUrl(options: Parameters<typeof getMusicUrl>[0]) {
  let playedSource: PlayedAudioSource | undefined
  const url = await getMusicUrl({ ...options, onResolvedAudio: source => { playedSource = source } })
  return { url, playedSource }
}

let lyricRequest = 0
let lastLyrics: { id: string, info: LX.Player.LyricInfo } | undefined

function publishTrackLyrics(info: LX.Player.LyricInfo, offset: number) {
  setMusicInfo({
    lrc: applyLocalLyricOffset(info.lyric, offset),
    tlrc: info.tlyric ?? null,
    lxlrc: info.lxlyric ?? null,
    rlrc: info.rlyric ?? null,
    rawlrc: info.rawlrcInfo.lyric,
  })
  global.app_event.lyricUpdated()
}

export function updateTrackLyricOffset(track: LX.Player.PlayMusic, offset: number) {
  if (playerState.playMusicInfo.musicInfo?.id !== track.id) return
  if (lastLyrics?.id === track.id) publishTrackLyrics(lastLyrics.info, offset)
  else void loadTrackLyrics(track)
}

export async function loadTrackLyrics(musicInfo: LX.Player.PlayMusic) {
  const request = ++lyricRequest
  const isCurrent = () => request === lyricRequest && musicInfo.id === playerState.playMusicInfo.musicInfo?.id
  try {
    const lyricInfo = await getLyricInfo({ musicInfo })
    const { offset } = await getLocalLyricOptions(musicInfo.id)
    if (!isCurrent()) return
    lastLyrics = { id: musicInfo.id, info: lyricInfo }
    publishTrackLyrics(lyricInfo, offset)
  } catch (error) {
    console.log(error)
    if (isCurrent() && !wantsPlayback() && !hasPlaybackFailure()) setStatusText(global.i18n.t('lyric__load_error'))
  }
}

// 恢复上次播放的状态
const handleRestorePlay = async (restorePlayInfo: LX.Player.SavedPlayInfo) => {
  const musicInfo = playerState.playMusicInfo.musicInfo
  if (!musicInfo) return

  setProgress(settingState.setting['player.isSavePlayTime'] ? restorePlayInfo.time : 0, restorePlayInfo.maxTime)

  const playMusicInfo = playerState.playMusicInfo

  await initTrackInfo(musicInfo, playerState.musicInfo).catch(() => {})

  void getPicPath({ musicInfo, listId: playMusicInfo.listId }).then((url: string) => {
    if (
      musicInfo.id != playerState.playMusicInfo.musicInfo?.id ||
      playerState.musicInfo.pic == url ||
      playerState.loadErrorPicUrl == url
    )
      return
    setMusicInfo({ pic: url })
    global.app_event.picUpdated()
  })

  void loadTrackLyrics(musicInfo)

  if (settingState.setting['player.togglePlayMethod'] == 'random' && !playMusicInfo.isTempPlay)
    addPlayedList(playMusicInfo as LX.Player.PlayMusicInfo)
}

const debouncePlay = debounceBackgroundTimer((musicInfo: LX.Player.PlayMusic, offlineUrl?: string) => {
  if (musicInfo !== playerState.playMusicInfo.musicInfo) return
  setMusicUrl(musicInfo, false, offlineUrl)

  void getPicPath({ musicInfo, listId: playerState.playMusicInfo.listId }).then((url: string) => {
    if (
      musicInfo.id != playerState.playMusicInfo.musicInfo?.id ||
      playerState.musicInfo.pic == url ||
      playerState.loadErrorPicUrl == url
    )
      return
    setMusicInfo({ pic: url })
    global.app_event.picUpdated()
  })

  void loadTrackLyrics(musicInfo)
}, 200)

// 处理音乐播放
export const handlePlay = async (offlineUrl?: string) => {
  if (!isInitialized()) {
    await checkNotificationPermission()
    void checkIgnoringBatteryOptimization()
    await playerInitial({
      volume: settingState.setting['player.volume'],
      playRate: settingState.setting['player.playbackRate'],
      cacheSize: settingState.setting['player.cacheSize']
        ? parseInt(settingState.setting['player.cacheSize'])
        : 0,
      isHandleAudioFocus: settingState.setting['player.isHandleAudioFocus'],
      isEnableAudioOffload: settingState.setting['player.isEnableAudioOffload'],
    })
  }

  global.lx.playerError = false
  global.lx.isPlayedStop &&= false
  resetRandomNextMusicInfo()

  if (global.lx.restorePlayInfo) {
    const checkpoint = global.lx.restorePlayInfo
    global.lx.restorePlayInfo = null
    setPlaybackIntent(false)
    await handleRestorePlay(checkpoint)
    return
  }

  const playMusicInfo = playerState.playMusicInfo
  const musicInfo = playMusicInfo.musicInfo

  if (!musicInfo) return
  const startRevision = urlRevision
  setPlaybackIntent(true)
  startingTrack = true
  if (startRevision !== urlRevision || musicInfo !== playerState.playMusicInfo.musicInfo) return

  failedTrack = null
  startingTrack = true
  setPlaybackIntent(true)
  savePlaybackCheckpoint()
  cancelUrl('track start')
  await setPause()
  if (musicInfo !== playerState.playMusicInfo.musicInfo) return
  global.app_event.pause()

  if (settingState.setting['player.togglePlayMethod'] == 'random' && !playMusicInfo.isTempPlay)
    addPlayedList(playMusicInfo as LX.Player.PlayMusicInfo)

  debouncePlay(musicInfo, offlineUrl)
}

/**
 * 播放列表内歌曲
 * @param listId 列表id
 * @param index 播放的歌曲位置
 */
export const playList = async (listId: string, index: number) => {
  const prevListId = playerState.playInfo.playerListId
  setPlayListId(listId)
  setPlayMusicInfo(listId, getList(listId)[index])
  if (settingState.setting['player.isAutoCleanPlayedList'] || prevListId != listId)
    clearPlayedList()
  clearTempPlayeList()
  await handlePlay()
}

const handleToggleStop = async () => {
  await stop()
  setTimeout(() => {
    setPlayMusicInfo(null, null)
  })
}

const randomNextMusicInfo = {
  info: null as LX.Player.PlayMusicInfo | null,
  // index: -1,
}
export const resetRandomNextMusicInfo = () => {
  if (randomNextMusicInfo.info) {
    randomNextMusicInfo.info = null
    // randomNextMusicInfo.index = -1
  }
}

export const getNextPlayMusicInfo = async (): Promise<LX.Player.PlayMusicInfo | null> => {
  if (playerState.tempPlayList.length) {
    // 如果稍后播放列表存在歌曲则直接播放改列表的歌曲
    const playMusicInfo = playerState.tempPlayList[0]
    return playMusicInfo
  }

  if (playerState.playMusicInfo.musicInfo == null) return null

  const playMusicInfo = playerState.playMusicInfo
  const playInfo = playerState.playInfo
  // console.log(playInfo.playerListId)
  const currentListId = playInfo.playerListId
  if (!currentListId) return null
  const radio = activeQishuiRadio(currentListId)
  if (radio) {
    const track = peekQishuiRadioTrack(playInfo.playerPlayIndex)
    return track ? { musicInfo: track, listId: currentListId, isTempPlay: false } : null
  }
  if (randomNextMusicInfo.info) return randomNextMusicInfo.info
  const currentList = getList(currentListId)

  const playedList = playerState.playedList
  if (playedList.length) {
    // 移除已播放列表内不存在原列表的歌曲
    let currentId: string
    if (playMusicInfo.isTempPlay) {
      const musicInfo = currentList[playInfo.playerPlayIndex]
      if (musicInfo) currentId = musicInfo.id
    } else {
      currentId = playMusicInfo.musicInfo!.id
    }
    // 从已播放列表移除播放列表已删除的歌曲
    let index
    for (
      index = playedList.findIndex((m) => m.musicInfo.id === currentId) + 1;
      index < playedList.length;
      index++
    ) {
      const playMusicInfo = playedList[index]
      const currentId = playMusicInfo.musicInfo.id
      if (playMusicInfo.listId == currentListId && !currentList.some((m) => m.id === currentId)) {
        removePlayedList(index)
        continue
      }
      break
    }

    if (index < playedList.length) return playedList[index]
  }
  // const isCheckFile = findNum > 2 // 针对下载列表，如果超过两次都碰到无效歌曲，则过滤整个列表内的无效歌曲
  let { filteredList, playerIndex } = await filterList({
    // 过滤已播放歌曲
    listId: currentListId,
    list: currentList,
    playedList,
    playerMusicInfo: currentList[playInfo.playerPlayIndex],
    isNext: true,
  })

  if (!filteredList.length) return null
  // let currentIndex: number = filteredList.indexOf(currentList[playInfo.playerPlayIndex])
  if (playerIndex == -1 && filteredList.length) playerIndex = 0
  let nextIndex = playerIndex

  let togglePlayMethod = settingState.setting['player.togglePlayMethod']
  switch (togglePlayMethod) {
    case 'listLoop':
    case 'heartbeat':
      nextIndex = playerIndex === filteredList.length - 1 ? 0 : playerIndex + 1
      break
    case 'random':
      nextIndex = getRandom(0, filteredList.length)
      break
    case 'list':
      nextIndex = playerIndex === filteredList.length - 1 ? -1 : playerIndex + 1
      break
    case 'singleLoop':
      break
    default:
      return null
  }
  if (nextIndex < 0) return null

  const nextPlayMusicInfo = {
    musicInfo: filteredList[nextIndex],
    listId: currentListId,
    isTempPlay: false,
  }

  if (togglePlayMethod == 'random') {
    randomNextMusicInfo.info = nextPlayMusicInfo
    // randomNextMusicInfo.index = nextIndex
  }
  return nextPlayMusicInfo
}

const handlePlayNext = async (playMusicInfo: LX.Player.PlayMusicInfo, offlineUrl?: string) => {
  setPlayMusicInfo(playMusicInfo.listId, playMusicInfo.musicInfo, playMusicInfo.isTempPlay)
  await handlePlay(offlineUrl)
}
/**
 * 下一曲
 * @param isAutoToggle 是否自动切换
 * @returns
 */
export const playNext = async (isAutoToggle = false): Promise<void> => {
  const previous = playerState.playMusicInfo.musicInfo
  if (!isAutoToggle && previous) {
    const music = 'progress' in previous ? previous.metadata.musicInfo : previous
    void skipRecommendation(music, playerState.progress.nowPlayTime, playerState.progress.maxPlayTime).catch(() => {})
  }
  if (playerState.tempPlayList.length) {
    // 如果稍后播放列表存在歌曲则直接播放改列表的歌曲
    const playMusicInfo = playerState.tempPlayList[0]
    removeTempPlayList(0)
    await handlePlayNext(playMusicInfo)
    return
  }

  const playMusicInfo = playerState.playMusicInfo
  const playInfo = playerState.playInfo
  if (playMusicInfo.musicInfo == null) return handleToggleStop()

  // console.log(playInfo.playerListId)
  const currentListId = playInfo.playerListId
  if (!currentListId) return handleToggleStop()
  const radio = activeQishuiRadio(currentListId)
  if (radio) {
    try {
      const track = await nextQishuiRadioTrack(radio, playInfo.playerPlayIndex)
      if (activeQishuiRadio(playerState.playInfo.playerListId) !== radio || playerState.playMusicInfo !== playMusicInfo) return
      if (track) await handlePlayNext({ musicInfo: track, listId: currentListId, isTempPlay: false })
      else setStatusText(`${radio.label}暂时没有更多推荐`)
    } catch (error) {
      if (activeQishuiRadio(playerState.playInfo.playerListId) === radio && playerState.playMusicInfo === playMusicInfo) {
        setStatusText(error instanceof Error ? error.message : `${radio.label}加载失败，点击下一首重试`)
      }
    }
    return
  }
  const currentList = getList(currentListId)

  const playedList = playerState.playedList

  if (playedList.length) {
    // 移除已播放列表内不存在原列表的歌曲
    let currentId: string
    if (playMusicInfo.isTempPlay) {
      const musicInfo = currentList[playInfo.playerPlayIndex]
      if (musicInfo) currentId = musicInfo.id
    } else {
      currentId = playMusicInfo.musicInfo.id
    }
    // 从已播放列表移除播放列表已删除的歌曲
    let index
    for (
      index = playedList.findIndex((m) => m.musicInfo.id === currentId) + 1;
      index < playedList.length;
      index++
    ) {
      const playMusicInfo = playedList[index]
      const currentId = playMusicInfo.musicInfo.id
      if (playMusicInfo.listId == currentListId && !currentList.some((m) => m.id === currentId)) {
        removePlayedList(index)
        continue
      }
      break
    }

    if (index < playedList.length) {
      await handlePlayNext(playedList[index])
      return
    }
  }
  if (randomNextMusicInfo.info) {
    await handlePlayNext(randomNextMusicInfo.info)
    return
  }
  // const isCheckFile = findNum > 2 // 针对下载列表，如果超过两次都碰到无效歌曲，则过滤整个列表内的无效歌曲
  let { filteredList, playerIndex } = await filterList({
    // 过滤已播放歌曲
    listId: currentListId,
    list: currentList,
    playedList,
    playerMusicInfo: currentList[playInfo.playerPlayIndex],
    isNext: true,
  })

  if (!filteredList.length) return handleToggleStop()
  // let currentIndex: number = filteredList.indexOf(currentList[playInfo.playerPlayIndex])
  if (playerIndex == -1 && filteredList.length) playerIndex = 0
  let nextIndex = playerIndex

  let togglePlayMethod = settingState.setting['player.togglePlayMethod']
  if (!isAutoToggle) {
    switch (togglePlayMethod) {
      case 'list':
      case 'singleLoop':
      case 'none':
      case 'heartbeat':
        togglePlayMethod = 'listLoop' as any
    }
  }
  switch (togglePlayMethod) {
    case 'listLoop':
    case 'heartbeat':
      nextIndex = playerIndex === filteredList.length - 1 ? 0 : playerIndex + 1
      break
    case 'random':
      nextIndex = getRandom(0, filteredList.length)
      break
    case 'list':
      nextIndex = playerIndex === filteredList.length - 1 ? -1 : playerIndex + 1
      break
    case 'singleLoop':
      break
    default:
      nextIndex = -1
      return
  }
  if (nextIndex < 0) return

  await handlePlayNext({
    musicInfo: filteredList[nextIndex],
    listId: currentListId,
    isTempPlay: false,
  })
}

/**
 * 上一曲
 */
export const playPrev = async (isAutoToggle = false): Promise<void> => {
  const playMusicInfo = playerState.playMusicInfo
  if (playMusicInfo.musicInfo == null) return handleToggleStop()
  const playInfo = playerState.playInfo

  const currentListId = playInfo.playerListId
  if (!currentListId) return handleToggleStop()
  const currentList = getList(currentListId)
  if (activeQishuiRadio(currentListId)) {
    const track = currentList.slice(0, Math.max(0, playInfo.playerPlayIndex)).reverse().find(item => !hasDislike(item))
    if (track) await handlePlayNext({ musicInfo: track, listId: currentListId, isTempPlay: false })
    return
  }

  const playedList = playerState.playedList
  if (playedList.length) {
    let currentId: string
    if (playMusicInfo.isTempPlay) {
      const musicInfo = currentList[playInfo.playerPlayIndex]
      if (musicInfo) currentId = musicInfo.id
    } else {
      currentId = playMusicInfo.musicInfo.id
    }
    // 从已播放列表移除播放列表已删除的歌曲
    let index
    for (
      index = playedList.findIndex((m) => m.musicInfo.id === currentId) - 1;
      index > -1;
      index--
    ) {
      const playMusicInfo = playedList[index]
      const currentId = playMusicInfo.musicInfo.id
      if (playMusicInfo.listId == currentListId && !currentList.some((m) => m.id === currentId)) {
        removePlayedList(index)
        continue
      }
      break
    }

    if (index > -1) {
      await handlePlayNext(playedList[index])
      return
    }
  }

  // const isCheckFile = findNum > 2
  let { filteredList, playerIndex } = await filterList({
    // 过滤已播放歌曲
    listId: currentListId,
    list: currentList,
    playedList,
    playerMusicInfo: currentList[playInfo.playerPlayIndex],
    isNext: false,
  })
  if (!filteredList.length) return handleToggleStop()

  // let currentIndex = filteredList.indexOf(currentList[playInfo.playerPlayIndex])
  if (playerIndex == -1 && filteredList.length) playerIndex = 0
  let nextIndex = playerIndex
  if (!playMusicInfo.isTempPlay) {
    let togglePlayMethod = settingState.setting['player.togglePlayMethod']
    if (!isAutoToggle) {
      switch (togglePlayMethod) {
        case 'list':
        case 'singleLoop':
        case 'none':
        case 'heartbeat':
          togglePlayMethod = 'listLoop' as any
      }
    }
    switch (togglePlayMethod) {
      case 'random':
        nextIndex = getRandom(0, filteredList.length)
        break
      case 'listLoop':
      case 'list':
      case 'heartbeat':
        nextIndex = playerIndex === 0 ? filteredList.length - 1 : playerIndex - 1
        break
      case 'singleLoop':
        break
      default:
        nextIndex = -1
        return
    }
    if (nextIndex < 0) return
  }

  await handlePlayNext({
    musicInfo: filteredList[nextIndex],
    listId: currentListId,
    isTempPlay: false,
  })
}

/**
 * 恢复播放
 */
export const playbackStarted = () => { startingTrack = false }

export const play = () => {
  const track = playerState.playMusicInfo.musicInfo
  if (!track) return
  setPlaybackIntent(true)
  void resumeTrack(track)
}

const getLoadedTrackId = async (track: LX.Player.PlayMusic) => {
  const loaded = await getCurrentTrack().catch(() => undefined)
  if (loaded?.musicId === track.id && typeof loaded.id === 'string' && !isTempId(loaded.id)) return loaded.id
}

const resumeTrack = async (track: LX.Player.PlayMusic) => {
  const retry = hasPlaybackFailure()
  failedTrack = null
  global.lx.playerError = false
  global.lx.isPlayedStop = false
  setPlaybackIntent(true)
  savePlaybackCheckpoint()
  // Track-change events can lag behind the native player during a quick pause/resume.
  if (!retry) {
    const revision = urlRevision
    const current = () => revision === urlRevision && wantsPlayback() && track === playerState.playMusicInfo.musicInfo
    const alreadyLoaded = !isTempId() && !startingTrack
    const loadedId = alreadyLoaded ? undefined : await getLoadedTrackId(track)
    if (!current()) return
    if (alreadyLoaded || loadedId) {
      if (loadedId) global.lx.playerTrackId = loadedId
      startingTrack = false
      global.app_event.playerLoadstart()
      await setPlay().catch(() => {
        if (current()) global.app_event.playerError('playback-prepare')
      })
      return
    }
  }
  startingTrack = true
  setMusicUrl(track, retry)
}

export const pause = async () => {
  const track = playerState.playMusicInfo.musicInfo
  setPlaybackIntent(false)
  cancelUrl('pause')
  savePlaybackCheckpoint()
  await setPause()
  if (!track || ((startingTrack || isEmpty()) && !await getLoadedTrackId(track))) return
  const position = await getPosition().catch(() => 0)
  if (position > 0 && track === playerState.playMusicInfo.musicInfo && !wantsPlayback()) {
    setNowPlayTime(position)
    savePlaybackCheckpoint()
  }
}

export const stop = async () => {
  setPlaybackIntent(false)
  cancelUrl('stop')
  savePlaybackCheckpoint()
  await setStop()
  global.app_event.stop()
}

export const togglePlay = () => {
  if (playerState.isPlay || (startingTrack && wantsPlayback())) void pause()
  else play()
}

export const playAvailableOffline = async () => {
  const current = playerState.playMusicInfo
  const listId = playerState.playInfo.playerListId
  if (!listId || !current.musicInfo) return false
  const queue = getList(listId)
  const next = Math.max(0, playerState.playInfo.playerPlayIndex + 1)
  for (const track of [...queue.slice(next), ...queue.slice(0, next)]) {
    if (track.id === current.musicInfo.id || hasDislike(track)) continue
    const url = await findOfflineAudio(track).catch(() => null)
    if (playerState.playMusicInfo !== current || !hasPlaybackFailure()) return false
    if (!url) continue
    await handlePlayNext({ musicInfo: track, listId, isTempPlay: false }, url)
    return true
  }
  return false
}

/**
 * 收藏当前播放的歌曲
 */
export const collectMusic = () => {
  if (!playerState.playMusicInfo.musicInfo) return
  void addListMusics(
    LIST_IDS.LOVE,
    [
      'progress' in playerState.playMusicInfo.musicInfo
        ? playerState.playMusicInfo.musicInfo.metadata.musicInfo
        : playerState.playMusicInfo.musicInfo,
    ],
    settingState.setting['list.addMusicLocationType']
  )
}

/**
 * 取消收藏当前播放的歌曲
 */
export const uncollectMusic = () => {
  if (!playerState.playMusicInfo.musicInfo) return
  void removeListMusics(LIST_IDS.LOVE, [
    'progress' in playerState.playMusicInfo.musicInfo
      ? playerState.playMusicInfo.musicInfo.metadata.musicInfo.id
      : playerState.playMusicInfo.musicInfo.id,
  ])
}

/**
 * 不喜欢当前播放的歌曲
 */
export const dislikeMusic = async () => {
  if (!playerState.playMusicInfo.musicInfo) return
  const minfo =
    'progress' in playerState.playMusicInfo.musicInfo
      ? playerState.playMusicInfo.musicInfo.metadata.musicInfo
      : playerState.playMusicInfo.musicInfo
  await addDislikeInfo([{ name: minfo.name, singer: minfo.singer }])
  await playNext(true)
}
