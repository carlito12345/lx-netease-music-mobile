import { useMemo } from 'react'
import { Platform, StyleSheet, requireNativeComponent, type ViewProps, type NativeSyntheticEvent } from 'react-native'
import { useNativePalette } from '@/components/common/NativeGallery'
import { pluginReady, pluginData } from './index'
import { type Recommendation } from '@/core/recommendations'
import { type VisualMode } from '@/screens/PlayDetail/visualEffects'
import { type LyricPalette, type LyricStyle, type RippleMaterial } from '@/screens/PlayDetail/lyricStyles'
import playerState from '@/store/player/state'
import { usePlayerMusicInfo } from '@/store/player/hook'
import { getListMusicSync } from '@/utils/listManage'
import { playList } from '@/core/player/player'
import { useSceneEffectsReady } from '@/components/common/SceneEffects'

const Visual = Platform.OS === 'android' ? requireNativeComponent<ViewProps & { configuration: string, active: boolean }>('LXNativeVisual') : null
const Wall = Platform.OS === 'android' ? requireNativeComponent<ViewProps & { configuration: string, items: string, selected: number, enabled: boolean, onAction: (event: NativeSyntheticEvent<{ action: string, index: number }>) => void }>('LXNativeCoverCarousel') : null

export function NativeVisualEffect(props: { mode: VisualMode, colors: [string, string], gain: number, glow: boolean, opacity: number, animate?: boolean, preview?: boolean, sample?: boolean }) {
  const palette = useNativePalette(), id = 'visual.' + props.mode, ready = useSceneEffectsReady()
  if (!Visual || props.mode === 'off' || !pluginReady(id)) return null
  const configuration = JSON.stringify({ ...palette, effect: props.mode, effectPlugin: id, showLyrics: false, fps: 20, motion: palette.motion, preview: !!props.preview,
    visual: { mode: props.mode, colors: props.colors, gain: props.gain, glow: props.glow, opacity: props.opacity } })
  return <Visual pointerEvents="none" style={StyleSheet.absoluteFill} configuration={configuration} active={ready && props.animate !== false} />
}
export function NativeAtmosphere(props: { palette: LyricPalette, style: LyricStyle, animate: boolean, pic?: string | null, material?: RippleMaterial }) {
  const colors = useNativePalette(), id = props.style === 'ripple' ? 'lyrics.ripple.' + props.material : 'lyrics.' + props.style, ready = useSceneEffectsReady()
  if (!Visual || !pluginReady(id)) return null
  return <Visual pointerEvents="none" style={StyleSheet.absoluteFill} configuration={JSON.stringify({ ...colors, effect: props.style, effectPlugin: id, showLyrics: false, motion: colors.motion, shader: pluginData(id)?.shaders?.[props.style] ?? '', fps: 20 })} active={ready && props.animate} />
}
export function NativeRecommendationWall(props: { items: Recommendation[], width: number, maxSize: number, motion: boolean, busy: boolean, selected: number, onSelect: (index: number) => void, onPlay: (item: Recommendation) => void }) {
  const palette = useNativePalette()
  const items = useMemo(() => JSON.stringify(props.items.map(item => ({ id: item.music.id, title: item.music.name, artist: item.music.singer, artwork: item.music.meta.picUrl }))), [props.items])
  return Wall && <Wall style={{ width: props.width, height: Math.min(props.maxSize, Math.max(90, (props.width - 56) / 3)) + 95, overflow: 'visible', zIndex: 20 }}
    configuration={JSON.stringify({ ...palette, maxSize: props.maxSize, motion: props.motion })} items={items} selected={props.selected} enabled={!props.busy}
    onAction={event => { const { action, index } = event.nativeEvent; if (action === 'select') props.onSelect(index); else if (action === 'play' && props.items[index]) props.onPlay(props.items[index]) }} />
}
export function NativeQueueCovers(props: { width: number, height: number, current?: { id: string, title: string, picture?: string | number | null }, preview?: boolean, reduced?: boolean }) {
  const palette = useNativePalette(), current = usePlayerMusicInfo(), listId = playerState.playInfo.playerListId
  const rows = listId ? getListMusicSync(listId) : []
  const selected = Math.max(0, rows.findIndex(item => item.id === current.id))
  const items = rows.length ? rows.map(item => ({ id: item.id, title: item.name, artist: item.singer, artwork: item.meta.picUrl })) : [{ id: props.current?.id, title: props.current?.title ?? current.name, artwork: typeof props.current?.picture === 'string' ? props.current.picture : current.pic }]
  return Wall && <Wall style={{ width: props.width, height: props.height, overflow: 'visible' }} configuration={JSON.stringify({ ...palette, labels: false, motion: !props.reduced, maxSize: 240 })}
    items={JSON.stringify(items)} selected={selected} enabled onAction={event => { if (event.nativeEvent.action === 'play' && !props.preview && listId) void playList(listId, event.nativeEvent.index) }} />
}
