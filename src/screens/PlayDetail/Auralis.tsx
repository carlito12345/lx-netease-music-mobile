import { useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, Animated, AppState, Easing, FlatList, PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useWindowSize } from '@/utils/hooks'
import { useIsPlay, usePlayerMusicInfo, usePlayMusicInfo, useProgress, useStatusText } from '@/store/player/hook'
import { useSettingValue } from '@/store/setting/hook'
import { useLrcPlay, useLrcSet, type Line } from '@/plugins/lyric'
import { playNext, playPrev, togglePlay } from '@/core/player/player'
import { addListMusics, getListMusics, removeListMusics } from '@/core/list'
import { updateSetting } from '@/core/common'
import { pop } from '@/navigation'
import { LIST_IDS } from '@/config/constant'
import settingState from '@/store/setting/state'
import { toast } from '@/utils/tools'
import { getNavigationBottomInset } from '@/utils/nativeModules/utils'
import Image from '@/components/common/Image'
import { useAuralis } from '@/theme/auralis'
import { Action, Choice, Glyph, Sheet } from '../Home/Auralis/Primitives'
import { getQishuiSourceLabel, SOURCE_NAMES } from '../Home/Auralis/sources'
import PlayerPlaylist, { type PlayerPlaylistType } from '@/components/player/PlayerPlaylist'
import MusicAddModal, { type MusicAddModalType } from '@/components/MusicAddModal'
import TimeoutExitEditModal, { type TimeoutExitEditModalType, useTimeInfo } from '@/components/TimeoutExitEditModal'
import MoreActions from './Vertical/Player/components/MoreBtn'
import { PlayDetailBackground } from '@/components/common/PlayDetailBackground'
import StatusBar from '@/components/common/StatusBar'
import ThemeBackdrop from '@/components/common/ThemeBackdrop'
import RecordArtwork from '../Home/Auralis/RecordArtwork'
import { immersiveDelaySeconds } from './lyricStyles'
import { openOverlaySettings } from '@/plugins/miniplayer'
import ImmersiveDelayControl from './ImmersiveDelayControl'
import PlayerVisualEffects, { useVisualSignal, useVisualTouch } from './PlayerVisualEffects'
import VisualControls, { usePlayerVisualSettings } from './VisualControls'
import LyricStylePicker from './LyricStylePicker'
import SceneTransition from '@/components/common/SceneTransition'
import NativeSeekBar from './NativeSeekBar'
import ThemedSeek from './ThemedSeek'
import { useVisualRecovery } from './useVisualRecovery'
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg'

const modes: Array<{ id: LX.AppSetting['player.togglePlayMethod'], name: string, icon: string }> = [
  { id: 'listLoop', name: '列表循环', icon: 'repeat' }, { id: 'random', name: '随机播放', icon: 'shuffle' },
  { id: 'singleLoop', name: '单曲循环', icon: 'repeat-one' }, { id: 'list', name: '顺序播放', icon: 'queue-music' },
]

function Lyrics() {
  const c = useAuralis()
  const lines = useLrcSet()
  const active = useLrcPlay()
  const size = useSettingValue('playDetail.vertical.style.lrcFontSize') / 10
  const list = useRef<FlatList<Line>>(null)
  const dragging = useRef(false)
  const resume = useRef<ReturnType<typeof setTimeout>>()
  useEffect(() => {
    if (active.line >= 0 && active.line < lines.length && !dragging.current) list.current?.scrollToIndex({ index: active.line, animated: true, viewPosition: 0.5 })
  }, [active.line, lines.length])
  useEffect(() => () => { clearTimeout(resume.current) }, [])
  return <FlatList ref={list} data={lines} keyExtractor={(_, index) => String(index)} contentContainerStyle={{ paddingVertical: 60 }}
    onScrollToIndexFailed={({ index, averageItemLength }) => { list.current?.scrollToOffset({ offset: index * averageItemLength, animated: false }) }}
    onScrollBeginDrag={() => { dragging.current = true; clearTimeout(resume.current) }}
    onScrollEndDrag={() => { resume.current = setTimeout(() => { dragging.current = false }, 3500) }}
    ListEmptyComponent={<View style={{ minHeight: 240, justifyContent: 'center', alignItems: 'center' }}><Glyph name="lyrics" size={42} color={c.muted} /><Text style={{ color: c.muted, fontSize: 18, marginTop: 18 }}>暂无歌词</Text></View>}
    renderItem={({ item, index }) => <Pressable accessibilityRole="button" accessibilityLabel={`跳转到歌词：${item.text}`} onPress={() => { global.app_event.setProgress(item.time / 1000) }} style={{ minHeight: 60, paddingVertical: 14, paddingHorizontal: 12 }}>
      <Text style={{ textAlign: 'center', fontSize: Math.max(18, size), lineHeight: Math.max(30, size * 1.5), color: active.line === index ? c.gold : c.muted, fontWeight: active.line === index ? '700' : '400' }}>{item.text}</Text>
    </Pressable>} />
}

export default function AuralisPlayer({ componentId, immersed = false, onEnterImmersive }: { componentId: string, immersed?: boolean, onEnterImmersive: () => void }) {
  const c = useAuralis()
  const { width, height } = useWindowSize()
  const [layoutHeight, setLayoutHeight] = useState(height)
  const [layoutWidth, setLayoutWidth] = useState(width)
  const surface = useRef<View>(null)
  const origin = useRef({ x: 0, y: 0 })
  const down = useRef<{ x: number, y: number, time: number } | null>(null)
  const [headerHeight, setHeaderHeight] = useState(92)
  const [navigationInset, setNavigationInset] = useState(0)
  const music = usePlayerMusicInfo()
  const playInfo = usePlayMusicInfo()
  const track = playInfo.musicInfo ? 'progress' in playInfo.musicInfo ? playInfo.musicInfo.metadata.musicInfo : playInfo.musicInfo : null
  const playing = useIsPlay()
  const progress = useProgress()
  const status = useStatusText()
  const mode = useSettingValue('player.togglePlayMethod')
  const page = useSettingValue('playDetail.lastPage')
  const globalImmersive = useSettingValue('ui.immersive')
  const playerFullscreen = useSettingValue('ui.playerFullscreen')
  const fullscreenMargin = useSettingValue('ui.fullscreenMargin')
  const immersive = globalImmersive || playerFullscreen
  const spin = useSettingValue('playDetail.isCoverSpin')
  const coverStyle = useSettingValue('playDetail.cover.style')
  const quality = useSettingValue('player.playQuality')
  const qishuiSource = getQishuiSourceLabel(track)
  const sourceCaption = qishuiSource ? [qishuiSource, status].filter(Boolean).join(' · ')
    : status || (track?.source === 'local' ? track.meta.subsonic ? 'NAS 曲库' : '本地音乐' : `默认音质 · ${quality.toUpperCase()}`)
  const autoImmersive = useSettingValue('ui.immersiveAutoEnter')
  const immersiveDelay = immersiveDelaySeconds(useSettingValue('ui.immersiveEnterDelay'))
  const [interaction, setInteraction] = useState(0)
  const lyricFontSize = useSettingValue('playDetail.vertical.style.lrcFontSize')
  const [sheet, setSheet] = useState(false)
  const [visualsOpen, setVisualsOpen] = useState(false)
  const [lyricPicker, setLyricPicker] = useState(false)
  const [liked, setLiked] = useState(false)
  const [saving, setSaving] = useState(false)
  const [seek, setSeek] = useState<number | null>(null)
  const seekDragging = useRef(false)
  const [reduceMotion, setReduceMotion] = useState(false)
  const [active, setActive] = useState(AppState.currentState === 'active')
  const visual = usePlayerVisualSettings()
  const recovery = useVisualRecovery('player', visual.mode === 'off' || immersed ? null : `${visualsOpen ? 'console' : 'background'}:${visual.mode}`)
  const signal = useVisualSignal(recovery.allowed && playing && active && !reduceMotion, visual.smoothing)
  const visualTouch = useVisualTouch(reduceMotion)
  const visualStatus = visual.mode === 'off' ? '可视化已关闭' : reduceMotion ? '已按系统设置减少动态效果' : !playing ? '播放音乐后显示实时视效' : signal.error ?? (signal.state === 'live' ? '实时音频 · 本机播放信号' : signal.state === 'quiet' ? '当前音频较安静' : '正在等待播放信号')
  const queue = useRef<PlayerPlaylistType>(null)
  const add = useRef<MusicAddModalType>(null)
  const timer = useRef<TimeoutExitEditModalType>(null)
  const timeInfo = useTimeInfo()
  const angle = useRef(new Animated.Value(0)).current
  const landscape = width > height
  const compact = width < 500
  const inset = immersive ? fullscreenMargin : 0
  const coverSize = Math.max(144, Math.min(landscape ? width * 0.36 : width * 0.565, landscape ? height - 132 - inset * 2 : compact ? height * 0.27 : height * 0.43, 480))
  const bodyWidth = landscape ? Math.min(width * 0.48 - inset * 2, 580) : Math.min(width - 44 - inset * 2, 496)
  const dark = c.isDark
  const warm = c.material === 'ember'
  const cold = c.material === 'nightwave'
  const themed = warm || cold
  const roundCover = coverStyle === 'vinyl' || cold
  const material = { backgroundColor: c.raised, borderColor: c.border }
  const circle = [s.circle, material, compact && { width: 48, minHeight: 48 }]
  const currentMode = modes.find(item => item.id === mode) ?? modes[0]
  const setPage = (value: 0 | 1) => { updateSetting({ 'playDetail.lastPage': value }) }
  const swipe = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dx) > 28 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.5,
    onPanResponderRelease: (_, gesture) => { if (gesture.dx < -45) void playNext(); else if (gesture.dx > 45) void playPrev() },
  })).current

  useEffect(() => {
    let mounted = true
    void getNavigationBottomInset().then(value => { if (mounted) setNavigationInset(value) })
    return () => { mounted = false }
  }, [immersive, width, height])

  useEffect(() => {
    let mounted = true
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (mounted) setReduceMotion(value) })
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion)
    const app = AppState.addEventListener('change', state => { setActive(state === 'active') })
    return () => { mounted = false; motion.remove(); app.remove() }
  }, [])
  useEffect(() => {
    if (immersed || !spin || !playing || !active || reduceMotion || coverStyle !== 'vinyl' || page === 1) return
    const animation = Animated.loop(Animated.timing(angle, { toValue: 1, duration: 24000, easing: Easing.linear, useNativeDriver: true }))
    animation.start()
    return () => { animation.stop() }
  }, [immersed, spin, playing, active, reduceMotion, coverStyle, page, angle])
  useEffect(() => {
    if (immersed || !autoImmersive || !playing || !active || sheet || visualsOpen || lyricPicker) return
    const timeout = setTimeout(onEnterImmersive, immersiveDelay * 1000)
    return () => { clearTimeout(timeout) }
  }, [immersed, autoImmersive, immersiveDelay, playing, active, sheet, visualsOpen, lyricPicker, interaction, onEnterImmersive])
  useEffect(() => {
    let mounted = true
    const update = () => { void getListMusics(LIST_IDS.LOVE).then(list => { if (mounted) setLiked(list.some(item => item.id === track?.id)) }) }
    update(); global.app_event.on('myListMusicUpdate', update)
    return () => { mounted = false; global.app_event.off('myListMusicUpdate', update) }
  }, [track?.id])
  const toggleLike = async () => {
    if (!track || saving) return
    setSaving(true)
    try {
      if (liked) await removeListMusics(LIST_IDS.LOVE, [track.id])
      else await addListMusics(LIST_IDS.LOVE, [track], settingState.setting['list.addMusicLocationType'])
    } catch { toast('收藏失败，请重试') }
    finally { setSaving(false) }
  }
  const cycle = () => {
    const next = modes[(modes.findIndex(item => item.id === mode) + 1) % modes.length]
    updateSetting({ 'player.togglePlayMethod': next.id }); toast(next.name)
  }
  const toggleFullscreen = () => { updateSetting({ 'ui.playerFullscreen': !immersive, ...(globalImmersive ? { 'ui.immersive': false } : {}) }) }

  const cover = <View style={{ width: coverSize, height: coverSize }} {...swipe.panHandlers}>
    <Pressable accessibilityRole="button" accessibilityLabel="切换到歌词" accessibilityHint="左右滑动切歌，长按打开播放设置" onPress={() => { setPage(1) }} onLongPress={() => { setSheet(true) }}>
      <Animated.View style={coverStyle === 'vinyl' ? { transform: [{ rotate: angle.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] } : undefined}>
        {music.pic ? <Image url={music.pic} style={{ width: coverSize, height: coverSize, borderRadius: roundCover ? coverSize / 2 : 18, backgroundColor: c.surface }} /> : <RecordArtwork size={coverSize} square={!roundCover} />}
        {coverStyle === 'vinyl' && <View pointerEvents="none" style={{ position: 'absolute', width: 18, height: 18, borderRadius: 9, top: coverSize / 2 - 9, left: coverSize / 2 - 9, backgroundColor: c.background, borderWidth: 3, borderColor: c.border }} />}
      </Animated.View>
    </Pressable>
  </View>
  const positionLabel = seek == null ? progress.nowPlayTimeStr : `${Math.floor(seek / 60).toString().padStart(2, '0')}:${Math.floor(seek % 60).toString().padStart(2, '0')}`
  const fraction = progress.maxPlayTime > 0 ? Math.max(0, Math.min(1, (seek ?? progress.nowPlayTime) / progress.maxPlayTime)) : 0
  const seekBar = <NativeSeekBar accessibilityLabel="播放进度" accessibilityRole="adjustable" accessibilityValue={{ min: 0, max: Math.max(1, progress.maxPlayTime), now: seek ?? progress.nowPlayTime }} accessibilityState={{ disabled: !progress.maxPlayTime }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={event => { if (progress.maxPlayTime) global.app_event.setProgress(Math.max(0, Math.min(progress.maxPlayTime, progress.nowPlayTime + (event.nativeEvent.actionName === 'increment' ? 10 : -10)))) }}
        style={themed ? StyleSheet.absoluteFill : { flex: 1, height: 48 }} minimumValue={0} maximumValue={Math.max(1, progress.maxPlayTime)} value={seek ?? progress.nowPlayTime}
        minimumTrackTintColor={themed ? 'transparent' : c.gold} maximumTrackTintColor={themed ? 'transparent' : c.muted} thumbTintColor={c.gold} disabled={!progress.maxPlayTime}
        onRNCSliderSlidingStart={event => { seekDragging.current = true; setSeek(event.nativeEvent.value) }}
        onChange={({ nativeEvent }) => {
          if (!nativeEvent.fromUser) return
          if (seekDragging.current) setSeek(nativeEvent.value)
          else global.app_event.setProgress(nativeEvent.value)
        }}
        onRNCSliderSlidingComplete={event => { seekDragging.current = false; global.app_event.setProgress(event.nativeEvent.value); setSeek(null) }} />
  const currentTime = <Text style={[s.time, { color: c.muted }]}>{positionLabel}</Text>
  const duration = <Text style={[s.time, { color: c.muted }]}>{progress.maxPlayTimeStr}</Text>
  const transportKey = themed ? [circle, s.bareKey] : circle
  const favorite = <Action label={liked ? '从我喜欢移除' : '加入我喜欢'} icon={liked ? 'favorite' : 'favorite-border'}
    iconSize={26} disabled={!track || saving} onPress={() => { void toggleLike() }} style={themed ? [circle, s.outlineKey] : circle} />
  const modeKey = <Action label={warm && mode === 'random' ? '切换循环方式' : currentMode.name}
    icon={warm && mode === 'random' ? 'repeat' : currentMode.icon} iconSize={27} onPress={cycle} style={transportKey} />
  const queueKey = <Action label="播放队列" icon="queue-music" iconSize={28} onPress={() => { queue.current?.show() }} style={transportKey} />
  const addToPlaylist = () => { if (track) add.current?.show({ musicInfo: track, listId: playInfo.listId ?? '', isMove: false }) }
  const controls = <View style={{ width: bodyWidth, flexShrink: 0, paddingTop: landscape || page === 1 ? 0 : compact ? 16 : 26 }}>
    <View style={s.identity}>
      <Pressable accessibilityRole="button" accessibilityLabel="播放设置" onLongPress={() => { setSheet(true) }} onPress={() => { setSheet(true) }}
        style={{ flex: 1, minHeight: compact ? 52 : 70, justifyContent: 'center' }}>
        <Text numberOfLines={2} style={{ textAlign: cold ? 'center' : 'left', fontSize: compact ? 23 : 29, fontWeight: '700', color: c.text }}>{music.name || '选择歌曲开始播放'}</Text>
        <Text numberOfLines={1} style={{ textAlign: cold ? 'center' : 'left', fontSize: compact ? 16 : 18, color: c.muted, marginTop: compact ? 4 : 8 }}>{music.singer || '未知歌手'}</Text>
      </Pressable>
      {warm && favorite}
    </View>
    <Text numberOfLines={1} style={{ color: c.muted, textAlign: warm ? 'left' : 'center', fontSize: 13, minHeight: compact ? 24 : 32, paddingTop: 5 }}>{sourceCaption}</Text>
    {warm && <View style={s.actions}>
      {[
        { label: '收藏到歌单', text: '收藏', icon: 'playlist-add', onPress: addToPlaylist, disabled: !track },
        { label: '播放队列', text: '队列', icon: 'queue-music', onPress: () => { queue.current?.show() } },
        { label: '视效控制台', text: '视效', icon: 'graphic-eq', onPress: () => { setVisualsOpen(true) } },
      ].map(item => <Pressable key={item.label} accessibilityRole="button" accessibilityLabel={item.label} accessibilityState={{ disabled: item.disabled }} disabled={item.disabled}
        onPress={item.onPress} style={[s.actionPill, { backgroundColor: c.surface, borderColor: c.border, opacity: item.disabled ? 0.5 : 1 }]}>
        <Glyph name={item.icon} color={c.gold} size={20} /><Text numberOfLines={1} style={{ flexShrink: 1, color: c.text, fontSize: 14 }}>{item.text}</Text>
      </Pressable>)}
    </View>}
    {themed ? <>
      <ThemedSeek signal={signal} fraction={fraction}>{seekBar}</ThemedSeek>
      <View style={s.timeline}>{currentTime}{duration}</View>
    </> : <View style={s.progress}>{currentTime}{seekBar}{duration}</View>}
    <View style={[s.transport, { gap: compact ? Math.max(3, Math.min(8, (bodyWidth - 256) / 4)) : 22, marginVertical: compact ? 10 : 18 }]}>
      {warm ? <Action label={mode === 'random' ? '退出随机播放' : '随机播放'} icon="shuffle" iconSize={26}
        onPress={() => { updateSetting({ 'player.togglePlayMethod': mode === 'random' ? 'listLoop' : 'random' }) }} style={transportKey} />
        : cold ? modeKey : favorite}
      <Action label="上一首" icon="skip-previous" iconSize={32} onPress={() => { void playPrev() }} style={transportKey} />
      <Action label={playing ? '暂停' : '播放'} icon={playing ? 'pause' : 'play-arrow'} iconSize={40} disabled={!music.id} onPress={() => { void togglePlay() }}
        accent={themed} style={[!themed && material, warm && { backgroundColor: c.text, borderColor: c.text },
          { width: compact ? 64 : 80, minHeight: compact ? 64 : 80, borderRadius: themed ? 40 : compact ? 22 : 26 }]} />
      <Action label="下一首" icon="skip-next" iconSize={32} onPress={() => { void playNext() }} style={transportKey} />
      {cold ? queueKey : modeKey}
    </View>
    {!themed && <View style={s.bottom}>
      {track?.source === 'local' ? <View style={{ flex: 1 }} /> : <Pressable accessibilityRole="button" accessibilityLabel="歌曲来源和更多操作" onPress={() => { setSheet(true) }} style={[s.source, material]}><Text numberOfLines={1} style={{ color: c.text, fontSize: 17 }}>{track ? SOURCE_NAMES[track.source] ?? track.source : '未播放'}</Text></Pressable>}
      <Action label="收藏到歌单" icon="playlist-add" iconSize={28} disabled={!track} onPress={addToPlaylist} style={circle} />
      <Action label="播放队列" icon="queue-music" iconSize={28} onPress={() => { queue.current?.show() }} style={circle} />
    </View>}
  </View>

  return <View ref={surface} onTouchStart={event => {
    if (autoImmersive) setInteraction(value => value + 1)
    down.current = { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY, time: Date.now() }
  }} onTouchEnd={event => {
    const start = down.current; down.current = null
    if (!start || !visual.touch || visual.mode === 'off' || Date.now() - start.time > 550) return
    const { pageX, pageY } = event.nativeEvent
    if (Math.hypot(pageX - start.x, pageY - start.y) < 12) visualTouch.tap(pageX - origin.current.x, pageY - origin.current.y)
  }} onTouchCancel={() => { down.current = null }} onLayout={({ nativeEvent }) => {
    setLayoutHeight(nativeEvent.layout.height); setLayoutWidth(nativeEvent.layout.width)
    surface.current?.measureInWindow((x, y) => { origin.current = { x, y } })
  }} style={{ flex: 1, padding: inset, backgroundColor: dark ? '#030709' : c.background }}>
    <PlayDetailBackground />
    {c.collection && <ThemeBackdrop player artwork={music.pic} />}
    {!visualsOpen && recovery.allowed && <PlayerVisualEffects width={layoutWidth} height={layoutHeight} signal={signal} mode={visual.mode} colors={visual.colors} gain={visual.gain} glow={visual.glow} opacity={page === 1 ? visual.opacity * 0.25 : visual.opacity} touch={visual.touch ? visualTouch : undefined} />}
    {!music.pic && c.collection?.id === 'auralis' && <View pointerEvents="none" style={StyleSheet.absoluteFill}><Svg width="100%" height="100%"><Defs><RadialGradient id="ambient" cx="0" cy="0.8" rx="1" ry="0.8"><Stop offset="0" stopColor="#245759" stopOpacity="0.42" /><Stop offset="1" stopColor="#080d13" stopOpacity="0" /></RadialGradient></Defs><Rect width="100%" height="100%" fill="url(#ambient)" /></Svg></View>}
    <View onLayout={({ nativeEvent }) => { setHeaderHeight(nativeEvent.layout.height) }} style={[s.header, { gap: compact ? 8 : 14, paddingTop: (immersive ? 0 : StatusBar.currentHeight) + 22 }]}>
      <Action label="收起播放器" icon={cold ? 'arrow-back' : 'expand-more'} onPress={() => { void pop(componentId) }} style={themed ? [circle, s.outlineKey] : circle} />
      {warm ? <View style={[s.playerSwitch, { backgroundColor: c.surface, borderColor: c.border }]}>
        {(['封面', '歌词'] as const).map((label, index) => <Pressable key={label} accessibilityRole="tab" accessibilityState={{ selected: page === index }}
          onPress={() => { setPage(index === 0 ? 0 : 1) }} style={[s.switchItem, { backgroundColor: page === index ? c.gold : 'transparent' }]}>
          <Text style={{ color: page === index ? c.onGold : c.muted, fontSize: 15, fontWeight: '600' }}>{label}</Text>
        </Pressable>)}
      </View> : cold ? <Text numberOfLines={1} style={{ flex: 1, textAlign: 'center', color: c.text, fontSize: 18, fontWeight: '600' }}>正在播放</Text>
        : <>
          <Action label={immersive ? '退出全屏' : '全屏播放'} icon={immersive ? 'fullscreen-exit' : 'fullscreen'} onPress={toggleFullscreen} style={circle} />
          <View style={{ flex: 1 }} />
          <Action label="视效控制台" icon="graphic-eq" onPress={() => { setVisualsOpen(true) }} style={circle} />
        </>}
      {cold && favorite}
      <Action label="进入沉浸歌词" icon="auto-awesome" onPress={onEnterImmersive} style={themed ? [circle, s.outlineKey] : circle} />
      {themed ? cold && page === 1 ? <Action label="显示封面" icon="album" onPress={() => { setPage(0) }} style={[circle, s.outlineKey]} />
        : <Action label="更多播放设置" icon="more-horiz" onPress={() => { setSheet(true) }} style={[circle, s.outlineKey]} />
        : page === 1 && <Action label="显示封面" icon="album" onPress={() => { setPage(0) }} style={circle} />}
    </View>
    <SceneTransition sceneKey={`player-${page}`} duration={180}>
    {page === 1 ? <View style={{ height: Math.max(0, Math.min(layoutHeight, height) - headerHeight - inset * 2), paddingBottom: 22 + (immersive ? navigationInset : 0), alignItems: 'center' }}><View style={{ flex: 1, minHeight: 0, width: '92%', overflow: 'hidden' }}><Lyrics /></View>{controls}</View>
      : <ScrollView contentContainerStyle={[s.content, landscape && s.landscape, { minHeight: Math.max(0, height - 105 - inset * 2 - (immersive ? 0 : StatusBar.currentHeight)), paddingTop: landscape ? 0 : compact ? 12 : 36, paddingBottom: compact ? 16 : 42 }]}>
        {cover}{controls}
      </ScrollView>}
    </SceneTransition>
    <Sheet visible={sheet} title="播放设置" onClose={() => { setSheet(false) }}>
      {themed && <Choice label={immersive ? '退出全屏' : '全屏播放'} onPress={() => { setSheet(false); toggleFullscreen() }} />}
      {cold && <Choice label="收藏到歌单" disabled={!track} onPress={() => { setSheet(false); addToPlaylist() }} />}
      <Choice label="进入沉浸歌词" detail="打开独立歌词页面，退出返回播放器" onPress={() => { setSheet(false); onEnterImmersive() }} />
      <Choice label={`${immersiveDelay} 秒后自动沉浸`} detail={autoImmersive ? '已开启' : '已关闭'} onPress={() => { updateSetting({ 'ui.immersiveAutoEnter': !autoImmersive }) }} />
      <ImmersiveDelayControl />
      {autoImmersive && <Choice label="后台唤起权限" detail="允许悬浮窗后可自动进入，或点击沉浸歌词通知" onPress={() => { void openOverlaySettings() }} />}
      <Choice label="封面 / 歌词" detail={page === 1 ? '正在显示歌词' : '正在显示封面'} onPress={() => { setPage(page === 1 ? 0 : 1); setSheet(false) }} />
      <Choice label="封面样式" detail={coverStyle === 'vinyl' ? '黑胶唱片' : roundCover ? '圆形封面' : '方形圆角'} onPress={() => { updateSetting({ 'playDetail.cover.style': coverStyle === 'vinyl' ? 'rounded' : 'vinyl' }) }} />
      <Choice label="定时停止" detail={timeInfo.active ? '定时停止已开启' : '播放一段时间后自动停止'} onPress={() => { setSheet(false); timer.current?.show() }} />
      <Choice label="歌词字号" detail={`${lyricFontSize / 10}`} onPress={() => { updateSetting({ 'playDetail.vertical.style.lrcFontSize': lyricFontSize >= 320 ? 180 : lyricFontSize + 20 }) }} />
      <Choice label="视效控制台" detail="波形、频谱、点阵、柔光和触摸反馈" onPress={() => { setSheet(false); setVisualsOpen(true) }} />
      {recovery.blocked && <Choice label="重试播放器背景视效" detail="启动保护已暂停该效果" onPress={() => {
        void recovery.retry().then(() => { setSheet(false) }).catch(() => toast('视效重试失败'))
      }} />}
      <MoreActions componentId={componentId} />
    </Sheet>
    <VisualControls visible={visualsOpen} onClose={() => { setVisualsOpen(false) }} settings={visual} signal={signal} status={visualStatus}
      recovery={recovery}
      onEnterLyrics={() => { setVisualsOpen(false); onEnterImmersive() }} onChooseLyrics={() => { setVisualsOpen(false); setLyricPicker(true) }} />
    <LyricStylePicker visible={lyricPicker} onClose={() => { setLyricPicker(false) }} />
    <PlayerPlaylist ref={queue} /><MusicAddModal ref={add} /><TimeoutExitEditModal ref={timer} timeInfo={timeInfo} />
  </View>
}
const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 22, paddingBottom: 16 }, circle: { borderRadius: 28 },
  content: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22, paddingBottom: 42 }, landscape: { flexDirection: 'row', gap: 40, paddingBottom: 22 },
  progress: { flexDirection: 'row', alignItems: 'center', gap: 8 }, time: { fontSize: 14, fontVariant: ['tabular-nums'], minWidth: 44, textAlign: 'center' },
  transport: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 18, marginBottom: 18 },
  bottom: { flexDirection: 'row', gap: 14, alignItems: 'center' }, source: { flex: 1, minHeight: 54, borderRadius: 28, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  actions: { flexDirection: 'row', gap: 7, marginTop: 7 },
  actionPill: { flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 4, borderWidth: 1, borderRadius: 14 },
  timeline: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 9 },
  bareKey: { backgroundColor: 'transparent', borderWidth: 0 },
  outlineKey: { backgroundColor: 'transparent' },
  playerSwitch: { flex: 1, flexDirection: 'row', padding: 4, borderWidth: 1, borderRadius: 18, alignSelf: 'center' },
  switchItem: { flex: 1, minHeight: 48, borderRadius: 14, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 5 },
})
