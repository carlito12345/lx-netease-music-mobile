import axios from 'axios'

export type LrcLibTrack = {
  id: number
  trackName: string
  artistName: string
  albumName?: string
  duration: number
  syncedLyrics: string
}

function isTimedTrack(value: unknown): value is LrcLibTrack {
  if (!value || typeof value !== 'object') return false
  const track = value as Partial<LrcLibTrack>
  return typeof track.id === 'number' && typeof track.trackName === 'string' && typeof track.artistName === 'string' &&
    typeof track.duration === 'number' && typeof track.syncedLyrics === 'string' && track.syncedLyrics.length <= 200000 &&
    /\[\d+:\d{2}(?:\.\d+)?\]/.test(track.syncedLyrics)
}

async function request(path: string, params: Record<string, string>): Promise<unknown> {
  const response = await axios.get<unknown>(`https://lrclib.net/api/${path}`, {
    params, timeout: 5500,
    headers: { 'User-Agent': 'LX-Netease-Music (https://github.com/carlito12345/lx-netease-music-mobile)' },
    validateStatus: status => status === 200 || status === 404,
  })
  return response.status === 404 ? null : response.data
}

export async function searchLrcLib(query: string): Promise<LrcLibTrack[]> {
  const result = await request('search', { q: query.trim() })
  return Array.isArray(result) ? result.filter(isTimedTrack).slice(0, 12) : []
}

export async function matchLrcLib(music: LX.Music.MusicInfo): Promise<LX.Music.LyricInfo | null> {
  const name = music.name.trim()
  const artist = music.singer?.trim()
  const parts = music.interval?.split(':') ?? []
  const duration = parts.reduce((seconds, part) => seconds * 60 + Number(part), 0)
  if (!name || !artist || /^(未知歌手|unknown(?: artist)?)$/i.test(artist) || !Number.isFinite(duration) || duration < 1 || duration > 3600) return null
  const match = await request('get', { track_name: name, artist_name: artist, duration: String(Math.round(duration)) })
  return isTimedTrack(match) && Math.abs(match.duration - duration) <= 2 ? { lyric: match.syncedLyrics, provider: 'lrclib' } : null
}
