import axios from 'axios'
import { NativeModules } from 'react-native'
import { stringMd5 } from 'react-native-quick-md5'
import { formatPlayTime } from '@/utils/common'

type Account = { server: string, user: string, password: string }
type Song = { id: string, title: string, artist?: string, album?: string, suffix?: string, duration?: number, coverArt?: string }
export type SubsonicPlaylist = { id: string, name: string, songCount?: number }
type Response = {
  status: string
  error?: { code: number }
  searchResult3?: { song?: Song[] }
  playlists?: { playlist?: SubsonicPlaylist[] }
  playlist?: SubsonicPlaylist & { entry?: Song[] }
}

let account: Account | null | undefined
export class SubsonicAccountError extends Error {}
const accountId = ({ server, user }: Account) => stringMd5(`${server}\n${user}`)
const accountStore = () => NativeModules.CryptoModule

async function getAccount() {
  if (account === undefined) {
    const saved = await accountStore().readSubsonicAccount() as string | null
    if (account === undefined) account = saved ? JSON.parse(saved) as Account : null
  }
  return account
}

function endpoint(auth: Account, action: string, params: Record<string, string | number> = {}) {
  const salt = `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`
  const fields = { u: auth.user, s: salt, t: stringMd5(auth.password + salt), v: '1.16.1', c: 'LX-Netease', ...params }
  const query = Object.entries(fields).map(([key, value]) => `${key}=${encodeURIComponent(String(value))}`).join('&')
  return `${auth.server}/rest/${action}.view?${query}`
}

async function request(auth: Account, action: string, params: Record<string, string | number> = {}) {
  let result: Response | undefined
  try {
    const { data } = await axios.get<{ 'subsonic-response'?: Response }>(endpoint(auth, action, { ...params, f: 'json' }), { timeout: 9000 })
    result = data?.['subsonic-response']
  } catch {
    throw new Error('无法连接 NAS 曲库，请检查网络和证书')
  }
  if (result?.status === 'ok') return result
  if (result?.error?.code === 40 || result?.error?.code === 41) throw new Error('NAS 曲库账号或密码有误')
  throw new Error('NAS 曲库没有返回有效数据')
}

export async function connectSubsonic(address: string, username: string, password: string) {
  const server = address.trim().replace(/\/+$/, '')
  const user = username.trim()
  if (!/^https:\/\/[^\s/?#@\\]+(?:\/[^\s?#\\]*)?$/i.test(server) || !user || !password) {
    throw new Error('请填写 HTTPS 服务器地址、账号和密码')
  }
  const next = { server, user, password }
  await request(next, 'ping')
  await accountStore().saveSubsonicAccount(JSON.stringify(next))
  account = next
}

export async function getSubsonicConnection() {
  const current = await getAccount()
  return current ? { server: current.server, user: current.user } : null
}

export async function disconnectSubsonic() {
  await accountStore().saveSubsonicAccount(null)
  account = null
}

async function requireAccount(expected?: string) {
  const current = await getAccount().catch(() => null)
  if (!current || (expected && accountId(current) !== expected)) throw new SubsonicAccountError('请先连接歌曲所属的 NAS 曲库')
  return current
}

function toMusic(song: Song, profile: string): LX.Music.MusicInfoLocal {
  return {
    source: 'local', id: `subsonic:${profile}:${song.id}`, name: song.title, singer: song.artist ?? '',
    interval: typeof song.duration === 'number' && Number.isFinite(song.duration) && song.duration > 0 ? formatPlayTime(song.duration) : null,
    meta: { filePath: '', ext: song.suffix ?? '', songId: song.id, albumName: song.album ?? '', subsonic: { accountId: profile, coverId: song.coverArt } },
  }
}

function parseSongs(value: Song[] | undefined, profile: string) {
  if (!value) return []
  if (!Array.isArray(value) || value.some(song => !song || typeof song.id !== 'string' || typeof song.title !== 'string')) throw new Error('服务器返回的曲目格式无效')
  return value.map(song => toMusic(song, profile))
}

export async function searchSubsonic(query: string, offset: number) {
  const current = await requireAccount()
  const result = await request(current, 'search3', { query, songCount: 30, songOffset: offset, artistCount: 0, albumCount: 0 })
  return parseSongs(result.searchResult3?.song, accountId(current))
}

export async function listSubsonicPlaylists() {
  const current = await requireAccount()
  const result = await request(current, 'getPlaylists')
  const lists = result.playlists?.playlist ?? []
  if (!Array.isArray(lists) || lists.some(list => !list || typeof list.id !== 'string' || typeof list.name !== 'string')) throw new Error('服务器返回的歌单格式无效')
  return { profile: accountId(current), lists }
}

export async function getSubsonicPlaylist(profile: string, playlist: SubsonicPlaylist) {
  const current = await requireAccount(profile)
  const { playlist: remote } = await request(current, 'getPlaylist', { id: playlist.id })
  if (!remote || remote.id !== playlist.id || typeof remote.name !== 'string') throw new Error('服务器没有返回该歌单')
  const tracks = parseSongs(remote.entry, profile)
  if (!Number.isInteger(remote.songCount) || tracks.length !== remote.songCount) throw new Error('歌单曲目未拉取完整，已保留本地副本')
  await requireAccount(profile)
  return { id: `userlist_subsonic_${profile}_${stringMd5(playlist.id)}`, name: remote.name, tracks }
}

export async function getSubsonicStream(music: LX.Music.MusicInfoLocal) {
  const current = await requireAccount(music.meta.subsonic?.accountId)
  return endpoint(current, 'stream', { id: music.meta.songId })
}

export async function getSubsonicCover(music: LX.Music.MusicInfoLocal) {
  const cover = music.meta.subsonic?.coverId
  if (!cover) return ''
  const current = await requireAccount(music.meta.subsonic?.accountId).catch(() => null)
  return current ? endpoint(current, 'getCoverArt', { id: cover, size: 600 }) : ''
}
