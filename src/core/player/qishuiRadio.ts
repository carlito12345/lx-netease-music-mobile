import { LIST_IDS } from '@/config/constant'
import { hasDislike } from '@/core/dislikeList'
import { addListMusics, setTempList } from '@/core/list'
import { openQishuiFeed } from '@/core/qishui'
import listState from '@/store/list/state'
import playerState from '@/store/player/state'
import { getListMusicSync } from '@/utils/listManage'

type Radio = {
  id: string
  label: string
  load: () => Promise<LX.Music.MusicInfo[]>
  pending?: Promise<void>
}
let current: Radio | undefined
let startId = 0

export const activeQishuiRadio = (listId: string | null) =>
  listId === LIST_IDS.TEMP && current?.id === listState.tempListMeta.id ? current : undefined

const eligible = (tracks: LX.Music.MusicInfo[], known: Set<string>) => tracks.filter(track => {
  if (known.has(track.id) || hasDislike(track)) return false
  known.add(track.id)
  return true
})
const list = () => getListMusicSync(LIST_IDS.TEMP)
export const peekQishuiRadioTrack = (index: number) => list().slice(index + 1).find(track => !hasDislike(track))

export async function startQishuiRadioQueue(scene: number | null, active: () => boolean) {
  const id = ++startId
  const load = await openQishuiFeed(scene)
  return startRadioQueue('汽水', load, active, undefined, id)
}

export async function startRadioQueue(label: string, load: Radio['load'], active: () => boolean, initial?: LX.Music.MusicInfo[], id = ++startId) {
  const tracks = eligible(initial ?? await load(), new Set())
  if (startId !== id || !active()) return false
  if (!tracks.length) throw new Error(`${label}暂时没有返回可用的推荐歌曲`)
  const radio: Radio = { id: `${label === '汽水' ? 'qishui-radio' : 'personal-radio'}:${Date.now()}:${id}`, label, load }
  current = undefined
  await setTempList(radio.id, tracks)
  if (startId !== id || !active()) return false
  current = radio
  return true
}

export async function nextQishuiRadioTrack(radio: Radio, index: number) {
  const ready = peekQishuiRadioTrack(index)
  if (ready) return ready
  if (!radio.pending) {
    const anchor = list()[index]?.id
    radio.pending = (async () => {
      for (let attempt = 0; attempt < 2; attempt++) {
        const page = await radio.load()
        if (!page.length || activeQishuiRadio(playerState.playInfo.playerListId) !== radio
          || list()[index]?.id !== anchor) return
        const tracks = eligible(page, new Set(list().map(track => track.id)))
        if (tracks.length) {
          await addListMusics(LIST_IDS.TEMP, tracks, 'bottom')
          return
        }
      }
    })().finally(() => { radio.pending = undefined })
  }
  await radio.pending
  if (activeQishuiRadio(playerState.playInfo.playerListId) === radio) return peekQishuiRadioTrack(index)
}
