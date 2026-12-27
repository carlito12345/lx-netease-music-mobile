import BackgroundTimer from 'react-native-background-timer'
import musicSdk, { searchMusic } from '@/utils/musicSdk'
import { getBoardsList, getListDetail } from '@/core/leaderboard'
import { getListMusics } from '@/core/list'
import { hasDislike } from '@/core/dislikeList'
import { openQishuiFeed } from '@/core/qishui'
import { isMusicSourceEnabled } from '@/core/music/sourceAvailability'
import { LIST_IDS } from '@/config/constant'
import { getPlayHistory } from '@/utils/data'
import { getData, saveData } from '@/plugins/storage'
import { toNewMusicInfo } from '@/utils'
import { platformSongTitle } from '@/utils/musicSdk/platformMatch'
import listState from '@/store/list/state'
import settingState from '@/store/setting/state'

type Music = LX.Music.MusicInfo
type Feedback = { skipped: Record<string, number>, hidden: Record<string, number>, shown: Record<string, number> }
export type Recommendation = { music: Music, reason: string }
const KEY = 'recommendation.feedback.v1'
const DAY = 86400000
const normalize = (value: string) => value.normalize('NFKC').toLowerCase().replace(/[\s、&,，.！!？?'"()（）-]/g, '')
export const recommendationSource = (music: Music) => music.source !== 'local' ? music.source
  : music.meta.platformTrack?.provider ?? (music.meta.qishui ? 'qishui' : '')
export const recommendationIdentity = (music: Music) => `song:${normalize(platformSongTitle(music.name, music.singer))}:${normalize(music.singer)}`
const online = (music: Music) => !!recommendationSource(music) && isMusicSourceEnabled(recommendationSource(music)) && !hasDislike(music)
let feedback: Promise<Feedback> | undefined
let writing = Promise.resolve()
const read = () => feedback ?? (feedback = getData<Feedback | null>(KEY).then(value => ({
  skipped: value?.skipped ?? {}, hidden: value?.hidden ?? {}, shown: value?.shown ?? {},
})))
const save = (value: Feedback) => {
  for (const field of ['skipped', 'hidden', 'shown'] as const) {
    value[field] = Object.fromEntries(Object.entries(value[field]).filter(([, at]) => Number.isFinite(at) && at > Date.now() - 31 * DAY)
      .sort((a, b) => b[1] - a[1]).slice(0, 500))
  }
  writing = writing.catch(() => {}).then(() => saveData(KEY, value))
  return writing
}
export async function skipRecommendation(music: Music, seconds: number, duration: number) {
  // Only an explicit early Next is negative feedback. Pausing, seeking and natural endings are not skips.
  if (!online(music) || seconds < 2 || seconds >= Math.min(20, duration > 0 ? duration * 0.15 : 20)) return
  const value = await read(); value.skipped[recommendationIdentity(music)] = Date.now(); await save(value)
}
export async function hideRecommendation(music: Music) {
  const value = await read(); value.hidden[recommendationIdentity(music)] = Date.now(); await save(value)
}
type Taste = { artists: Map<string, number>, recent: Set<string> }
export function recommendationTaste(likes: Music[], history: LX.Player.PlayHistoryItem[], now = Date.now()): Taste {
  const artists = new Map<string, number>(), recent = new Set<string>()
  const add = (music: Music, weight: number) => {
    for (const artist of music.singer.split(/[、,&，]/).map(value => normalize(value)).filter(Boolean)) artists.set(artist, (artists.get(artist) ?? 0) + weight)
  }
  for (const music of likes.slice(0, 500)) add(music, 3)
  for (const entry of history.slice(0, 300)) {
    const age = Math.max(0, now - entry.playedAt) / DAY
    if (age > 31) continue
    const ratio = entry.maxTime > 0 ? Math.min(1, entry.playTime / entry.maxTime) : 0.5
    add(entry.musicInfo, (ratio + 0.3) * Math.exp(-age / 10))
    if (age < 0.5) recent.add(recommendationIdentity(entry.musicInfo))
  }
  return { artists, recent }
}
export function rankRecommendations(pool: Music[], taste: Taste, state: Feedback, count = 24, random = Math.random, now = Date.now()): Recommendation[] {
  const seen = new Set<string>(), usedArtists = new Map<string, number>(), usedSources = new Map<string, number>()
  const candidates: Array<{ music: Music, artist: string, affinity: number, score: number, source: string }> = []
  for (const music of pool) {
    const key = recommendationIdentity(music)
    if (!music.name.trim() || !online(music) || seen.has(key) || state.hidden[key] > now - 31 * DAY || state.skipped[key] > now - DAY) continue
    seen.add(key)
    const artist = normalize(music.singer)
    const affinity = Math.max(0, ...music.singer.split(/[、,&，]/).map(value => taste.artists.get(normalize(value)) ?? 0))
    const score = Math.log1p(affinity) * 3 + random() * 2
      - (taste.recent.has(key) ? 5 : 0) - (state.shown[key] > now - 6 * 3600000 ? 9 : 0)
    candidates.push({ music, artist, affinity, score, source: recommendationSource(music) })
  }
  const result: Recommendation[] = []
  while (result.length < count && candidates.length) {
    const explore = result.length % 4 === 3 && candidates.some(item => item.affinity === 0)
    let best = -1, highest = -Infinity
    for (let index = 0; index < candidates.length; index++) {
      const item = candidates[index]
      if (explore && item.affinity > 0) continue
      const score = item.score - (usedArtists.get(item.artist) ?? 0) * 4 - (usedSources.get(item.source) ?? 0) * 1.4
      if (score > highest) { highest = score; best = index }
    }
    if (best < 0) break
    const item = candidates.splice(best, 1)[0], source = item.source
    result.push({ music: item.music, reason: item.affinity > 0 ? '常听歌手' : '发现新音乐' })
    usedArtists.set(item.artist, (usedArtists.get(item.artist) ?? 0) + 1)
    usedSources.set(source, (usedSources.get(source) ?? 0) + 1)
  }
  return result
}
async function bounded<T>(task: Promise<T>, milliseconds = 6500): Promise<T | undefined> {
  let timer: number | undefined
  try { return await Promise.race([task, new Promise<undefined>(resolve => { timer = BackgroundTimer.setTimeout(() => { resolve(undefined) }, milliseconds) })]) }
  catch { return undefined }
  finally { if (timer != null) BackgroundTimer.clearTimeout(timer) }
}
let catalog: { key: string, until: number, list: Music[] } | undefined
let pending: { key: string, task: Promise<Music[]> } | undefined
async function candidates(taste: Taste, history: LX.Player.PlayHistoryItem[], likes: Music[]) {
  const sources = musicSdk.sources.filter(source => isMusicSourceEnabled(source.id))
  const key = settingState.setting['common.disabledMusicSources'] + ':' + settingState.setting['common.apiSource']
  if (catalog?.key === key && catalog.until > Date.now()) return catalog.list
  if (pending?.key === key) return pending.task
  const task = (async () => {
    const artists = [...taste.artists].sort((a, b) => b[1] - a[1])
    const chosen = artists[Math.floor(Math.random() * Math.min(3, artists.length))]?.[0]
    const seed = chosen && [...likes, ...history.map(item => item.musicInfo)].find(music => music.singer.split(/[、,&，]/).some(artist => normalize(artist) === chosen))?.singer
    const tasks: Array<Promise<Music[] | undefined>> = sources.map(source => bounded((async () => {
      const boards = await getBoardsList(source.id as LX.OnlineSource)
      if (!boards?.length) return []
      const board = boards[Math.floor(Math.random() * Math.min(6, boards.length))]
      return (await getListDetail(board.id, 1)).list
    })()))
    if (seed) tasks.push(bounded(searchMusic({ name: '', singer: seed, source: 'local', limit: 20, timeoutMs: 4000 })
      .then(rows => rows.flatMap((row: any) => row.list ?? []).map((row: any) => toNewMusicInfo(row)) as Music[])))
    if (isMusicSourceEnabled('wy') && settingState.setting['common.wy_cookie']) tasks.push(bounded(musicSdk.wy.dailyRec.getList(settingState.setting['common.wy_cookie'])
      .then((data: any) => data.list.map((row: any) => toNewMusicInfo(row)))))
    if (isMusicSourceEnabled('qishui')) tasks.push(bounded(openQishuiFeed(null).then(load => load())))
    // Imported online account tracks remain eligible; USB, device files and NAS tracks do not enter the pool.
    tasks.push(bounded(Promise.all(listState.userList.slice(0, 8).map(list => getListMusics(list.id))).then(lists => lists.flat().filter(online).slice(0, 500))))
    const lists = await Promise.all(tasks)
    const list = lists.flatMap(rows => rows ?? []).filter(online)
    if (list.length) catalog = { key, until: Date.now() + 15 * 60000, list }
    return list
  })()
  pending = { key, task }
  try { return await task } finally { if (pending?.task === task) pending = undefined }
}
export async function getRecommendations(): Promise<Recommendation[]> {
  const [likes, history, state] = await Promise.all([getListMusics(LIST_IDS.LOVE), getPlayHistory(), read()])
  const taste = recommendationTaste(likes, history)
  const pool = await candidates(taste, history, likes)
  const result = rankRecommendations(pool, taste, state)
  if (!result.length) throw new Error('暂未获取到推荐歌曲，请检查网络与已启用的平台后重试')
  for (const { music } of result) state.shown[recommendationIdentity(music)] = Date.now()
  await save(state)
  return result
}
