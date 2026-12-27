import { useEffect, useRef, useState } from 'react'
import { PanResponder, Pressable, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native'
import { useWindowSize } from '@/utils/hooks'
import { useIsPlay, usePlayMusicInfo, usePlayerMusicInfo, useProgress, useStatusText } from '@/store/player/hook'
import { useSettingValue } from '@/store/setting/hook'
import { useLrcPlay, useLrcSet } from '@/plugins/lyric'
import { addListMusics, getListMusics, removeListMusics } from '@/core/list'
import { playNext, playPrev, togglePlay } from '@/core/player/player'
import { updateSetting } from '@/core/common'
import { pop } from '@/navigation'
import { LIST_IDS } from '@/config/constant'
import { useAuralis } from '@/theme/auralis'
import { toast } from '@/utils/tools'
import Image from '@/components/common/Image'
import SceneTransition from '@/components/common/SceneTransition'
import PlayerPlaylist, { type PlayerPlaylistType } from '@/components/player/PlayerPlaylist'
import { EqualizerSheet } from '@/plugins/features/views'
import { Action, Glyph } from '../Home/Auralis/Primitives'
import RecordArtwork from '../Home/Auralis/RecordArtwork'
import NativeSeekBar from './NativeSeekBar'
import AlbumAtmosphere from './AlbumAtmosphere'
import { getRemoteTrackLabel, SOURCE_NAMES } from '../Home/Auralis/sources'
import LyricInk from './LyricInk'
import { useLyricAppearance } from './lyricAppearance'
import useInterfaceMotion from '@/components/common/useInterfaceMotion'
import AppearanceControls from './AppearanceControls'
import LyricAppearanceControls from './LyricAppearanceControls'
import { openFontLibrary } from './FontLibrary'
import { usePlaybackAppearance } from './playbackAppearance'
import { Sheet } from '../Home/Auralis/Primitives'

const playModes = ['listLoop', 'random', 'singleLoop', 'list'] as const
const playModeNames = ['列表循环', '随机播放', '单曲循环', '顺序播放']

/** 布局参考 Coda 的大封面与双栏结构；播放、歌词和 EQ 复用 LX。 */
export default function SimplePlayer({ componentId, onEnterImmersive }: { componentId: string, onEnterImmersive: () => void }) {
  const c = useAuralis(), window = useWindowSize(), music = usePlayerMusicInfo(), info = usePlayMusicInfo()
  const playing = useIsPlay(), progress = useProgress(), status = useStatusText(), motion = useInterfaceMotion()
  const mode = useSettingValue('player.togglePlayMethod'), addPosition = useSettingValue('list.addMusicLocationType')
  const lines = useLrcSet(), { line } = useLrcPlay(), appearance = useLyricAppearance(c)
  const background = usePlaybackAppearance()
  const [size, setSize] = useState(window), [seek, setSeek] = useState<number | null>(null), [eq, setEq] = useState(false)
  const [viewportHeight, setViewportHeight] = useState(0), [controlsHeight, setControlsHeight] = useState(0)
  const [liked, setLiked] = useState(false), [saving, setSaving] = useState(false)
  const [options, setOptions] = useState(false)
  const queue = useRef<PlayerPlaylistType>(null)
  const track = info.musicInfo ? 'progress' in info.musicInfo ? info.musicInfo.metadata.musicInfo : info.musicInfo : null
  const wide = size.width > size.height && size.width >= 680
  const dense = !wide && (size.height < 800 || appearance.fontScale > 1.2), short = size.height < 520 || dense
  const lyricHeight = Math.ceil(((short ? 31 : 36) + 22) * appearance.fontScale + 18 + (short ? 16 : 28))
  const coverLimit = !wide && viewportHeight && controlsHeight ? Math.max(80, viewportHeight - 28 - (short ? 12 : 40) - controlsHeight) : 470
  const coverSize = Math.max(80, Math.min(wide ? size.width * .42 : size.width - 48, size.height * (wide ? .7 : dense ? .25 : .43), dense ? 230 : 470, coverLimit))
  const source = getRemoteTrackLabel(track) || (track ? SOURCE_NAMES[track.source] ?? '本地音乐' : '')
  const activeLine = lines[Math.max(0, line)]
  useEffect(() => {
    let alive = true
    const update = () => { void getListMusics(LIST_IDS.LOVE).then(rows => { if (alive) setLiked(rows.some(row => row.id === track?.id)) }) }
    update(); global.app_event.on('myListMusicUpdate', update)
    return () => { alive = false; global.app_event.off('myListMusicUpdate', update) }
  }, [track?.id])
  const favorite = async () => {
    if (!track || saving) return
    setSaving(true)
    try { if (liked) await removeListMusics(LIST_IDS.LOVE, [track.id]); else await addListMusics(LIST_IDS.LOVE, [track], addPosition) }
    catch { toast('收藏失败，请重试') }
    finally { setSaving(false) }
  }
  const swipe = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 18 && Math.abs(g.dx) > Math.abs(g.dy) * 1.4,
    onPanResponderRelease: (_, g) => { if (g.dx > 48) void playPrev(); else if (g.dx < -48) void playNext() },
  })).current
  const bare = { backgroundColor: 'transparent', borderWidth: 0, borderRadius: 28 }
  const transport = <View style={[s.transport, { paddingVertical: short ? 4 : 15 }]}>
    <Action label={playModeNames[Math.max(0, playModes.findIndex(item => item === mode))]} icon={mode === 'random' ? 'shuffle' : mode === 'singleLoop' ? 'repeat-one' : 'repeat'} onPress={() => {
      const next = (playModes.findIndex(item => item === mode) + 1) % playModes.length
      updateSetting({ 'player.togglePlayMethod': playModes[next] }); toast(playModeNames[next])
    }} style={bare} />
    <Action label="上一首" icon="skip-previous" onPress={() => { void playPrev() }} disabled={!music.id} style={bare} iconSize={33} />
    <Action label={playing ? '暂停' : '播放'} icon={playing ? 'pause' : 'play-arrow'} onPress={() => { void togglePlay() }} disabled={!music.id}
      style={{ width: 76, minHeight: 70, borderRadius: 36, backgroundColor: c.text, borderColor: 'transparent' }} iconSize={34} glyph={() => <Glyph name={playing ? 'pause' : 'play-arrow'} size={34} color={c.background} />} />
    <Action label="下一首" icon="skip-next" onPress={() => { void playNext() }} disabled={!music.id} style={bare} iconSize={33} />
    <Action label="沉浸歌词" icon="lyrics" onPress={onEnterImmersive} style={bare} />
  </View>
  const controls = <>
    <View style={[s.identity, short && { paddingTop: 8 }]}>
      <View style={{ flex: 1, minWidth: 0 }}><Text accessibilityRole="header" numberOfLines={short ? 1 : 2} style={{ color: c.text, fontSize: short ? 23 : 29, fontWeight: '700', lineHeight: short ? 31 : 38 }}>{music.name || '选择一首喜欢的歌'}</Text>
        <Text numberOfLines={short ? 1 : 2} style={{ color: c.muted, fontSize: short ? 15 : 17, lineHeight: short ? 22 : 25, marginTop: short ? 5 : 7 }}>{music.singer || '从推荐或曲库开始聆听'}</Text></View>
      <Action label={liked ? '从我喜欢移除' : '加入我喜欢'} icon={liked ? 'favorite' : 'favorite-border'} onPress={() => { void favorite() }} disabled={!track || saving} style={bare} />
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel="打开完整歌词" onPress={onEnterImmersive} style={{ height: lyricHeight, justifyContent: 'center', paddingVertical: short ? 8 : 14 }}>
      <LyricInk text={activeLine?.text || (music.id ? '纯粹聆听，享受此刻' : '好音乐，慢慢听')} font={short ? 20 : 24} lineHeight={short ? 31 : 36} maxLines={1} selected color={c.text} appearance={appearance} />
      <Text numberOfLines={1} style={{ color: c.muted, fontSize: 15, lineHeight: 22, includeFontPadding: false, marginTop: 6 }}>{activeLine?.extendedLyrics?.[0] || ' '}</Text>
    </Pressable>
    <View style={{ height: Math.ceil(21 * appearance.fontScale + 8), justifyContent: 'center' }}>{!!status && <Text numberOfLines={1} accessibilityLiveRegion="polite" style={{ color: c.muted, fontSize: 14, lineHeight: 21, includeFontPadding: false }}>{status}</Text>}</View>
    <View style={s.secondary}>
      <Action label="音效均衡器" icon="equalizer" onPress={() => { setEq(true) }} style={bare} />
      <Text numberOfLines={1} style={{ color: c.muted, fontSize: 14, flex: 1, textAlign: 'center' }}>{source}</Text>
      <Action label="播放队列" icon="queue-music" onPress={() => { queue.current?.show() }} style={bare} />
    </View>
    <NativeSeekBar accessibilityLabel="播放进度" accessibilityRole="adjustable" disabled={!progress.maxPlayTime}
      minimumValue={0} maximumValue={Math.max(1, progress.maxPlayTime)} value={seek ?? progress.nowPlayTime}
      minimumTrackTintColor={c.text} maximumTrackTintColor={c.border} thumbTintColor={c.text} style={{ height: 44, width: '100%' }}
      onRNCSliderValueChange={event => { setSeek(event.nativeEvent.value) }}
      onRNCSliderSlidingComplete={event => { global.app_event.setProgress(event.nativeEvent.value); setSeek(null) }} />
    <View style={s.times}><Text style={{ color: c.muted, fontSize: 13, lineHeight: 18, fontVariant: ['tabular-nums'] }}>{progress.nowPlayTimeStr}</Text><Text style={{ color: c.muted, fontSize: 13, lineHeight: 18, fontVariant: ['tabular-nums'] }}>{progress.maxPlayTimeStr}</Text></View>
    {!dense && transport}
  </>
  return <View onLayout={event => { const { width, height } = event.nativeEvent.layout; setSize(old => old.width === width && old.height === height ? old : { ...old, width, height }) }}
    style={{ flex: 1, backgroundColor: c.background, paddingTop: StatusBar.currentHeight ?? 0 }}>
    <AlbumAtmosphere pic={music.pic} background={background.background === 'theme' ? 'cover' : undefined} active={playing && !options && !eq} reduced={!motion} />
    <View style={[s.header, { paddingHorizontal: wide ? 24 : 16 }]}>
      <Action label="收起播放器" icon="expand-more" onPress={() => { void pop(componentId) }} style={bare} />
      <Text style={{ color: c.muted, fontSize: 14, flex: 1, textAlign: 'center' }}>正在播放</Text>
      <Action label="播放外观" icon="more-horiz" onPress={() => { setOptions(true) }} style={bare} />
    </View>
    <ScrollView style={{ flex: 1 }} onLayout={event => { setViewportHeight(Math.floor(event.nativeEvent.layout.height)) }} contentContainerStyle={{ flexGrow: 1, paddingHorizontal: wide ? 32 : 24, paddingBottom: 28 }}>
      <View style={[s.stage, wide && s.wide]}>
        <View style={{ alignItems: 'center', justifyContent: 'center', flex: wide ? 1 : undefined, flexShrink: 0, paddingVertical: short ? 6 : 20 }} {...swipe.panHandlers}>
          <View testID="simple-player-cover" style={{ width: coverSize, height: coverSize, borderRadius: 14, overflow: 'hidden', backgroundColor: c.raised, elevation: 5 }}>
            <SceneTransition sceneKey={music.id || 'idle'} duration={220}><View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              {music.pic ? <Image url={music.pic} style={StyleSheet.absoluteFill} /> : <RecordArtwork size={coverSize - 2} square />}
            </View></SceneTransition>
          </View>
        </View>
        <View onLayout={event => { setControlsHeight(Math.ceil(event.nativeEvent.layout.height)) }} style={{ flex: wide ? 1 : undefined, flexShrink: 0, width: '100%', maxWidth: 540, alignSelf: 'center', paddingHorizontal: wide ? 20 : 0, justifyContent: 'center' }}>{controls}</View>
      </View>
    </ScrollView>
    {dense && <View style={{ paddingHorizontal: 24, paddingBottom: 12 }}>{transport}</View>}
    <PlayerPlaylist ref={queue} />
    {eq && <EqualizerSheet onClose={() => { setEq(false) }} />}
    <Sheet visible={options} title="播放外观" onClose={() => { setOptions(false) }}><AppearanceControls lyrics={false} /><LyricAppearanceControls onOpenFonts={() => { setOptions(false); openFontLibrary() }} /></Sheet>
  </View>
}
const s = StyleSheet.create({
  header: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 12 },
  stage: { flex: 1, justifyContent: 'space-evenly' }, wide: { flexDirection: 'row', alignItems: 'center', gap: 24 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 15 },
  secondary: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  times: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -4 },
  transport: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 2 },
})
