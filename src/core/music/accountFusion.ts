import { cachedAccountPlayback, connectedPlaybackAccounts, resolveAccountPlayback } from './accountPlayback'
import { firstPlayback } from './fastPlayback'
import { getOtherSource, getPlayQuality } from './utils'

type Result = { musicInfo: LX.Music.MusicInfoOnline, url: string }

export class AccountFusionError extends Error {}

export async function resolveAccountFusion(
  music: LX.Music.MusicInfoOnline,
  quality: LX.Quality,
  refresh: boolean,
  allowSwitch: boolean,
): Promise<Result> {
  const accounts = await connectedPlaybackAccounts()
  if (!accounts.size) throw new AccountFusionError('请先登录网易云、QQ 音乐或酷狗账号')

  const play = async (track: LX.Music.MusicInfoOnline, selectedQuality: LX.Quality): Promise<Result | null> => {
    const cached = await cachedAccountPlayback(track, selectedQuality, refresh)
    const url = cached ?? await resolveAccountPlayback(track, selectedQuality, allowSwitch)
    return url ? { musicInfo: track, url } : null
  }

  if (accounts.has(music.source)) {
    const result = await play(music, quality)
    if (result) return result
    throw new AccountFusionError('未取得完整播放地址，请确认账号登录和曲目播放权限')
  }
  if (!allowSwitch) throw new AccountFusionError('当前平台尚未登录，可登录账号或开启自动选源')

  const matches = await getOtherSource(music, refresh, true)
  const candidates = new Map<LX.OnlineSource, LX.Music.MusicInfoOnline>()
  for (const match of matches) {
    if (accounts.has(match.source) && !candidates.has(match.source)) candidates.set(match.source, match)
  }
  const [primary, ...backup] = candidates.values()
  if (!primary) throw new AccountFusionError('已登录的平台没有匹配的歌曲版本')

  const tryMatch = (track: LX.Music.MusicInfoOnline) => play(track, getPlayQuality(quality, track)).catch(() => null)
  const result = backup.length ? await firstPlayback(
    () => tryMatch(primary),
    async () => {
      for (const track of backup) {
        const match = await tryMatch(track)
        if (match) return match
      }
      throw new Error('已登录的备用账号没有取得播放地址')
    },
  ).catch(() => null) : await tryMatch(primary)
  if (!result) throw new AccountFusionError('匹配歌曲未获得完整播放权限')
  return result
}
