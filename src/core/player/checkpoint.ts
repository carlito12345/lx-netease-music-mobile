import { LIST_IDS } from '@/config/constant'
import listState from '@/store/list/state'
import playerState from '@/store/player/state'
import settingState from '@/store/setting/state'
import { savePlayInfo } from '@/utils/data'

let playing = false
export const wantsPlayback = () => playing
export const setPlaybackIntent = (value: boolean) => { playing = value }

export const savePlaybackCheckpoint = () => {
  const { listId, isTempPlay, musicInfo } = playerState.playMusicInfo
  if (!listId || isTempPlay || !musicInfo || playerState.playInfo.playIndex < 0) return
  void savePlayInfo({
    listId,
    musicId: musicInfo.id,
    index: playerState.playInfo.playIndex,
    time: settingState.setting['player.isSavePlayTime'] ? playerState.progress.nowPlayTime : 0,
    maxTime: playerState.progress.maxPlayTime,
    wasPlaying: playing,
    ...(listId === LIST_IDS.TEMP ? { tempMeta: listState.tempListMeta } : {}),
  })
}
