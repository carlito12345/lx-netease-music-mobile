import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AccessibilityInfo, AppState, BackHandler, Image, Pressable, StatusBar, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import Svg, { Defs, G, Image as SvgImage, LinearGradient, Mask, Rect, Stop } from 'react-native-svg'
import { updateSetting } from '@/core/common'
import { playNext, playPrev, togglePlay } from '@/core/player/player'
import { toggleTranslation } from '@/core/lyric'
import { useIsPlay, usePlayerMusicInfo, useProgress, useStatusText } from '@/store/player/hook'
import { useSettingValue } from '@/store/setting/hook'
import { useAuralis } from '@/theme/auralis'
import { getNavigationBottomInset } from '@/utils/nativeModules/utils'
import PlayerPlaylist, { type PlayerPlaylistType } from '@/components/player/PlayerPlaylist'
import { Choice, Glyph, Sheet } from '../Home/Auralis/Primitives'
import RecordArtwork from '../Home/Auralis/RecordArtwork'
import ThemeCenter from '../Home/Auralis/ThemeCenter'
import NativeSeekBar from './NativeSeekBar'
import StageLyrics from './StageLyrics'
import LyricStylePicker from './LyricStylePicker'
import LyricAtmosphere from './LyricAtmosphere'
import { LYRIC_STYLES, RIPPLE_MATERIALS, lyricPalette, resolveRippleMaterial } from './lyricStyles'

function Cover({ pic, size }: { pic: string | null | undefined, size: number }) {
  return <View style={{ width: size, height: size, borderRadius: size * 0.13, overflow: 'hidden' }}>{pic ? <Image source={{ uri: pic }} style={{ width: size, height: size }} /> : <RecordArtwork size={size} square />}</View>
}

export default function ImmersiveLyricStage({ onExit = () => { updateSetting({ 'ui.immersivePlayer': false }) } }: { componentId: string, onExit?: () => void }) {
  const theme = useAuralis()
  const style = useSettingValue('ui.immersiveLyricStyle')
  const material = resolveRippleMaterial(useSettingValue('ui.immersiveRippleMaterial'))
  const follow = useSettingValue('ui.immersiveFollowTheme')
  const font = useSettingValue('playDetail.vertical.style.lrcFontSize')
  const translation = useSettingValue('player.isShowLyricTranslation')
  const margin = useSettingValue('ui.fullscreenMargin')
  const c = useMemo(() => lyricPalette(theme, style, follow, material), [theme.background, theme.surface, theme.raised, theme.text, theme.muted, theme.border, theme.gold, theme.onGold, theme.isDark, theme.collection, style, follow, material])
  const window = useWindowDimensions()
  const [box, setBox] = useState({ width: window.width, height: window.height })
  const compact = box.width < 500 || box.height < 550
  const landscape = box.width > box.height
  const music = usePlayerMusicInfo()
  const playing = useIsPlay()
  const progress = useProgress()
  const status = useStatusText()
  const [time, setTime] = useState(new Date())
  const [foreground, setForeground] = useState(AppState.currentState === 'active')
  const [reduced, setReduced] = useState(false)
  const [screenReader, setScreenReader] = useState(false)
  const [inset, setInset] = useState(0)
  const [controls, setControls] = useState(false)
  const [stylesOpen, setStylesOpen] = useState(false)
  const [materialsOpen, setMaterialsOpen] = useState(false)
  const [themesOpen, setThemesOpen] = useState(false)
  const [settings, setSettings] = useState(false)
  const [seek, setSeek] = useState<number | null>(null)
  const seekDragging = useRef(false)
  const touchStart = useRef<{ x: number, y: number, at: number } | null>(null)
  const hideTimer = useRef<ReturnType<typeof setTimeout>>()
  const queue = useRef<PlayerPlaylistType>(null)
  const fade = useSharedValue(0)
  const show = useCallback(() => {
    clearTimeout(hideTimer.current)
    setControls(true)
    hideTimer.current = setTimeout(() => { if (!seekDragging.current) setControls(false) }, 4500)
  }, [])
  useEffect(() => {
    let mounted = true
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (mounted) setReduced(value) })
    void AccessibilityInfo.isScreenReaderEnabled().then(value => { if (mounted) setScreenReader(value) })
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced)
    const reader = AccessibilityInfo.addEventListener('screenReaderChanged', setScreenReader)
    const app = AppState.addEventListener('change', value => { setForeground(value === 'active') })
    const timer = setInterval(() => { setTime(new Date()) }, 15000)
    return () => { mounted = false; motion.remove(); reader.remove(); app.remove(); clearInterval(timer); clearTimeout(hideTimer.current) }
  }, [])
  useEffect(() => {
    let mounted = true
    void getNavigationBottomInset().then(value => { if (mounted) setInset(value) })
    return () => { mounted = false }
  }, [window.width, window.height])
  useEffect(() => {
    clearTimeout(hideTimer.current); setControls(false)
  }, [style])
  const visible = controls || screenReader
  useEffect(() => { fade.set(() => withTiming(visible ? 1 : 0, { duration: reduced ? 0 : 180, easing: Easing.bezier(0.23, 1, 0.32, 1) })) }, [visible, reduced, fade])
  const controlStyle = useAnimatedStyle(() => ({ opacity: fade.get() }))
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stylesOpen || materialsOpen || themesOpen || settings) return false
      onExit()
      return true
    })
    return () => { back.remove() }
  }, [onExit, stylesOpen, materialsOpen, themesOpen, settings])

  const gutter = Math.max(margin, style === 'depth' ? box.width * 0.10 : compact ? 28 : 52)
  const systemTop = StatusBar.currentHeight ?? 0
  const stageTop = systemTop + (style === 'ripple' ? Math.max(margin, 20) : Math.max(margin + 64, 72, Math.min(80, box.height * 0.075)))
  const clock = `${String(time.getHours()).padStart(2, '0')}:${String(time.getMinutes()).padStart(2, '0')}`
  const identity = (size: number, largeClock: boolean) => <Pressable accessibilityRole="button" accessibilityLabel={`${music.name || '选择歌曲'}，${music.singer || '未知歌手'}，显示播放控制`} onPress={show} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: compact ? 14 : 22 }}>
    <Cover pic={music.pic} size={size} />
    <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={2} style={{ color: c.text, fontSize: compact ? 16 : 22, fontWeight: '600' }}>{music.name || '选择歌曲'}</Text><Text numberOfLines={1} style={{ color: c.muted, fontSize: compact ? 12 : 15, marginTop: 6 }}>{music.singer || '未知歌手'}</Text></View>
    <Text accessibilityLabel={`当前时间 ${clock}`} style={{ color: c.text, fontSize: largeClock ? compact ? 42 : 64 : compact ? 30 : 42, fontWeight: '300', fontVariant: ['tabular-nums'], flexShrink: 0 }}>{clock}</Text>
  </Pressable>
  const lyrics = <StageLyrics palette={c} style={style} reduced={reduced} foreground={foreground} compact={compact} onReveal={show} />
  const coverSize = Math.max(76, Math.min(landscape ? box.height * 0.43 : box.height * 0.25, box.width * 0.50, 270))
  const album = <Pressable accessibilityRole="button" accessibilityLabel="显示播放控制" onPress={show} style={{ alignItems: 'center', paddingBottom: 12 }}>
    {style === 'pet' ? <Image source={require('@/resources/themes/lyric-puppy.png')} resizeMode="contain" style={{ width: coverSize * 1.2, height: coverSize * 1.1 }} /> : <View style={{ width: coverSize * 1.2, height: coverSize, overflow: 'hidden' }}>
      {music.pic ? <Svg pointerEvents="none" width={coverSize * 1.2} height={coverSize}>
        <Defs>
          <LinearGradient id="album-edge" x1="0%" y1="0%" x2="0%" y2="100%"><Stop offset="0" stopColor="white" stopOpacity={0} /><Stop offset="0.18" stopColor="white" /><Stop offset="0.35" stopColor="white" /><Stop offset="1" stopColor="white" stopOpacity={0} /></LinearGradient>
          <LinearGradient id="album-sides" x1="0%" y1="0%" x2="100%" y2="0%"><Stop offset="0" stopColor="white" stopOpacity={0} /><Stop offset="0.20" stopColor="white" /><Stop offset="0.80" stopColor="white" /><Stop offset="1" stopColor="white" stopOpacity={0} /></LinearGradient>
          <Mask id="album-vertical" x="0" y="0" width={coverSize * 1.2} height={coverSize} maskUnits="userSpaceOnUse"><Rect width={coverSize * 1.2} height={coverSize} fill="url(#album-edge)" /></Mask>
          <Mask id="album-horizontal" x="0" y="0" width={coverSize * 1.2} height={coverSize} maskUnits="userSpaceOnUse"><Rect width={coverSize * 1.2} height={coverSize} fill="url(#album-sides)" /></Mask>
        </Defs>
        <G mask="url(#album-vertical)"><SvgImage href={{ uri: music.pic }} width={coverSize * 1.2} height={coverSize} preserveAspectRatio="xMidYMid slice" mask="url(#album-horizontal)" /></G>
      </Svg> : <View style={{ alignSelf: 'center' }}><Cover pic={null} size={coverSize} /></View>}
    </View>}
    <Text numberOfLines={2} style={{ color: c.text, fontSize: compact ? 18 : 24, fontWeight: '600', marginTop: style === 'pet' ? 12 : 2, textAlign: 'center' }}>{music.name || '选择歌曲'}</Text><Text numberOfLines={1} style={{ color: c.muted, fontSize: 14, marginTop: 6 }}>{music.singer || '未知歌手'}</Text>
  </Pressable>
  const button = (label: string, icon: string, onPress: () => void, primary = false, disabled = false) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={() => { show(); onPress() }} style={({ pressed }) => ({ width: primary ? 60 : 48, height: primary ? 60 : 48, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: primary ? c.gold : 'transparent', opacity: disabled ? 0.4 : pressed ? 0.65 : 1 })}><Glyph name={icon} color={primary ? c.onGold : c.text} size={primary ? 34 : 25} /></Pressable>
  return <View onTouchStart={event => { touchStart.current = { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY, at: Date.now() } }}
    onTouchCancel={() => { touchStart.current = null }} onTouchEnd={event => {
      const start = touchStart.current; touchStart.current = null
      if (start && Date.now() - start.at < 550 && Math.hypot(event.nativeEvent.pageX - start.x, event.nativeEvent.pageY - start.y) < 12) show()
    }} onLayout={event => { setBox(event.nativeEvent.layout) }} style={{ flex: 1, backgroundColor: c.background }}>
    <LyricAtmosphere palette={c} style={style} material={material} animate={playing && foreground && !reduced && !stylesOpen && !materialsOpen && !themesOpen && !settings} pic={music.pic} />
    <Pressable accessible={false} onPress={show} style={StyleSheet.absoluteFill} />
    <View pointerEvents="box-none" style={{ flex: 1, paddingHorizontal: gutter, paddingTop: stageTop, paddingBottom: Math.max(20, margin) + inset }}>
      {style === 'flow' ? <><View style={{ marginBottom: compact ? 22 : 34 }}>{identity(compact ? 58 : 82, true)}</View>{lyrics}</>
        : style === 'sleeve' || style === 'pet' ? <><View style={{ alignItems: 'flex-end', marginBottom: 12 }}><Text style={{ color: c.text, fontSize: 22, fontVariant: ['tabular-nums'] }}>{clock}</Text></View><View style={{ flex: 1, minHeight: 0, flexDirection: landscape ? 'row' : 'column', gap: landscape ? 36 : 0 }}>{landscape ? <View style={{ width: '40%', justifyContent: 'center' }}>{album}</View> : album}<View style={{ flex: 1, minHeight: 0 }}>{lyrics}</View></View></>
          : style === 'ripple' ? lyrics : <>{lyrics}<View style={{ paddingTop: 18, paddingBottom: 8 }}>{identity(compact ? 42 : 56, false)}</View></>}
    </View>
    <Animated.View pointerEvents={visible ? 'box-none' : 'none'} accessibilityElementsHidden={!visible} importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'} style={[StyleSheet.absoluteFill, controlStyle]}>
      <View style={{ position: 'absolute', top: systemTop + Math.max(8, margin), left: 12, right: 12, flexDirection: 'row', justifyContent: 'space-between', backgroundColor: c.surface, borderRadius: 28, padding: 4 }}>
        <View style={{ flex: 1, minWidth: 0, justifyContent: 'center', paddingLeft: 14, paddingRight: 4 }}>
          <Text numberOfLines={1} style={{ color: c.text, fontSize: 16 }}>{LYRIC_STYLES.find(item => item.id === style)?.name ?? '沉浸歌词'}</Text>
          {style === 'ripple' && <Text numberOfLines={1} style={{ color: c.muted, fontSize: 12, marginTop: 2 }}>{RIPPLE_MATERIALS.find(item => item.id === material)?.name}</Text>}
        </View>
        <View style={{ flexDirection: 'row', gap: compact ? 4 : 8 }}>
          {style === 'ripple' && button('背景素材', 'layers', () => { setMaterialsOpen(true) })}
          {button('沉浸歌词样式', 'auto-awesome', () => { setStylesOpen(true) })}{button('全局主题', 'palette', () => { setThemesOpen(true) })}{button('歌词设置', 'tune', () => { setSettings(true) })}
        </View>
      </View>
      <View style={{ position: 'absolute', bottom: Math.max(12, margin) + inset, left: (box.width - Math.min(box.width - 32, 760)) / 2, width: Math.min(box.width - 32, 760), backgroundColor: c.surface, borderColor: c.border, borderWidth: StyleSheet.hairlineWidth, borderRadius: 24, paddingHorizontal: 12, paddingBottom: 10 }}>
        {status && <Text numberOfLines={1} style={{ color: c.muted, fontSize: 12, textAlign: 'center', paddingTop: 8 }}>{status}</Text>}
        <NativeSeekBar accessibilityRole="adjustable" accessibilityLabel="沉浸歌词进度" accessibilityValue={{ min: 0, max: Math.max(1, progress.maxPlayTime), now: seek ?? progress.nowPlayTime }} accessibilityState={{ disabled: !progress.maxPlayTime }}
          accessibilityActions={[{ name: 'increment', label: '快进 10 秒' }, { name: 'decrement', label: '后退 10 秒' }]}
          onAccessibilityAction={event => { if (progress.maxPlayTime) global.app_event.setProgress(Math.max(0, Math.min(progress.maxPlayTime, progress.nowPlayTime + (event.nativeEvent.actionName === 'increment' ? 10 : -10)))); show() }}
          style={{ width: '100%', height: 48 }} minimumValue={0} maximumValue={Math.max(1, progress.maxPlayTime)} lowerLimit={0} upperLimit={Math.max(1, progress.maxPlayTime)} value={seek ?? progress.nowPlayTime} disabled={!progress.maxPlayTime} minimumTrackTintColor={c.gold} maximumTrackTintColor={c.border} thumbTintColor={c.gold}
          onRNCSliderSlidingStart={event => { seekDragging.current = true; setSeek(event.nativeEvent.value); clearTimeout(hideTimer.current) }}
          onChange={event => { if (event.nativeEvent.fromUser && !seekDragging.current) global.app_event.setProgress(event.nativeEvent.value) }}
          onRNCSliderSlidingComplete={event => { seekDragging.current = false; global.app_event.setProgress(event.nativeEvent.value); setSeek(null); show() }} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 12 }}><Text style={{ color: c.muted, fontSize: 12 }}>{seek == null ? progress.nowPlayTimeStr : `${Math.floor(seek / 60).toString().padStart(2, '0')}:${Math.floor(seek % 60).toString().padStart(2, '0')}`}</Text><Text style={{ color: c.muted, fontSize: 12 }}>{progress.maxPlayTimeStr}</Text></View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-evenly', alignItems: 'center', gap: 8, marginTop: 8 }}>
          {button('上一首', 'skip-previous', () => { void playPrev() })}{button(playing ? '暂停' : '播放', playing ? 'pause' : 'play-arrow', () => { void togglePlay() }, true, !music.id)}{button('下一首', 'skip-next', () => { void playNext() })}{button('播放队列', 'queue-music', () => { queue.current?.show() })}
        </View>
      </View>
    </Animated.View>
    <LyricStylePicker visible={stylesOpen} onClose={() => { setStylesOpen(false); setControls(false) }} />
    <ThemeCenter visible={themesOpen} onClose={() => { setThemesOpen(false); setControls(false) }} />
    <Sheet visible={style === 'ripple' && materialsOpen} title="涟漪背景素材" onClose={() => { setMaterialsOpen(false); show() }}>
      {RIPPLE_MATERIALS.map(item => <Choice key={item.id} label={item.name} detail={item.detail} selected={material === item.id} onPress={() => {
        updateSetting({ 'ui.immersiveRippleMaterial': item.id }); setMaterialsOpen(false); show()
      }} />)}
    </Sheet>
    <Sheet visible={settings} title="沉浸歌词设置" onClose={() => { setSettings(false); show() }}>
      <Choice label="歌词样式" detail="七款独立样式，随时切换" onPress={() => { setSettings(false); setStylesOpen(true) }} />
      <Choice label="跟随全局主题" detail={follow ? '已开启' : '使用样式自身配色'} onPress={() => { updateSetting({ 'ui.immersiveFollowTheme': !follow }) }} />
      <Choice label="歌词字号" detail={`${Math.round(font / 2)}%`} onPress={() => { updateSetting({ 'playDetail.vertical.style.lrcFontSize': font >= 340 ? 180 : font + 20 }) }} />
      <Choice label="显示歌词翻译" detail={translation ? '已开启 · 有译文时显示' : '已关闭'} onPress={() => { updateSetting({ 'player.isShowLyricTranslation': !translation }); void toggleTranslation(!translation) }} />
      <Text style={{ color: theme.muted, fontSize: 14, lineHeight: 22, paddingVertical: 16 }}>轻触封面或留白显示控制，点击歌词跳转。滚动后可返回当前歌词。</Text>
    </Sheet>
    <PlayerPlaylist ref={queue} />
  </View>
}
