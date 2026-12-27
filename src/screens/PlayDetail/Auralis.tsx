import TitleReveal from '@/components/common/TitleReveal'
import { useCallback, useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, Animated, AppState, Easing, FlatList, PanResponder, PixelRatio, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { useWindowSize } from '@/utils/hooks'
import { useIsPlay, usePlayerMusicInfo, usePlayMusicInfo, useProgress, useStatusText } from '@/store/player/hook'
import playerState from '@/store/player/state'
import { useSettingValue } from '@/store/setting/hook'
import { getLyricLineAtTime, getLyricOffset, useLrcPlay, useLrcSet, type Line } from '@/plugins/lyric'
import { hasPlaybackFailure, play, playAvailableOffline, playNext, playPrev, togglePlay } from '@/core/player/player'
import { addListMusics, getListMusics, removeListMusics } from '@/core/list'
import { updateSetting } from '@/core/common'
import { navigations, pop } from '@/navigation'
import { LIST_IDS } from '@/config/constant'
import { setNavActiveId } from '@/core/common'
import settingState from '@/store/setting/state'
import { toast } from '@/utils/tools'
import { getNavigationBottomInset } from '@/utils/nativeModules/utils'
import Image from '@/components/common/Image'
import { playerComposition, useAuralis } from '@/theme/auralis'
import { musicType } from '@/theme/musicTypography'
import { PlayerAction as Action, Choice, Sheet } from '../Home/Auralis/Primitives'
import { EqualizerSheet } from '@/plugins/features/views'
import Glyph from '@/components/common/PlayerGlyph'
import { getRemoteTrackLabel, SOURCE_NAMES } from '../Home/Auralis/sources'
import PlayerPlaylist, { type PlayerPlaylistType } from '@/components/player/PlayerPlaylist'
import MusicAddModal, { type MusicAddModalType } from '@/components/MusicAddModal'
import TimeoutExitEditModal, { type TimeoutExitEditModalType, useTimeInfo } from '@/components/TimeoutExitEditModal'
import MoreActions, { type MoreActionsType } from './Vertical/Player/components/MoreBtn'
import DesktopLyricBtn from './Vertical/Player/components/MoreBtn/DesktopLyricBtn'
import { isOneDriveMusicInfo } from '@/core/oneDrive/utils'
import { PlayDetailBackground } from '@/components/common/PlayDetailBackground'
import StatusBar from '@/components/common/StatusBar'
import AlbumAtmosphere from './AlbumAtmosphere'
import { usePlaybackAppearance } from './playbackAppearance'
import ThemeBackdrop from '@/components/common/ThemeBackdrop'
import RecordArtwork from '../Home/Auralis/RecordArtwork'
import { immersiveDelaySeconds } from './lyricStyles'
import { openOverlaySettings } from '@/plugins/miniplayer'
import ImmersiveDelayControl from './ImmersiveDelayControl'
import { PlayerVisualEffects } from '@/plugins/features/views'
import { useVisualSignal, useVisualTouch } from '@/plugins/features/visualSignal'
import VisualControls, { usePlayerVisualSettings } from './VisualControls'
import LyricStylePicker from './LyricStylePicker'
import SceneTransition from '@/components/common/SceneTransition'
import NativeSeekBar from './NativeSeekBar'
import ThemedSeek from './ThemedSeek'
import { CoverRing } from '@/plugins/features/views'
import { ParticleLyricStage } from '@/plugins/features/views'
import { useVisualRecovery } from './useVisualRecovery'
import { controlOneOs, oneOsBridge, oneOsFrequency, oneOsIcon, oneOsName, oneOsTitle, releaseOneOs, runOneOs, useOneOsPlayback, type OneOsCommand } from '@/plugins/oneOsMedia'
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg'
import Reanimated from 'react-native-reanimated'
import useInterfaceMotion from '@/components/common/useInterfaceMotion'
import { useLyricAppearance, useLyricFocus, type LyricAppearance } from './lyricAppearance'
import LyricInk from './LyricInk'
import { followLyricIndex } from './lyricScroll'

const modes: Array<{ id: LX.AppSetting['player.togglePlayMethod'], name: string, icon: string }> = [
  { id: 'listLoop', name: '列表循环', icon: 'repeat' }, { id: 'random', name: '随机播放', icon: 'shuffle' },
  { id: 'singleLoop', name: '单曲循环', icon: 'repeat-one' }, { id: 'list', name: '顺序播放', icon: 'format-list-numbered' },
]
const clock = (seconds: number) => `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${Math.floor(seconds % 60).toString().padStart(2, '0')}`
const mediaError = (error: unknown) => { toast(error instanceof Error ? error.message : '原车媒体操作失败') }

function Lyrics() {
  const c = useAuralis()
  const appearance = useLyricAppearance(c), motion = useInterfaceMotion()
  const lines = useLrcSet()
  const parsed = useLrcPlay(), playing = useIsPlay(), progress = useProgress()
  // Parser callbacks stop while paused; derive the selected row after a paused
  // seek from the same clock used by the immersive stage.
  const active = Math.max(0, Math.min(lines.length - 1, playing ? parsed.line : getLyricLineAtTime(progress.nowPlayTime * 1000)))
  const size = useSettingValue('playDetail.vertical.style.lrcFontSize') / 10
  const list = useRef<FlatList<Line>>(null)
  const dragging = useRef(false)
  const resume = useRef<ReturnType<typeof setTimeout>>()
  const retry = useRef<ReturnType<typeof setTimeout>>()
  const retries = useRef(0)
  const [contentSize, setContentSize] = useState({ width: 0, height: 0 })
  const follow = useCallback((animated = motion) => {
    if (!dragging.current) followLyricIndex(list.current, lines, active, 0.5, animated)
  }, [active, lines, motion])
  const latestFollow = useRef(follow)
  latestFollow.current = follow
  useEffect(() => {
    retries.current = 0
    follow()
    return () => { clearTimeout(retry.current) }
  }, [follow, appearance.family, appearance.manager, appearance.fontScale, size, contentSize.width, contentSize.height])
  useEffect(() => () => { clearTimeout(resume.current) }, [])
  return <FlatList ref={list} data={lines} keyExtractor={(_, index) => String(index)} contentContainerStyle={{ paddingVertical: 60 }}
    onLayout={() => { retries.current = 0; follow(false) }}
    onContentSizeChange={(width, height) => { setContentSize(previous => previous.width === width && previous.height === height ? previous : { width, height }) }}
    onScrollToIndexFailed={({ index, averageItemLength }) => {
      if (dragging.current || index !== active || !lines.length || list.current?.props.data !== lines || index < 0 || index >= lines.length) return
      list.current?.scrollToOffset({ offset: Math.max(0, index * averageItemLength), animated: false })
      if (retries.current++ < 2) { clearTimeout(retry.current); retry.current = setTimeout(() => { follow(false) }, 100) }
    }}
    onScrollBeginDrag={() => { dragging.current = true; clearTimeout(resume.current); clearTimeout(retry.current) }}
    onScrollEndDrag={() => { resume.current = setTimeout(() => { dragging.current = false; retries.current = 0; latestFollow.current(false) }, 3500) }}
    ListEmptyComponent={<View style={{ minHeight: 240, justifyContent: 'center', alignItems: 'center' }}><Glyph name="lyrics" size={42} color={c.muted} /><Text style={{ color: c.muted, fontSize: 18, marginTop: 18 }}>暂无歌词</Text></View>}
    renderItem={({ item, index }) => <PlayerLyricRow item={item} distance={index - active} size={Math.max(18, size)} appearance={appearance} motion={motion} color={c.muted} />} />
}

function PlayerLyricRow({ item, distance, size, appearance, motion, color }: { item: Line, distance: number, size: number, appearance: LyricAppearance, motion: boolean, color: string }) {
  const transform = useLyricFocus(distance, appearance, motion), selected = distance === 0
  return <Pressable accessibilityRole="button" accessibilityLabel={`跳转到歌词：${item.text}`} accessibilityState={{ selected }}
    onPress={() => { global.app_event.setProgress(Math.max(0, (item.time - getLyricOffset()) / 1000)) }}
    style={{ minHeight: 60, paddingVertical: 14, paddingHorizontal: '7%' }}>
    <Reanimated.View style={transform}>
      <LyricInk text={item.text} font={size} lineHeight={Math.max(30, size * 1.5)} color={selected ? appearance.colors[0] : color} selected={selected} appearance={appearance} />
    </Reanimated.View>
  </Pressable>
}

export default function AuralisPlayer({ componentId, immersed = false, onEnterImmersive }: { componentId: string, immersed?: boolean, onEnterImmersive: () => void }) {
  const c = useAuralis()
  const { width, height } = useWindowSize()
  const { fontScale } = useWindowDimensions()
  const [layoutHeight, setLayoutHeight] = useState(height)
  const [layoutWidth, setLayoutWidth] = useState(width)
  const surface = useRef<View>(null)
  const origin = useRef({ x: 0, y: 0 })
  const down = useRef<{ x: number, y: number, time: number } | null>(null)
  const [headerHeight, setHeaderHeight] = useState(92)
  const [navigationInset, setNavigationInset] = useState(0)
  const lxMusic = usePlayerMusicInfo()
  const { playback: oem, busy: oemBusy } = useOneOsPlayback()
  const music = oem ? { id: oem.id || String(oem.source), name: oneOsTitle(oem), singer: oneOsFrequency(oem) || oem.subtitle, pic: oem.artwork } : lxMusic
  const playInfo = usePlayMusicInfo()
  const track = !oem && playInfo.musicInfo ? 'progress' in playInfo.musicInfo ? playInfo.musicInfo.metadata.musicInfo : playInfo.musicInfo : null
  const lxPlaying = useIsPlay()
  const playing = oem ? oem.connected && oem.playing === true : lxPlaying
  const lxProgress = useProgress(!oem)
  const oemPosition = Math.max(0, (oem?.position ?? 0) / 1000)
  const oemDuration = Math.max(0, (oem?.duration ?? 0) / 1000)
  const progress = oem ? { nowPlayTime: Math.min(oemPosition, oemDuration), maxPlayTime: oemDuration,
    nowPlayTimeStr: clock(Math.min(oemPosition, oemDuration)), maxPlayTimeStr: clock(oemDuration) } : lxProgress
  const sourceControlsDisabled = !!oem && (oemBusy || !oem.controlsAvailable)
  const seekEnabled = progress.maxPlayTime > 0 && (!oem || (oem.source === 1 && !sourceControlsDisabled))
  const status = useStatusText()
  const playbackFailed = !oem && !!status && hasPlaybackFailure()
  const [checkingOffline, setCheckingOffline] = useState(false)
  const mode = useSettingValue('player.togglePlayMethod')
  const lastPage = useSettingValue('playDetail.lastPage')
  const page = oem ? 0 : lastPage
  const globalImmersive = useSettingValue('ui.immersive')
  const playerFullscreen = useSettingValue('ui.playerFullscreen')
  const fullscreenMargin = useSettingValue('ui.fullscreenMargin')
  const immersive = globalImmersive || playerFullscreen
  const spin = useSettingValue('playDetail.isCoverSpin')
  const coverStyle = useSettingValue('playDetail.cover.style')
  const quality = useSettingValue('player.playQuality')
  const equalizerEnabled = useSettingValue('player.equalizerEnabled')
  const remoteSource = getRemoteTrackLabel(track)
  const sourceCaption = oem ? [oneOsName[oem.source], !oem.controlsAvailable ? oem.message || '音源暂未就绪' : ''].filter(Boolean).join(' · ')
    : remoteSource ? [remoteSource, status].filter(Boolean).join(' · ')
    : status || (track?.source === 'local' ? track.meta.subsonic ? 'NAS 曲库' : '本地音乐' : `默认音质 · ${quality.toUpperCase()}`)
  const autoImmersive = useSettingValue('ui.immersiveAutoEnter')
  const lyricScreensaver = useSettingValue('ui.immersiveScreensaver')
  const immersiveDelay = immersiveDelaySeconds(useSettingValue('ui.immersiveEnterDelay'))
  const [interaction, setInteraction] = useState(0)
  const lyricFontSize = useSettingValue('playDetail.vertical.style.lrcFontSize')
  const [sheet, setSheet] = useState(false)
  const [equalizerOpen, setEqualizerOpen] = useState(false)
  const [visualsOpen, setVisualsOpen] = useState(false)
  const [lyricPicker, setLyricPicker] = useState(false)
  const [liked, setLiked] = useState(false)
  const [saving, setSaving] = useState(false)
  const [seek, setSeek] = useState<number | null>(null)
  const seekDragging = useRef(false)
  const [reduceMotion, setReduceMotion] = useState(false)
  const [active, setActive] = useState(AppState.currentState === 'active')
  const appearance = usePlaybackAppearance()
  const visual = usePlayerVisualSettings()
  const playerVisualMode = oem && visual.mode === 'cover-ring' ? 'spectrum' : visual.mode
  const albumShader = !appearance.low && (appearance.background === 'aurora' || appearance.background === 'metal' || appearance.background === 'fluid')
  const recovery = useVisualRecovery('player', immersed ? null : albumShader ? 'album:' + appearance.background + ':' + playerVisualMode : playerVisualMode === 'off' ? null : `${visualsOpen ? 'console' : 'background'}:${playerVisualMode}`)
  const signal = useVisualSignal((playerVisualMode !== 'off' && playerVisualMode !== 'cover-ring' && playerVisualMode !== 'particle-lyrics' && recovery.allowed || c.material === 'nightwave' || c.material === 'collage')
    && playing && active && !reduceMotion, visual.smoothing)
  const visualTouch = useVisualTouch(reduceMotion)
  const visualStatus = visual.mode === 'off' ? '可视化已关闭' : visual.mode === 'particle-lyrics' && !oem ? '左右滑动封面，让粒子聚成歌词' : visual.mode === 'cover-ring' && !oem ? '左右拖动封面，选择曲目后点播放' : reduceMotion ? '已按系统设置减少动态效果' : !playing ? '播放音乐后显示实时视效' : signal.error ?? (signal.state === 'live' ? signal.micSignal ? '实时音频 · 车机麦克风' : signal.usbSignal ? '实时音频 · U 盘文件' : oem ? '实时音频 · 车机输出' : '实时音频 · LX 播放' : signal.state === 'quiet' ? oem ? '车机当前未提供可分析的音频信号' : '当前音频较安静' : '正在等待播放信号')
  const queue = useRef<PlayerPlaylistType>(null)
  const add = useRef<MusicAddModalType>(null)
  const timer = useRef<TimeoutExitEditModalType>(null)
  const more = useRef<MoreActionsType>(null)
  const isOneDrive = isOneDriveMusicInfo(track)
  const showSongActions = !!track && (track.source !== 'local' || isOneDrive)
  const downloadEnabled = useSettingValue('download.enable')
  const shareEnabled = useSettingValue('menu.share')
  const songDetailEnabled = useSettingValue('menu.songDetail')
  const hasSongActions = track?.source === 'wy' || shareEnabled || (!isOneDrive && (downloadEnabled || songDetailEnabled))
  const timeInfo = useTimeInfo()
  const angle = useRef(new Animated.Value(0)).current
  const landscape = width > height
  const shortWide = width >= 700 && width >= 2.1 * height
  const compact = width < 500 * Math.max(1, fontScale)
  const inset = immersive ? fullscreenMargin : 0
  const composition = playerComposition(c.material)
  const warm = c.material === 'ember'
  const cobalt = composition === 'disc'
  const collage = composition === 'panel'
  const record = composition === 'sleeve'
  const cinema = composition === 'wide'
  const deck = composition === 'deck'
  const cold = composition === 'wave' || cobalt
  const splitPanel = collage || cinema || record || deck
  const themed = warm || cold || collage || record || deck
  const useProgressDesign = themed || cinema
  const centered = cold || record || c.material === 'ceramic'
  const roundCover = coverStyle === 'vinyl' || cold
  const wideHeight = Math.max(120, layoutHeight - headerHeight - inset * 2 - (immersive ? navigationInset : 0))
  const wideMediaWidth = Math.min((width - inset * 2 - 44) * 0.46, 640)
  const coverSize = shortWide ? Math.max(92, Math.min(wideMediaWidth - 12, (wideHeight - 22) / (cinema ? 0.61 : 1), 440)) : Math.max(128, Math.min(landscape ? width * (cinema ? 0.49 : 0.35) : width * (cinema ? 0.91 : record ? 0.74 : collage ? 0.55 : 0.62),
    landscape ? (cinema ? (height - 126) * 1.5 : height - 126) - inset * 2 : compact ? height * (cinema ? 0.42 : 0.29) : height * (cinema ? 0.59 : 0.41), cinema ? 780 : 490))
  const coverHeight = cinema ? Math.round(coverSize * 0.61) : coverSize
  const coverRadius = roundCover && !cinema ? coverSize / 2 : record ? 8 : c.radius
  const bodyWidth = shortWide ? Math.min(width - 64 - inset * 2 - wideMediaWidth, 640) : landscape ? Math.min(width * (cinema ? 0.43 : 0.48) - inset * 2, 580)
    : Math.min(width - (compact ? 30 : 44) - inset * 2, cinema ? 690 : splitPanel ? 560 : 510)
  const material = { backgroundColor: c.raised, borderColor: c.border }
  const circle = [s.circle, material, (compact || shortWide) && { width: 48, minHeight: 48 }]
  const currentMode = modes.find(item => item.id === mode) ?? modes[0]
  const setPage = (value: 0 | 1) => { updateSetting({ 'playDetail.lastPage': value }) }
  const stepTrack = (direction: 'NEXT' | 'PREVIOUS') => {
    if (oem) send(direction)
    else return direction === 'NEXT' ? playNext() : playPrev()
  }
  const send = (command: OneOsCommand) => { void controlOneOs(command).catch(mediaError) }
  const changePosition = (position: number) => {
    if (!oem) global.app_event.setProgress(position)
    else if (oem.source === 1 && oneOsBridge) void runOneOs(() => oneOsBridge!.seek(Math.round(position * 1000))).catch(mediaError)
  }
  const stepRef = useRef(stepTrack)
  stepRef.current = stepTrack
  const swipe = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dx) > 28 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.5,
    onPanResponderRelease: (_, gesture) => { if (gesture.dx < -45) stepRef.current('NEXT'); else if (gesture.dx > 45) stepRef.current('PREVIOUS') },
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
    if (cinema || immersed || !spin || !appearance.coverAnimation || !playing || !active || reduceMotion || coverStyle !== 'vinyl' || page === 1) return
    const animation = Animated.loop(Animated.timing(angle, { toValue: 1, duration: 24000, easing: Easing.linear, useNativeDriver: true }))
    animation.start()
    return () => { animation.stop() }
  }, [cinema, immersed, spin, appearance.coverAnimation, playing, active, reduceMotion, coverStyle, page, angle])
  useEffect(() => {
    if (oem || immersed || !autoImmersive || lyricScreensaver || !playing || !active || sheet || equalizerOpen || visualsOpen || lyricPicker) return
    const timeout = setTimeout(onEnterImmersive, immersiveDelay * 1000)
    return () => { clearTimeout(timeout) }
  }, [!!oem, immersed, autoImmersive, lyricScreensaver, immersiveDelay, playing, active, sheet, equalizerOpen, visualsOpen, lyricPicker, interaction, onEnterImmersive])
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

  const artworkScale = appearance.low ? Math.max(1, coverSize * PixelRatio.get() / 384) : 1
  const cover = <View style={{ width: coverSize, height: coverHeight }} {...swipe.panHandlers}>
    <Pressable accessibilityRole="button" accessibilityLabel={oem ? '播放设置' : '切换到歌词'} accessibilityHint={oem?.source === 3 ? '左右滑动搜台' : '左右滑动切歌，长按打开播放设置'} onPress={() => { if (oem) setSheet(true); else setPage(1) }} onLongPress={() => { setSheet(true) }}>
      <Animated.View style={[{ width: coverSize, height: coverHeight, borderRadius: coverRadius, overflow: 'hidden',
        backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' }, coverStyle === 'vinyl' && !cinema && { transform: [{ rotate: angle.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }]}>
        {music.pic ? <Image url={music.pic} style={{ width: coverSize / artworkScale, height: coverHeight / artworkScale, borderRadius: coverRadius / artworkScale, backgroundColor: c.surface, transform: [{ scale: artworkScale }] }} />
          : oem ? <View style={{ width: coverSize, height: coverHeight, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.border,
            backgroundColor: c.surface, borderRadius: coverRadius }}>
            {oem.source === 3 && oneOsFrequency(oem) ? <Text numberOfLines={1} style={[compact ? musicType.heading : musicType.readout, { color: c.gold }]}>{oneOsFrequency(oem)}</Text>
              : <Glyph name={oneOsIcon[oem.source]} color={c.gold} size={68} />}
          </View> : <RecordArtwork size={Math.min(coverSize, coverHeight)} square={!roundCover && !cinema} />}
        {coverStyle === 'vinyl' && !cinema && <View pointerEvents="none" style={{ position: 'absolute', width: 18, height: 18, borderRadius: 9, top: coverSize / 2 - 9, left: coverSize / 2 - 9, backgroundColor: c.background, borderWidth: 3, borderColor: c.border }} />}
      </Animated.View>
      {cobalt && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: coverRadius, borderWidth: 2, borderColor: c.gold }]}>
        <View style={{ margin: 6, flex: 1, borderRadius: coverRadius, borderWidth: 1, borderColor: c.border }} />
      </View>}
    </Pressable>
  </View>
  const positionLabel = seek == null ? progress.nowPlayTimeStr : clock(seek)
  const fraction = progress.maxPlayTime > 0 ? Math.max(0, Math.min(1, (seek ?? progress.nowPlayTime) / progress.maxPlayTime)) : 0
  const seekBar = (plain = false) => <NativeSeekBar accessibilityLabel="播放进度" accessibilityRole="adjustable" accessibilityValue={{ min: 0, max: Math.max(1, progress.maxPlayTime), now: seek ?? progress.nowPlayTime }} accessibilityState={{ disabled: !seekEnabled }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={event => { if (seekEnabled) changePosition(Math.max(0, Math.min(progress.maxPlayTime, progress.nowPlayTime + (event.nativeEvent.actionName === 'increment' ? 10 : -10)))) }}
        style={useProgressDesign && !plain ? StyleSheet.absoluteFill : { flex: 1, height: 48 }} minimumValue={0} maximumValue={Math.max(1, progress.maxPlayTime)} value={seek ?? progress.nowPlayTime}
        minimumTrackTintColor={useProgressDesign && !plain ? 'transparent' : c.gold} maximumTrackTintColor={useProgressDesign && !plain ? 'transparent' : c.muted} thumbTintColor={cobalt && !plain ? 'transparent' : c.gold} disabled={!seekEnabled}
        onRNCSliderSlidingStart={event => { seekDragging.current = true; setSeek(event.nativeEvent.value) }}
        onChange={({ nativeEvent }) => {
          if (!nativeEvent.fromUser) return
          if (seekDragging.current) setSeek(nativeEvent.value)
          else changePosition(nativeEvent.value)
        }}
        onRNCSliderSlidingComplete={event => { seekDragging.current = false; if (seekEnabled) changePosition(event.nativeEvent.value); setSeek(null) }} />
  const currentTime = <Text style={[musicType.number, s.time, { color: c.muted }]}>{positionLabel}</Text>
  const duration = <Text style={[musicType.number, s.time, { color: c.muted }]}>{progress.maxPlayTimeStr}</Text>
  const transportKey = themed && !deck ? [circle, s.bareKey] : circle
  const favorite = <Action label={liked ? '从我喜欢移除' : '加入我喜欢'} icon={liked ? 'favorite' : 'favorite-border'}
    iconSize={26} disabled={!track || saving} onPress={() => { void toggleLike() }} style={themed ? [circle, s.outlineKey] : circle} />
  const modeKey = <Action label={warm && mode === 'random' ? '切换循环方式' : currentMode.name}
    icon={warm && mode === 'random' ? 'repeat' : currentMode.icon} iconSize={27} onPress={cycle} style={transportKey} />
  const queueKey = <Action label="播放队列" icon="queue-music" iconSize={28} onPress={() => { queue.current?.show() }} style={transportKey} />
  const sourceKey = oem && <Action label="浏览原车媒体" icon={oem.source === 3 ? 'radio' : 'queue-music'} iconSize={26}
    onPress={() => { setNavActiveId('nav_oem_media'); void pop(componentId) }} style={transportKey} />
  const addToPlaylist = () => { if (track) add.current?.show({ musicInfo: track, listId: playInfo.listId ?? '', isMove: false }) }
  const continueOffline = async () => {
    if (checkingOffline) return
    setCheckingOffline(true)
    try {
      if (!await playAvailableOffline() && hasPlaybackFailure()) toast('当前队列没有可离线播放的歌曲')
    } catch {
      toast('暂时无法打开离线歌曲')
    } finally { setCheckingOffline(false) }
  }
  const equalizerButton = <Pressable accessibilityRole="button" accessibilityLabel="EQ 音效" accessibilityState={{ selected: equalizerEnabled }}
    onPress={() => { setEqualizerOpen(true) }} style={({ pressed }) => [s.eqKey, {
      backgroundColor: equalizerEnabled ? c.gold : c.surface, borderColor: equalizerEnabled ? c.gold : c.border, opacity: pressed ? 0.72 : 1,
    }]}>
    <Text style={[musicType.label, { color: equalizerEnabled ? c.onGold : c.text }]}>EQ</Text>
  </Pressable>
  const controls = <View style={[
    { width: bodyWidth, flexShrink: 0, paddingTop: landscape || page === 1 ? 0 : compact ? 16 : 26 },
    splitPanel && { backgroundColor: collage ? c.raised : c.surface, borderColor: c.border, borderWidth: StyleSheet.hairlineWidth,
      borderRadius: c.radius, padding: compact || shortWide ? 12 : 20 },
  ]}>
    <View style={s.identity}>
      <Pressable accessibilityRole="button" accessibilityLabel="播放设置" onLongPress={() => { setSheet(true) }} onPress={() => { setSheet(true) }}
        style={{ flex: 1, minHeight: compact || shortWide ? 52 : 70, justifyContent: 'center' }}>
        <TitleReveal trackId={music.id ?? ''} numberOfLines={shortWide ? 1 : 2} style={[compact || shortWide ? musicType.heading : cinema || collage || record ? musicType.display : musicType.heading,
          { textAlign: centered ? 'center' : 'left', color: c.text }]}>{music.name || '选择歌曲开始播放'}</TitleReveal>
        <Text numberOfLines={1} style={[musicType.body, { textAlign: centered ? 'center' : 'left', color: c.muted, marginTop: 3 }]}>{music.singer || '未知歌手'}</Text>
        {shortWide && <Text accessibilityLiveRegion="polite" numberOfLines={playbackFailed ? 2 : 1}
          style={[musicType.detail, { color: playbackFailed ? c.gold : c.muted, textAlign: centered ? 'center' : 'left' }]}>{sourceCaption}</Text>}
      </Pressable>
      {warm && !oem && favorite}
      {shortWide && equalizerButton}
    </View>
    {!shortWide && <View style={s.audioTools}>
      <Text accessibilityLiveRegion="polite" numberOfLines={playbackFailed ? undefined : 1}
        style={[musicType.detail, { flex: 1, color: playbackFailed ? c.gold : c.muted }]}>{sourceCaption}</Text>
      {equalizerButton}
    </View>}
    {playbackFailed && <View style={s.recoveryActions}>
      <Pressable accessibilityRole="button" onPress={play}
        style={({ pressed }) => [s.recoveryKey, { backgroundColor: c.gold, opacity: pressed ? 0.7 : 1 }]}>
        <Text style={{ color: c.onGold, fontSize: 14, fontWeight: '600' }}>重试原曲</Text>
      </Pressable>
      <Pressable accessibilityRole="button" disabled={checkingOffline} onPress={() => { void continueOffline() }}
        style={({ pressed }) => [s.recoveryKey, { backgroundColor: c.raised, opacity: pressed || checkingOffline ? 0.68 : 1 }]}>
        <Text style={{ color: c.text, fontSize: 14, fontWeight: '600' }}>{checkingOffline ? '正在检查队列' : '播放离线可用歌曲'}</Text>
      </Pressable>
    </View>}
    {warm && !oem && !shortWide && <View style={s.actions}>
      {[
        { label: '收藏到歌单', text: '收藏', icon: 'playlist-add', onPress: addToPlaylist, disabled: !track },
        { label: '播放队列', text: '队列', icon: 'queue-music', onPress: () => { queue.current?.show() } },
        { label: '视效控制台', text: '视效', icon: 'graphic-eq', onPress: () => { setVisualsOpen(true) } },
      ].map(item => <Pressable key={item.label} accessibilityRole="button" accessibilityLabel={item.label} accessibilityState={{ disabled: item.disabled }} disabled={item.disabled}
        onPress={item.onPress} style={[s.actionPill, { backgroundColor: c.surface, borderColor: c.border, opacity: item.disabled ? 0.5 : 1 }]}>
        <Glyph name={item.icon} color={c.gold} size={20} /><Text numberOfLines={1} style={{ flexShrink: 1, color: c.text, fontSize: 14 }}>{item.text}</Text>
      </Pressable>)}
    </View>}
    {(!oem || oemDuration > 0) && (useProgressDesign ? <>
      <ThemedSeek signal={signal} fraction={fraction}>{seekBar()}</ThemedSeek>
      <View style={s.timeline}>{currentTime}{duration}</View>
    </> : <View style={s.progress}>{currentTime}{seekBar()}{duration}</View>)}
    <View style={[s.transport, cinema && { backgroundColor: c.raised, borderRadius: c.radius, paddingVertical: 5 },
      { gap: compact || shortWide ? Math.max(0, Math.min(12, (bodyWidth - (splitPanel ? 24 : 0) - 256) / 4)) : 22, marginVertical: shortWide ? 4 : compact ? 10 : 18 }]}>
      {oem ? sourceKey : warm ? <Action label={mode === 'random' ? '退出随机播放' : '随机播放'} icon="shuffle" iconSize={26}
        onPress={() => { updateSetting({ 'player.togglePlayMethod': mode === 'random' ? 'listLoop' : 'random' }) }} style={transportKey} />
        : cold ? modeKey : favorite}
      <Action label={oem?.source === 3 ? '向低频搜台' : '上一首'} icon="skip-previous" iconSize={32} disabled={sourceControlsDisabled} onPress={() => { stepTrack('PREVIOUS') }} style={transportKey} />
      <Action label={playing ? '暂停' : '播放'} icon={playing ? 'pause' : 'play-arrow'} iconSize={40} disabled={!music.id || sourceControlsDisabled}
        onPress={() => { if (oem) send(playing ? 'PAUSE' : 'PLAY'); else togglePlay() }}
        accent style={[
          cobalt && { borderWidth: 3, borderColor: c.border, elevation: 4 },
          { width: compact || shortWide ? Math.min(64, Math.max(48, bodyWidth - (splitPanel ? 24 : 0) - 192)) : cinema ? 100 : 76,
            minHeight: compact || shortWide ? 56 : 76, borderRadius: deck || cinema || collage ? c.radius : 40 }]} />
      <Action label={oem?.source === 3 ? '向高频搜台' : '下一首'} icon="skip-next" iconSize={32} disabled={sourceControlsDisabled} onPress={() => { stepTrack('NEXT') }} style={transportKey} />
      {!oem && (cold ? queueKey : modeKey)}
    </View>
    {!shortWide && !themed && !oem && <View style={s.bottom}>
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
  }} style={{ flex: 1, padding: inset, backgroundColor: c.background }}>
    {appearance.background === 'theme' && !appearance.low && <PlayDetailBackground />}
    {c.collection && appearance.background === 'theme' && !appearance.low && <ThemeBackdrop player artwork={music.pic} />}
    <AlbumAtmosphere pic={music.pic} background={albumShader && !recovery.allowed ? 'cover' : undefined} active={playing && active && !immersed && !sheet && !equalizerOpen && !visualsOpen && !lyricPicker} reduced={reduceMotion} />
    {!visualsOpen && recovery.allowed && playerVisualMode !== 'cover-ring' && <PlayerVisualEffects width={layoutWidth} height={layoutHeight} signal={signal}
      mode={playerVisualMode} colors={visual.colors} gain={visual.gain} glow={visual.glow} opacity={page === 1 ? visual.opacity * 0.25 : visual.opacity}
      touch={visual.touch ? visualTouch : undefined} animate={playing && active && !reduceMotion} />}
    {!music.pic && c.collection?.id === 'auralis' && <View pointerEvents="none" style={StyleSheet.absoluteFill}><Svg width="100%" height="100%"><Defs><RadialGradient id="ambient" cx="0" cy="0.8" rx="1" ry="0.8"><Stop offset="0" stopColor="#245759" stopOpacity="0.42" /><Stop offset="1" stopColor="#080d13" stopOpacity="0" /></RadialGradient></Defs><Rect width="100%" height="100%" fill="url(#ambient)" /></Svg></View>}
    <View onLayout={({ nativeEvent }) => { setHeaderHeight(nativeEvent.layout.height) }} style={[s.header, {
      gap: compact || shortWide ? 8 : 14, paddingTop: (immersive ? 0 : StatusBar.currentHeight) + (shortWide ? 6 : 22), paddingBottom: shortWide ? 6 : 16 }]}>
      <Action label="收起播放器" icon={cold ? 'arrow-back' : 'expand-more'} onPress={() => { void pop(componentId) }} style={themed ? [circle, s.outlineKey] : circle} />
      {oem ? <Text numberOfLines={1} style={[musicType.title, { flex: 1, textAlign: 'center', color: c.text }]}>{oneOsName[oem.source]}</Text>
        : warm ? <View style={[s.playerSwitch, { backgroundColor: c.surface, borderColor: c.border }]}>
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
      {cold && !oem && favorite}
      {shortWide && !oem && (warm || !themed) && <>
        <Action label="收藏到歌单" icon="playlist-add" disabled={!track} onPress={addToPlaylist} style={circle} />
        <Action label="播放队列" icon="queue-music" onPress={() => { queue.current?.show() }} style={circle} />
        {warm && <Action label="视效控制台" icon="graphic-eq" onPress={() => { setVisualsOpen(true) }} style={circle} />}
      </>}
      {shortWide && !oem && !warm && page === 0 &&
        <Action label="显示歌词" icon="lyrics" onPress={() => { setPage(1) }} style={circle} />}
      {!oem && <Action label="进入沉浸歌词" icon="auto-awesome" onPress={onEnterImmersive} style={themed ? [circle, s.outlineKey] : circle} />}
      {oem ? <Action label="更多播放设置" icon="more-horiz" onPress={() => { setSheet(true) }} style={circle} />
        : themed ? cold && page === 1 ? <Action label="显示封面" icon="album" onPress={() => { setPage(0) }} style={[circle, s.outlineKey]} />
        : <Action label="更多播放设置" icon="more-horiz" onPress={() => { setSheet(true) }} style={[circle, s.outlineKey]} />
        : page === 1 && <Action label="显示封面" icon="album" onPress={() => { setPage(0) }} style={circle} />}
    </View>
    <SceneTransition sceneKey={`player-${page}`} duration={180}>
    {visual.mode === 'particle-lyrics' && recovery.allowed && !oem ? <ParticleLyricStage active={active} width={Math.max(240, Math.min(layoutWidth, width) - inset * 2)}
      height={Math.max(180, Math.min(layoutHeight, height) - headerHeight - inset * 2 - 16 - (immersive ? navigationInset : 0))}
      picture={music.pic} title={music.name ?? '暂无播放'} singer={music.singer ?? ''} caption={sourceCaption ?? ''}
      trackId={lxMusic.id} expectedLyric={lxMusic.lrc} onCoverStep={async direction => { await stepTrack(direction); return playerState.musicInfo.id }}
      transport={<View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 18 }}>
        <Action label="上一首" icon="skip-previous" onPress={() => { stepTrack('PREVIOUS') }} />
        <Action label={playing ? '暂停' : '播放'} icon={playing ? 'pause' : 'play-arrow'} accent onPress={() => { void togglePlay() }} />
        <Action label="下一首" icon="skip-next" onPress={() => { stepTrack('NEXT') }} />
      </View>}
      tools={<>{favorite}{modeKey}{queueKey}{equalizerButton}</>}
      seek={<View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>{currentTime}{seekBar(true)}{duration}</View>} />
      : shortWide ? <View style={[s.wideStage, { height: wideHeight }]}>
      <View style={{ width: wideMediaWidth, height: '100%', alignItems: 'center', justifyContent: 'center' }}>
        {page === 1 && !oem ? <View style={s.wideLyrics}><Lyrics /></View>
          : visual.mode === 'cover-ring' && recovery.allowed && !oem && music.id
            ? <CoverRing width={wideMediaWidth} height={Math.max(120, wideHeight - 16)}
              current={{ id: music.id, title: music.name, picture: music.pic }} reduced={reduceMotion} />
            : cover}
      </View>
      <ScrollView style={{ width: bodyWidth, flexGrow: 0 }} contentContainerStyle={s.wideControls}>{controls}</ScrollView>
    </View> : page === 1 ? <View style={{ height: Math.max(0, Math.min(layoutHeight, height) - headerHeight - inset * 2), paddingBottom: 22 + (immersive ? navigationInset : 0), alignItems: 'center' }}><View style={{ flex: 1, minHeight: 0, width: '92%', overflow: 'hidden' }}><Lyrics /></View>{controls}</View>
      : <ScrollView contentContainerStyle={[s.content, landscape && s.landscape, { minHeight: Math.max(0, height - headerHeight - inset * 2),
        gap: landscape ? cinema ? 18 : 30 : collage ? 18 : cinema ? 10 : 2, paddingTop: landscape ? 0 : compact ? 10 : 24, paddingBottom: compact ? 16 : 30 }]}>
        {visual.mode === 'cover-ring' && recovery.allowed && !oem && music.id
          ? <CoverRing width={Math.min(landscape ? width * 0.45 : width - 32 - inset * 2, 700)} height={Math.max(210, coverHeight)}
            current={{ id: music.id, title: music.name, picture: music.pic }} reduced={reduceMotion} />
          : cover}
        {controls}
      </ScrollView>}
    </SceneTransition>
    <Sheet visible={sheet} title="播放设置" onClose={() => { setSheet(false) }}>
      {oem ? <>
        <Choice label="返回 LX 播放队列" detail="暂停原车音源并显示此前的 LX 曲目" onPress={() => { setSheet(false); void releaseOneOs() }} />
        <Choice label={immersive ? '退出全屏' : '全屏播放'} onPress={() => { setSheet(false); toggleFullscreen() }} />
        <Choice label="视效控制台" onPress={() => { setSheet(false); setVisualsOpen(true) }} />
      </> : <>
      {themed && <Choice label={immersive ? '退出全屏' : '全屏播放'} onPress={() => { setSheet(false); toggleFullscreen() }} />}
      {(cold || collage || record || deck) && <Choice label="收藏到歌单" disabled={!track} onPress={() => { setSheet(false); addToPlaylist() }} />}
      {(collage || record || deck) && <Choice label="播放队列" onPress={() => { setSheet(false); queue.current?.show() }} />}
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
      <DesktopLyricBtn auralis />
      {showSongActions && hasSongActions && <Choice label="歌曲操作" onPress={() => {
        setSheet(false)
        requestAnimationFrame(() => { more.current?.show() })
      }} />}
      {showSongActions && !isOneDrive && <Choice label="歌曲评论" onPress={() => {
        setSheet(false)
        void navigations.pushCommentScreen(componentId)
      }} />}
      </>}
    </Sheet>
    <VisualControls visible={visualsOpen} onClose={() => { setVisualsOpen(false) }} settings={visual} signal={signal} status={visualStatus}
      recovery={recovery}
      onEnterLyrics={oem ? undefined : () => { setVisualsOpen(false); onEnterImmersive() }} onChooseLyrics={() => { setVisualsOpen(false); setLyricPicker(true) }} />
    {equalizerOpen && <EqualizerSheet quick original={!!oem} onClose={() => { setEqualizerOpen(false) }} />}
    <LyricStylePicker visible={lyricPicker} onClose={() => { setLyricPicker(false) }} />
    <PlayerPlaylist ref={queue} /><MusicAddModal ref={add} /><TimeoutExitEditModal ref={timer} timeInfo={timeInfo} />
    <MoreActions ref={more} componentId={componentId} presentation="sheet" />
  </View>
}
const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 22, paddingBottom: 16 }, circle: { borderRadius: 28 },
  content: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22, paddingBottom: 42 }, landscape: { flexDirection: 'row', gap: 40, paddingBottom: 22 },
  wideStage: { flexDirection: 'row', justifyContent: 'center', paddingHorizontal: 20, gap: 20 },
  wideLyrics: { flex: 1, alignSelf: 'stretch', overflow: 'hidden' },
  wideControls: { flexGrow: 1, justifyContent: 'center', paddingVertical: 4 },
  progress: { flexDirection: 'row', alignItems: 'center', gap: 8 }, time: { minWidth: 44, textAlign: 'center' },
  transport: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 18, marginBottom: 18 },
  bottom: { flexDirection: 'row', gap: 14, alignItems: 'center' }, source: { flex: 1, minHeight: 54, borderRadius: 28, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  audioTools: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  eqKey: { minWidth: 56, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 1 },
  recoveryActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  recoveryKey: { minHeight: 48, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 12 },
  actions: { flexDirection: 'row', gap: 7, marginTop: 7 },
  actionPill: { flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 4, borderWidth: 1, borderRadius: 14 },
  timeline: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 9 },
  bareKey: { backgroundColor: 'transparent', borderWidth: 0 },
  outlineKey: { backgroundColor: 'transparent' },
  playerSwitch: { flex: 1, flexDirection: 'row', padding: 4, borderWidth: 1, borderRadius: 18, alignSelf: 'center' },
  switchItem: { flex: 1, minHeight: 48, borderRadius: 14, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 5 },
})
