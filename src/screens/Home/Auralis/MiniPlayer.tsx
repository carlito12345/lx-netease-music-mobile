import { useRef } from 'react'
import { Platform, Pressable, StatusBar, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import NativeHomeChrome from '@/components/common/NativeHomeChrome'
import LiquidSurface from '@/components/common/LiquidSurface'
import Image from '@/components/common/Image'
import { useIsPlay, usePlayerMusicInfo, useProgress, useStatusText } from '@/store/player/hook'
import { playNext, playPrev, togglePlay } from '@/core/player/player'
import { navigations } from '@/navigation'
import PlayerPlaylist, { type PlayerPlaylistType } from '@/components/player/PlayerPlaylist'
import { playerComposition, useAuralis, usesGlassSurface } from '@/theme/auralis'
import { musicType } from '@/theme/musicTypography'
import { Glyph } from './Primitives'
import PlayerGlyph from '@/components/common/PlayerGlyph'
import RecordArtwork from './RecordArtwork'
import { useHorizontalMode, useWindowSize } from '@/utils/hooks'
import { controlOneOs, oneOsFrequency, oneOsIcon, oneOsName, oneOsTitle, useOneOsPlayback, type OneOsCommand } from '@/plugins/oneOsMedia'
import { toast } from '@/utils/tools'
import { useSettingValue } from '@/store/setting/hook'

export default function MiniPlayer({ componentId, bottom = 30, onHeight, placement = 'floating', fullControls = false, onLocateTrack, minimal = false, useParentGlass = false }: {
  componentId: string, bottom?: number, onHeight?: (height: number) => void, placement?: 'floating' | 'inline' | 'docked',
  fullControls?: boolean, onLocateTrack?: () => void, minimal?: boolean, useParentGlass?: boolean,
}) {
  const c = useAuralis()
  const { width } = useWindowSize()
  const { fontScale } = useWindowDimensions()
  const horizontal = useHorizontalMode()
  const music = usePlayerMusicInfo()
  const lxPlaying = useIsPlay()
  const { playback, busy } = useOneOsPlayback()
  const progress = useProgress()
  const status = useStatusText()
  const simple = useSettingValue('ui.simpleMode')
  const fullscreen = useSettingValue('ui.playerFullscreen')
  const immersive = useSettingValue('ui.immersive')
  const coverStyle = useSettingValue('playDetail.cover.style')
  const lyricsPage = useSettingValue('playDetail.lastPage') === 1
  const background = useSettingValue('player.appearance.background')
  const queue = useRef<PlayerPlaylistType>(null)
  const showQueue = !minimal && (fullControls || width >= 620)
  const round = true
  const coverSize = minimal ? 40 : placement === 'docked' ? 44 : width < 450 ? 56 : 72
  const frosted = c.material === 'frosted-glass'
  const capsuleRadius = frosted ? c.radius : 999
  const nativeHeight = Math.max(48, coverSize + 2, Math.ceil((minimal ? 27 : 31) * fontScale * 1.4 + (minimal ? 3 : 11)))
  const sideMargin = width < 450 ? 16 : 23
  const openPlayer = () => { if (music.id || playback) navigations.pushPlayDetailScreen(componentId, true, true) }
  const openQueue = playback ? openPlayer : () => queue.current?.show()
  const duration = playback ? playback.duration ?? 0 : progress.maxPlayTime
  const position = playback ? playback.position ?? 0 : progress.nowPlayTime
  const percent = duration > 0 ? Math.max(0, Math.min(100, position / duration * 100)) : 0
  const playing = playback ? playback.playing === true : lxPlaying
  const title = playback ? oneOsTitle(playback) : music.name
  const artwork = playback ? playback.artwork : music.pic
  const disabled = playback ? busy || !playback.controlsAvailable : !music.id
  const control = (command: OneOsCommand) => { void controlOneOs(command).catch(error => toast(error instanceof Error ? error.message : '原车媒体操作失败')) }
  const detail = playback ? [oneOsName[playback.source], oneOsFrequency(playback) || playback.subtitle].filter(Boolean).join(' · ') : music.id ? (status || music.singer || '未知歌手') : '选择歌曲开始播放'
  const playable = !!(music.id || playback)
  if (Platform.OS === 'android') return <>
    <View onLayout={event => { onHeight?.(event.nativeEvent.layout.height) }} style={[s.capsule, {
      minHeight: coverSize + 14, width: Math.min(showQueue || frosted ? 460 : 382, width - sideMargin * 2),
      backgroundColor: usesGlassSurface(c.material) ? 'transparent' : c.surface, borderColor: useParentGlass ? 'transparent' : c.border, borderRadius: capsuleRadius,
    }, placement === 'floating' && { position: 'absolute', bottom, left: sideMargin }, placement === 'docked' && s.docked, minimal && { minHeight: 64, paddingHorizontal: 7 }]}>
      {!useParentGlass && <LiquidSurface palette={c} radius={capsuleRadius} />}
      <NativeHomeChrome mode="mini" title={title || '未播放'} detail={detail} artwork={artwork ?? undefined} icon={playback ? oneOsIcon[playback.source] : 'album'}
        coverSize={coverSize} minimal={minimal} position={position} duration={duration} showProgress={!minimal && (!playback || duration > 0)}
        onPress={playable ? openPlayer : undefined} onLongPress={onLocateTrack ?? openQueue}
        playerPreview={{
          appearance: {
            simple, coverStyle, lyricsPage, composition: playerComposition(c.material), radius: 16,
            systemTop: fullscreen || immersive ? 0 : StatusBar.currentHeight ?? 0,
            backgroundMode: background === 'theme' && !simple ? 'theme' : 'cover',
          },
          details: playback ? {
            oem: true, oemTrack: { id: playback.id || String(playback.source), title, artist: oneOsFrequency(playback) || playback.subtitle, artwork },
            oemPlaying: playing, oemPosition: position, oemDuration: duration, controls: !disabled, seekEnabled: false,
            source: oneOsName[playback.source], status: playback.message,
          } : { controls: playable, seekEnabled: true, status },
        }} style={{ flex: 1, height: nativeHeight }} buttons={[
          ...((fullControls && horizontal || !!playback && width >= 620) ? [{ id: 'previous', label: playback?.source === 3 ? '向低频搜台' : '上一首', icon: 'skip-previous', disabled: !!playback && disabled, onPress: () => { if (playback) control('PREVIOUS'); else void playPrev() } }] : []),
          { id: 'play', label: playing ? '暂停' : '播放', icon: playing ? 'pause' : 'play-arrow', disabled, onPress: () => { if (playback) control(playing ? 'PAUSE' : 'PLAY'); else void togglePlay() } },
          ...((fullControls || !!playback && width >= 620) ? [{ id: 'next', label: playback?.source === 3 ? '向高频搜台' : '下一首', icon: 'skip-next', disabled: !!playback && disabled, onPress: () => { if (playback) control('NEXT'); else void playNext() } }] : []),
          ...(showQueue && !playback ? [{ id: 'queue', label: '播放队列', icon: 'queue-music', onPress: openQueue }] : []),
        ]} />
    </View><PlayerPlaylist ref={queue} />
  </>
  return <>
    <View onLayout={event => { onHeight?.(event.nativeEvent.layout.height) }} style={[s.capsule, {
      minHeight: coverSize + 14, width: Math.min(showQueue ? 460 : 382, width - sideMargin * 2),
      backgroundColor: c.surface, borderColor: c.border, borderRadius: 999,
    }, placement === 'floating' && { position: 'absolute', bottom, left: sideMargin }, placement === 'docked' && s.docked, minimal && { borderRadius: 36, minHeight: 64, paddingHorizontal: 7 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={music.id || playback ? `打开播放器：${title}` : '未播放，选择歌曲开始播放'}
        accessibilityHint={onLocateTrack ? '长按定位正在播放的歌曲' : '长按打开播放队列'} onLongPress={onLocateTrack ?? openQueue}
        onPress={openPlayer} style={s.body}>
        <View style={[s.artwork, { width: coverSize, height: coverSize, backgroundColor: c.raised, borderColor: 'transparent',
          borderRadius: round ? coverSize / 2 : Math.min(12, c.radius) }]}>
          {artwork ? <Image url={artwork} style={StyleSheet.absoluteFill} /> : playback ? <Glyph name={oneOsIcon[playback.source]} color={c.gold} />
            : <RecordArtwork size={coverSize - 2} square={!round} />}
        </View>
        <View style={s.info}>
          <Text numberOfLines={1} style={[musicType.title, { color: c.text }, minimal && { fontSize: 15, lineHeight: 22 }]}>{title || '未播放'}</Text>
          <Text numberOfLines={1} style={[musicType.detail, { color: c.muted }, minimal && { fontSize: 12, lineHeight: 18 }]}>{playback ? [oneOsName[playback.source], oneOsFrequency(playback) || playback.subtitle].filter(Boolean).join(' · ') : music.id ? (status || music.singer || '未知歌手') : '选择歌曲开始播放'}</Text>
          {!minimal && (!playback || duration > 0) && <View style={[s.track, { backgroundColor: c.border }]}><View style={{ height: 3, width: `${percent}%`, backgroundColor: c.gold }} /></View>}
        </View>
      </Pressable>
      {(fullControls && horizontal || !!playback && width >= 620) && <Pressable accessibilityRole="button" accessibilityLabel={playback?.source === 3 ? '向低频搜台' : '上一首'} disabled={!!playback && disabled} onPress={() => { if (playback) control('PREVIOUS'); else void playPrev() }} style={s.secondaryKey}>
        <PlayerGlyph name="skip-previous" color={c.text} />
      </Pressable>}
      <Pressable accessibilityRole="button" accessibilityLabel={playing ? '暂停' : '播放'} accessibilityState={{ disabled }} disabled={disabled} onPress={() => { if (playback) control(playing ? 'PAUSE' : 'PLAY'); else void togglePlay() }} style={({ pressed }) => [s.play, {
        borderRadius: 24, borderColor: disabled ? c.border : c.gold,
        backgroundColor: 'transparent', opacity: pressed ? 0.6 : 1,
      }]}>
        <PlayerGlyph name={playing ? 'pause' : 'play-arrow'} size={27} color={disabled ? c.muted : c.gold} />
      </Pressable>
      {(fullControls || !!playback && width >= 620) && <Pressable accessibilityRole="button" accessibilityLabel={playback?.source === 3 ? '向高频搜台' : '下一首'} disabled={!!playback && disabled} onPress={() => { if (playback) control('NEXT'); else void playNext() }} style={s.secondaryKey}>
        <PlayerGlyph name="skip-next" color={c.text} />
      </Pressable>}
      {showQueue && !playback && <Pressable accessibilityRole="button" accessibilityLabel="播放队列" onPress={openQueue} style={s.secondaryKey}>
        <PlayerGlyph name="queue-music" color={c.text} />
      </Pressable>}
    </View>
    <PlayerPlaylist ref={queue} />
  </>
}
const s = StyleSheet.create({
  capsule: { padding: 6, paddingRight: 7, borderWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', elevation: 2 },
  docked: { width: '100%', minHeight: 64, paddingHorizontal: 7, borderRadius: 999, elevation: 0 },
  artwork: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 0 },
  body: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 11, minWidth: 0 },
  info: { flex: 1, minWidth: 0, paddingRight: 6, paddingVertical: 5 }, track: { height: 3, borderRadius: 2, overflow: 'hidden', marginTop: 5 },
  play: { width: 48, height: 48, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  secondaryKey: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
})
