import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, type ComponentRef } from 'react'
import { findNodeHandle, requireNativeComponent, StyleSheet, UIManager, useWindowDimensions, type NativeSyntheticEvent, type ViewProps } from 'react-native'
import { subscribeAudioSpectrum } from '@/components/echo/useAudioSpectrum'
import { getLyricOffset, useLrcSet } from '@/plugins/lyric'
import { type MiniPlayerPlayback } from '@/plugins/miniplayer/playback'
import { usePlayerMusicInfo, useProgress } from '@/store/player/hook'
import { useSettingValue } from '@/store/setting/hook'
import { parseTimedLyrics, type LyricPalette } from './lyricStyles'
import { type ExternalEffect, FOLIA_BACKGROUNDS, foliaEmbedUrl } from './immersiveEffects'
import { visualNumber } from './visualEffects'
import { externalPlugin } from '@/plugins/features/ids'
import { useSceneEffectsReady } from '@/components/common/SceneEffects'

type EffectState = NativeSyntheticEvent<{ state: 'ready' | 'fault', detail: string }>
const NativeEffect = requireNativeComponent<ViewProps & {
  scene: string, pluginId: string, snapshot: string, artwork?: string, active: boolean, reduced: boolean, externalBackground: boolean, onEffectState: (event: EffectState) => void,
}>('ImmersiveEffectsView')

const revision = (value: string) => Array.from(value).reduce((hash, char) => (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0, 0)

export type ExternalLyricEffectHandle = { pointer: (phase: 'start' | 'move' | 'end' | 'cancel', x: number, y: number) => void }

export default forwardRef<ExternalLyricEffectHandle, {
  effect: ExternalEffect, palette: LyricPalette, active: boolean, playing: boolean, reduced: boolean, screensaver?: boolean, playback?: MiniPlayerPlayback, onState: (event: EffectState) => void,
}>(function ExternalLyricEffect({ effect, palette, active, playing, reduced, screensaver = false, playback, onState }, ref) {
  const ready = useSceneEffectsReady()
  const view = useRef<ComponentRef<typeof NativeEffect>>(null)
  useImperativeHandle(ref, () => ({ pointer: (phase, x, y) => {
    const node = findNodeHandle(view.current)
    if (node != null) UIManager.dispatchViewManagerCommand(node, UIManager.getViewManagerConfig('ImmersiveEffectsView').Commands.pointer, [phase, x, y])
  } }), [])
  const music = usePlayerMusicInfo()
  const progress = useProgress()
  const positionMs = playback?.positionMs ?? progress.nowPlayTime * 1000
  const durationMs = playback?.durationMs || progress.maxPlayTime * 1000
  const lines = useLrcSet()
  const { fontScale } = useWindowDimensions()
  const configuredFont = useSettingValue('playDetail.vertical.style.lrcFontSize')
  const playbackRate = useSettingValue('player.playbackRate')
  const showTranslation = useSettingValue('player.isShowLyricTranslation')
  const background = useSettingValue('ui.immersiveFoliaBackground')
  const backgroundUrl = foliaEmbedUrl(useSettingValue('ui.immersiveFoliaBackgroundUrl'))
  const trackRevision = useMemo(() => revision(music.id || 'idle'), [music.id])
  const artworkRef = useMemo(() => music.pic
    ? `https://appassets.androidplatform.net/music-wallpaper-media/artwork/${revision(`${trackRevision}\n${music.pic}`)}`
    : null, [trackRevision, music.pic])
  const timeline = useMemo(() => {
    const timed = parseTimedLyrics(music.lxlrc)
    const byTime = new Map(timed.map(line => [line.time, line]))
    return lines.slice(0, 2000).map((line, index) => {
      const end = lines[index + 1]?.time ?? Math.max(line.time + 2000, durationMs)
      const source = byTime.get(line.time)
      let offset = 0
      const words = source?.text === line.text ? source.tokens.slice(0, 120).map(word => {
        const c0 = offset
        offset += word.text.length
        return { c0, c1: offset, t: word.start / 1000, d: (word.end - word.start) / 1000 }
      }) : undefined
      return { t: line.time / 1000, duration: (end - line.time) / 1000, text: line.text.slice(0, 512), translation: showTranslation ? line.extendedLyrics?.[0]?.slice(0, 512) : undefined, words }
    })
  }, [lines, music.lxlrc, durationMs, showTranslation])
  const snapshot = JSON.stringify({
    trackRevision, title: music.name, artist: music.singer, album: music.album,
    playbackState: playing ? 'playing' : 'paused', positionMs, playbackRate,
    lyricPositionMs: positionMs + getLyricOffset(), durationMs,
    palette: [palette.gold, palette.background, palette.muted, palette.text],
    artworkRef,
    lyricLines: timeline, effect: effect.mode, screensaver,
    folia: { mode: effect.mode, background: FOLIA_BACKGROUNDS.some(([id]) => id === background) ? background : 'common', backgroundUrl,
      fontScale: configuredFont / 200 * fontScale, quality: 'balanced', showLyrics: true },
  })

  useEffect(() => {
    if (!ready || !active || !playing || reduced) return
    return subscribeAudioSpectrum(({ bins, silent }) => {
      const node = findNodeHandle(view.current)
      if (node == null) return
      const levels = Array.from({ length: 24 }, (_, index) => {
        const start = Math.floor(index * bins.length / 24), end = Math.floor((index + 1) * bins.length / 24)
        let sum = 0
        for (let j = start; j < end; j++) sum += visualNumber(bins[j], 0, 0, 1)
        return silent ? 0 : sum / Math.max(1, end - start)
      })
      UIManager.dispatchViewManagerCommand(node, UIManager.getViewManagerConfig('ImmersiveEffectsView').Commands.spectrum, [JSON.stringify({ trackRevision, levels })])
    }, () => {}, screensaver)
  }, [ready, active, playing, reduced, screensaver, trackRevision])

  return ready ? <NativeEffect ref={view} pluginId={externalPlugin(effect.engine, effect.mode)} pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants"
    scene={effect.engine} artwork={music.pic ?? undefined} active={active && playing} reduced={reduced}
    externalBackground={effect.engine === 'folia' && background === 'url' && !!backgroundUrl} snapshot={snapshot} onEffectState={onState}
    style={StyleSheet.absoluteFill} /> : null
})
