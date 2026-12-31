import { NativeModules, Platform } from 'react-native'
import { getLyricOffset, subscribeLrcDocument, type Line } from '@/plugins/lyric'
import { getPosition } from '@/plugins/player'
import playerState from '@/store/player/state'
import settingState from '@/store/setting/state'
import { lyricTokens, matchTimedLyric, parseTimedLyrics } from '@/screens/PlayDetail/lyricStyles'

function wordRanges(words: ReturnType<typeof lyricTokens>) {
  let offset = 0
  return words.map(word => {
    const c0 = offset
    offset += word.text.length
    return { c0, c1: offset, t: word.start / 1000, d: (word.end - word.start) / 1000 }
  })
}

export function nativeImmersiveTrack(music: LX.Player.MusicInfo, lines: Line[], durationMs: number,
  showTranslation: boolean, offsetMs: number) {
  const timed = parseTimedLyrics(music.lxlrc)
  const rows = lines.map((line, index) => {
    const end = lines[index + 1]?.time ?? Math.max(line.time + 5000, durationMs)
    const match = matchTimedLyric(line.text, line.time, timed)
    const words = lyricTokens(line.text, line.time, end, match ? [match] : [])
    return { text: words.map(word => word.text).join('') || line.text, time: line.time,
      extra: line.extendedLyrics ?? [], words, sourceWords: match?.tokens, end }
  })
  const revision = Array.from(music.id || 'idle').reduce((value, ch) => (Math.imul(value, 31) + ch.charCodeAt(0)) >>> 0, 0)
  const artworkRef = music.pic ? `https://appassets.androidplatform.net/music-wallpaper-media/artwork/${revision}` : null
  return {
    id: music.id, title: music.name, artist: music.singer, artwork: music.pic ?? '', revision,
    lines: rows.map(({ text, time, extra, words }) => ({ text, time, extra, words })),
    outputLyricTiming: { offsetMs, words: rows.map(line => line.sourceWords ? wordRanges(line.sourceWords) : []) },
    external: {
      trackRevision: revision, title: music.name, artist: music.singer, album: music.album, artworkRef,
      lyricLines: rows.map(line => ({
        t: line.time / 1000, duration: (line.end - line.time) / 1000,
        text: line.text, translation: showTranslation ? line.extra[0] : undefined,
        words: wordRanges(line.words),
      })),
    },
  }
}

let started = false

/** The player owns the native timing and lyric feed even with no immersive View attached. */
export default function initImmersiveSession() {
  const native = NativeModules.NativeImmersiveLyrics
  if (started || Platform.OS !== 'android' || !native) return
  started = true

  let document = { lines: [] as Line[], lyricText: '' }
  let trackPending = false
  let lastDuration = -1
  let playbackSample = 0
  const syncPlayback = (position = playerState.progress.nowPlayTime) => {
    playbackSample++
    const duration = playerState.progress.maxPlayTime
    native.updatePlayback(position * 1000, duration * 1000, settingState.setting['player.playbackRate'], playerState.isPlay)
  }

  const queueTrack = () => {
    if (trackPending) return
    trackPending = true
    void Promise.resolve().then(() => {
      trackPending = false
      const music = playerState.musicInfo
      const lines = music.id && document.lyricText === (music.lrc ?? '') ? document.lines : []
      lastDuration = playerState.progress.maxPlayTime
      native.updateTrack(JSON.stringify(nativeImmersiveTrack(music, lines, lastDuration * 1000,
        settingState.setting['player.isShowLyricTranslation'], getLyricOffset())))
      syncPlayback()
    })
  }

  subscribeLrcDocument(value => { document = value; queueTrack() })
  global.state_event.on('playerMusicInfoChanged', queueTrack)
  global.state_event.on('playProgressChanged', () => {
    if (playerState.progress.maxPlayTime !== lastDuration) queueTrack()
    else syncPlayback()
  })
  global.state_event.on('playStateChanged', () => {
    const id = playerState.musicInfo.id
    const playing = playerState.isPlay
    const sample = ++playbackSample
    const current = () => sample === playbackSample && id === playerState.musicInfo.id && playing === playerState.isPlay
    void getPosition().then(position => {
      if (current()) syncPlayback(Number.isFinite(position) ? position : undefined)
    }).catch(() => { if (current()) syncPlayback() })
  })
  global.state_event.on('configUpdated', keys => {
    if (keys.includes('player.isShowLyricTranslation')) queueTrack()
    if (keys.includes('player.playbackRate')) syncPlayback()
  })
}
