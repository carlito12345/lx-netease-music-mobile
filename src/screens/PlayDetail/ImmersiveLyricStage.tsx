import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AccessibilityInfo, AppState, BackHandler, Image, Pressable, StatusBar, StyleSheet, Switch, Text, TextInput, View, useWindowDimensions } from 'react-native'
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
import { type RippleAtmosphereHandle } from './RippleAtmosphere'
import { LYRIC_STYLES, RIPPLE_MATERIALS, lyricPalette, resolveRippleMaterial } from './lyricStyles'
import { visualNumber } from './visualEffects'
import ExternalLyricEffect from './ExternalLyricEffect'
import { useVisualRecovery } from './useVisualRecovery'
import { effectTitle, FOLIA_BACKGROUNDS, FOLIA_MODES, foliaEmbedUrl, MINERADIO_MODES, resolveExternalEffect } from './immersiveEffects'
import { EFFECT_PREVIEWS, FOLIA_BACKGROUND_PREVIEWS } from './immersivePreviews'

function Cover({ pic, size }: { pic: string | null | undefined, size: number }) {
  return <View style={{ width: size, height: size, borderRadius: size * 0.13, overflow: 'hidden' }}>{pic ? <Image source={{ uri: pic }} style={{ width: size, height: size }} /> : <RecordArtwork size={size} square />}</View>
}

export default function ImmersiveLyricStage({ onExit = () => { updateSetting({ 'ui.immersivePlayer': false }) } }: { componentId: string, onExit?: () => void }) {
  const theme = useAuralis()
  const style = useSettingValue('ui.immersiveLyricStyle')
  const lyricDrag = useSettingValue('ui.immersiveLyricDrag')
  const material = resolveRippleMaterial(useSettingValue('ui.immersiveRippleMaterial'))
  const rippleIntensity = visualNumber(useSettingValue('ui.immersiveRippleIntensity'), 1.35, 0, 2)
  const selectedEffect = useSettingValue('ui.immersiveExternalEffect')
  const foliaBackground = useSettingValue('ui.immersiveFoliaBackground')
  const savedFoliaUrl = useSettingValue('ui.immersiveFoliaBackgroundUrl')
  const effect = resolveExternalEffect(selectedEffect)
  const recovery = useVisualRecovery('immersive', effect ? selectedEffect : style === 'ripple' ? `ripple:${material}` : null)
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
  const [effectsOpen, setEffectsOpen] = useState(false)
  const [backgroundsOpen, setBackgroundsOpen] = useState(false)
  const [foliaUrlDraft, setFoliaUrlDraft] = useState('')
  const [effectState, setEffectState] = useState<{ key: string, state: 'ready' | 'fault' } | null>(null)
  const [seek, setSeek] = useState<number | null>(null)
  const seekDragging = useRef(false)
  const touchStart = useRef<{ x: number, y: number, at: number } | null>(null)
  const hideTimer = useRef<ReturnType<typeof setTimeout>>()
  const queue = useRef<PlayerPlaylistType>(null)
  const ripple = useRef<RippleAtmosphereHandle>(null)
  const [intensityPreview, setIntensityPreview] = useState<number | null>(null)
  const intensityDragging = useRef(false)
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
  const dialogOpen = stylesOpen || materialsOpen || themesOpen || settings || effectsOpen || backgroundsOpen
  const active = foreground && !dialogOpen
  const effectReady = !!effect && recovery.allowed && effectState?.key === selectedEffect && effectState.state === 'ready'
  const effectFailed = !!effect && (recovery.blocked || effectState?.key === selectedEffect && effectState.state === 'fault')
  const rippleControls = style === 'ripple' && (!effect || effectFailed)
  const selectedStyle = LYRIC_STYLES.find(item => item.id === style)
  const materialName = RIPPLE_MATERIALS.find(item => item.id === material)?.name
  const preview = EFFECT_PREVIEWS[selectedEffect] ?? EFFECT_PREVIEWS['mineradio:vinyl']
  const intensityPercent = Math.round((intensityPreview ?? rippleIntensity) * 100)
  const galleryWidth = Math.min(760, window.width - 44) - 46
  const effectColumns = galleryWidth >= 670 ? 6 : galleryWidth >= 510 ? 5 : galleryWidth >= 390 ? 4 : 3
  const effectWidth = Math.floor((galleryWidth - (effectColumns - 1) * 8) / effectColumns)
  const previewHeight = window.height < 620 ? 30 : effectColumns === 3 ? 36 : 52
  useEffect(() => { fade.set(() => withTiming(visible ? 1 : 0, { duration: reduced ? 0 : 180, easing: Easing.bezier(0.23, 1, 0.32, 1) })) }, [visible, reduced, fade])
  const controlStyle = useAnimatedStyle(() => ({ opacity: fade.get() }))
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (dialogOpen) return false
      onExit()
      return true
    })
    return () => { back.remove() }
  }, [onExit, dialogOpen])

  const gutter = Math.max(margin, style === 'depth' ? box.width * 0.10 : compact ? 28 : 52)
  const systemTop = StatusBar.currentHeight ?? 0
  const stageTop = systemTop + (style === 'ripple' ? Math.max(margin, 20) : Math.max(margin + 64, 72, Math.min(80, box.height * 0.075)))
  const clock = `${String(time.getHours()).padStart(2, '0')}:${String(time.getMinutes()).padStart(2, '0')}`
  const clockButton = (size: number) => <Pressable accessibilityRole="button" accessibilityLabel={`当前时间 ${clock}，显示播放器和菜单`} onPress={show} style={{ minHeight: 48, minWidth: 48, justifyContent: 'center' }}>
    <Text style={{ color: c.text, fontSize: size, fontWeight: '300', fontVariant: ['tabular-nums'] }}>{clock}</Text>
  </Pressable>
  const identity = (size: number, largeClock: boolean) => <Pressable accessibilityRole="button" accessibilityLabel={`${music.name || '选择歌曲'}，${music.singer || '未知歌手'}，显示播放控制`} onPress={show} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: compact ? 14 : 22 }}>
    <Cover pic={music.pic} size={size} />
    <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={2} style={{ color: c.text, fontSize: compact ? 16 : 22, fontWeight: '600' }}>{music.name || '选择歌曲'}</Text><Text numberOfLines={1} style={{ color: c.muted, fontSize: compact ? 12 : 15, marginTop: 6 }}>{music.singer || '未知歌手'}</Text></View>
    <Text accessibilityLabel={`当前时间 ${clock}`} style={{ color: c.text, fontSize: largeClock ? compact ? 42 : 64 : compact ? 30 : 42, fontWeight: '300', fontVariant: ['tabular-nums'], flexShrink: 0 }}>{clock}</Text>
  </Pressable>
  const lyrics = <StageLyrics palette={c} style={style} reduced={reduced} foreground={foreground} compact={compact} dragEnabled={lyricDrag} onReveal={show} />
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
  const settingsIcon = (icon: string) => <View accessible={false} style={[panelStyles.icon, { backgroundColor: theme.raised }]}><Glyph name={icon} size={23} color={theme.text} /></View>
  const settingsHeading = (title: string) => <Text accessibilityRole="header" style={[panelStyles.heading, { color: theme.text }]}>{title}</Text>
  const effectImage = (source: typeof preview) => <Image accessible={false} source={source} style={[panelStyles.thumbnail, { backgroundColor: theme.raised }]} />
  return <View onTouchStart={event => { touchStart.current = { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY, at: Date.now() } }}
    onTouchCancel={() => { touchStart.current = null }} onTouchEnd={event => {
      const start = touchStart.current; touchStart.current = null
      if (start && Date.now() - start.at < 550 && Math.hypot(event.nativeEvent.pageX - start.x, event.nativeEvent.pageY - start.y) < 12) {
        show()
        if (!visible || (start.y > systemTop + 76 && start.y < box.height - inset - 168)) {
          ripple.current?.strike(Math.max(0, Math.min(1, start.x / box.width)), Math.max(0, Math.min(1, start.y / box.height)))
        }
      }
    }} onLayout={event => { setBox(event.nativeEvent.layout) }} style={{ flex: 1, backgroundColor: c.background }}>
    {(!effect || effectFailed || !recovery.allowed) && <LyricAtmosphere palette={c} style={style === 'ripple' && (effect || !recovery.allowed) ? 'focus' : style} material={material} animate={playing && active && !reduced} pic={music.pic} rippleRef={ripple} />}
    {effect && recovery.allowed && !effectFailed && <ExternalLyricEffect key={selectedEffect} effect={effect} palette={c} active={active} playing={playing} reduced={reduced}
      onState={({ nativeEvent }) => { setEffectState({ key: selectedEffect, state: nativeEvent.detail === 'none' ? 'fault' : nativeEvent.state }) }} />}
    <Pressable accessible={false} onPress={show} style={StyleSheet.absoluteFill} />
    <View pointerEvents="box-none" style={{ flex: 1, paddingHorizontal: gutter, paddingTop: stageTop, paddingBottom: Math.max(20, margin) + inset }}>
      {effectReady ? !visible && <View style={{ position: 'absolute', top: systemTop + 8, right: 16 }}>{clockButton(18)}</View>
        : style === 'flow' ? <><View style={{ marginBottom: compact ? 22 : 34 }}>{identity(compact ? 58 : 82, true)}</View>{lyrics}</>
        : style === 'sleeve' || style === 'pet' ? <><View style={{ alignItems: 'flex-end', marginBottom: 12 }}>{clockButton(22)}</View><View style={{ flex: 1, minHeight: 0, flexDirection: landscape ? 'row' : 'column', gap: landscape ? 36 : 0 }}>{landscape ? <View style={{ width: '40%', justifyContent: 'center' }}>{album}</View> : album}<View style={{ flex: 1, minHeight: 0 }}>{lyrics}</View></View></>
          : style === 'ripple' ? <>{lyrics}{!visible && <View style={{ position: 'absolute', top: systemTop + 8, right: 16 }}>{clockButton(18)}</View>}</> : <>{lyrics}<View style={{ paddingTop: 18, paddingBottom: 8 }}>{identity(compact ? 42 : 56, false)}</View></>}
    </View>
    <Animated.View pointerEvents={visible ? 'box-none' : 'none'} accessibilityElementsHidden={!visible} importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'} style={[StyleSheet.absoluteFill, controlStyle]}>
      <View style={{ position: 'absolute', top: systemTop + Math.max(8, margin), left: 12, right: 12, flexDirection: 'row', justifyContent: 'space-between', backgroundColor: c.surface, borderRadius: 28, padding: 4 }}>
        {button('返回播放器', 'arrow-back', onExit)}
        <View style={{ flex: 1, minWidth: 0, justifyContent: 'center', paddingLeft: 14, paddingRight: 4 }}>
          <Text numberOfLines={1} style={{ color: c.text, fontSize: 16 }}>{effect?.label ?? selectedStyle?.name ?? '沉浸歌词'}</Text>
          {(effect || style === 'ripple') && <Text numberOfLines={1} style={{ color: c.muted, fontSize: 12, marginTop: 2 }}>{effectFailed ? '视效暂不可用' : effect ? effectTitle(effect.engine) : materialName}</Text>}
        </View>
        <View style={{ flexDirection: 'row', gap: compact ? 4 : 8 }}>
          {rippleControls && button('背景素材', 'layers', () => { setMaterialsOpen(true) })}
          {button('沉浸歌词样式', 'auto-awesome', () => { setStylesOpen(true) })}{button('全局主题', 'palette', () => { setThemesOpen(true) })}{button('歌词设置', 'tune', () => { setSettings(true) })}
        </View>
      </View>
      <View style={{ position: 'absolute', bottom: Math.max(12, margin) + inset, left: (box.width - Math.min(box.width - 32, 760)) / 2, width: Math.min(box.width - 32, 760), backgroundColor: c.surface, borderColor: c.border, borderWidth: StyleSheet.hairlineWidth, borderRadius: 24, paddingHorizontal: 12, paddingBottom: 10 }}>
        {status && <Text numberOfLines={1} style={{ color: c.muted, fontSize: 12, textAlign: 'center', paddingTop: 8 }}>{status}</Text>}
        <NativeSeekBar accessibilityRole="adjustable" accessibilityLabel="沉浸歌词进度" accessibilityValue={{ min: 0, max: Math.max(1, progress.maxPlayTime), now: seek ?? progress.nowPlayTime }} accessibilityState={{ disabled: !progress.maxPlayTime }}
          accessibilityActions={[{ name: 'increment', label: '快进 10 秒' }, { name: 'decrement', label: '后退 10 秒' }]}
          onAccessibilityAction={event => { if (progress.maxPlayTime) global.app_event.setProgress(Math.max(0, Math.min(progress.maxPlayTime, progress.nowPlayTime + (event.nativeEvent.actionName === 'increment' ? 10 : -10)))); show() }}
          style={{ width: '100%', height: 48 }} minimumValue={0} maximumValue={Math.max(1, progress.maxPlayTime)} lowerLimit={0} upperLimit={Math.max(1, progress.maxPlayTime)} value={seek ?? progress.nowPlayTime} disabled={!progress.maxPlayTime} minimumTrackTintColor={c.gold} maximumTrackTintColor={c.muted} thumbTintColor={c.gold}
          onRNCSliderSlidingStart={event => { seekDragging.current = true; setSeek(event.nativeEvent.value); clearTimeout(hideTimer.current) }}
          onChange={event => { if (event.nativeEvent.fromUser && !seekDragging.current) global.app_event.setProgress(event.nativeEvent.value) }}
          onRNCSliderSlidingComplete={event => { seekDragging.current = false; global.app_event.setProgress(event.nativeEvent.value); setSeek(null); show() }} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 12 }}><Text style={{ color: c.muted, fontSize: 12 }}>{seek == null ? progress.nowPlayTimeStr : `${Math.floor(seek / 60).toString().padStart(2, '0')}:${Math.floor(seek % 60).toString().padStart(2, '0')}`}</Text><Text style={{ color: c.muted, fontSize: 12 }}>{progress.maxPlayTimeStr}</Text></View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-evenly', alignItems: 'center', gap: 8, marginTop: 8 }}>
          {button('上一首', 'skip-previous', () => { void playPrev() })}{button(playing ? '暂停' : '播放', playing ? 'pause' : 'play-arrow', () => { void togglePlay() }, true, !music.id)}{button('下一首', 'skip-next', () => { void playNext() })}{button('播放队列', 'queue-music', () => { queue.current?.show() })}
        </View>
      </View>
    </Animated.View>
    <LyricStylePicker visible={stylesOpen} onClose={() => { setStylesOpen(false); setControls(false) }} onSelectStyle={() => { updateSetting({ 'ui.immersiveExternalEffect': 'native' }) }} />
    <ThemeCenter visible={themesOpen} onClose={() => { setThemesOpen(false); setControls(false) }} />
    <Sheet visible={style === 'ripple' && materialsOpen} title="涟漪背景素材" onClose={() => { setMaterialsOpen(false); show() }}>
      {RIPPLE_MATERIALS.map(item => <Choice key={item.id} label={item.name} detail={item.detail} selected={material === item.id} onPress={() => {
        updateSetting({ 'ui.immersiveRippleMaterial': item.id }); setMaterialsOpen(false); show()
      }} />)}
    </Sheet>
    <Sheet visible={settings} title="沉浸歌词设置" onClose={() => { setSettings(false); show() }}>
      {settingsHeading('画面')}
      <Choice label="歌词样式" detail={style === 'ripple' ? `${selectedStyle?.name} · ${materialName}` : selectedStyle?.name ?? '七款歌词样式'}
        leading={<Cover pic={music.pic} size={58} />} onPress={() => { setSettings(false); setStylesOpen(true) }} />
      <Choice label="沉浸特效" detail={effectFailed ? '视效暂不可用，点按重试' : effect ? `${effectTitle(effect.engine)} · ${effect.label}` : '原样式 · Mineradio · Folia'}
        leading={effectImage(preview)} onPress={() => { setSettings(false); setEffectsOpen(true) }} />
      {recovery.blocked && <Choice label="重试已暂停的视效" detail="启动保护已保留歌词和播放控制" onPress={() => {
        void recovery.retry().then(() => { setEffectState(null); setSettings(false) }).catch(() => {})
      }} />}
      {effect?.engine === 'folia' && <Choice label="Folia 背景" detail={FOLIA_BACKGROUNDS.find(([id]) => id === foliaBackground)?.[1] ?? '通用'}
        leading={foliaBackground === 'url' ? settingsIcon('link') : effectImage(FOLIA_BACKGROUND_PREVIEWS[foliaBackground] ?? FOLIA_BACKGROUND_PREVIEWS.common)}
        onPress={() => { setFoliaUrlDraft(savedFoliaUrl); setSettings(false); setBackgroundsOpen(true) }} />}
      <Choice label="跟随全局主题" detail={follow ? '已开启 · 使用全局配色' : '使用样式自身配色'} leading={settingsIcon('palette')} onPress={() => { updateSetting({ 'ui.immersiveFollowTheme': !follow }) }} />
      {settingsHeading('阅读与律动')}
      {rippleControls && <View style={[panelStyles.intensity, { backgroundColor: theme.raised }]}>
        <View style={panelStyles.intensityHeader}>
          <Glyph name="graphic-eq" size={24} color={theme.text} />
          <Text style={[panelStyles.intensityLabel, { color: theme.text }]}>律动强度</Text>
          <Text style={{ color: theme.text, fontSize: 17, fontWeight: '600', fontVariant: ['tabular-nums'] }}>{intensityPercent}%</Text>
        </View>
        <NativeSeekBar style={{ height: 48 }} accessibilityRole="adjustable" accessibilityLabel="涟漪律动强度" minimumValue={0} maximumValue={2} step={0.05} value={intensityPreview ?? rippleIntensity}
          accessibilityValue={{ min: 0, max: 200, now: intensityPercent }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={event => { updateSetting({ 'ui.immersiveRippleIntensity': Math.max(0, Math.min(2, rippleIntensity + (event.nativeEvent.actionName === 'increment' ? 0.05 : -0.05))) }) }}
          minimumTrackTintColor={theme.gold} maximumTrackTintColor={theme.muted} thumbTintColor={theme.gold}
          onRNCSliderSlidingStart={() => { intensityDragging.current = true }}
          onChange={event => {
            if (!event.nativeEvent.fromUser) return
            if (intensityDragging.current) setIntensityPreview(event.nativeEvent.value)
            else updateSetting({ 'ui.immersiveRippleIntensity': event.nativeEvent.value })
          }}
          onRNCSliderSlidingComplete={event => { intensityDragging.current = false; updateSetting({ 'ui.immersiveRippleIntensity': event.nativeEvent.value }); setIntensityPreview(null) }} />
        <View style={panelStyles.intensityEnds}>
          <Text style={{ color: theme.muted, fontSize: 13 }}>0% · 基础水波</Text>
          <Text style={{ color: theme.muted, fontSize: 13 }}>200% · 强律动</Text>
        </View>
      </View>}
      <Choice label="歌词字号" detail={`${Math.round(font / 2)}% · 点按调整`} leading={settingsIcon('format-size')} onPress={() => { updateSetting({ 'playDetail.vertical.style.lrcFontSize': font >= 340 ? 180 : font + 20 }) }} />
      <Choice label="显示歌词翻译" detail={translation ? '已开启 · 有译文时显示' : '已关闭'} leading={settingsIcon('translate')} onPress={() => { updateSetting({ 'player.isShowLyricTranslation': !translation }); void toggleTranslation(!translation) }} />
      <View style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        {settingsIcon('swap-vert')}
        <View style={{ flex: 1 }}>
          <Text style={{ color: theme.text, fontSize: 18 }}>拖动歌词</Text>
          <Text style={{ color: theme.muted, fontSize: 14, marginTop: 6 }}>开启后可手动滚动歌词</Text>
        </View>
        <Switch accessibilityLabel="拖动歌词" value={lyricDrag} onValueChange={value => { updateSetting({ 'ui.immersiveLyricDrag': value }) }} thumbColor={lyricDrag ? theme.gold : theme.muted} trackColor={{ false: theme.border, true: theme.raised }} />
      </View>
      <Text style={{ color: theme.muted, fontSize: 14, lineHeight: 22, paddingVertical: 16 }}>{effectReady ? '轻触时钟或留白显示播放控件。' : '轻触时钟或留白显示控制。选中歌词后，点「从这句播放」确认。'}</Text>
    </Sheet>
    <Sheet visible={effectsOpen} title="沉浸特效" wide onClose={() => { setEffectsOpen(false); show() }}>
      <Choice label="使用原歌词样式" detail={selectedStyle?.name} leading={settingsIcon('lyrics')} selected={!effect} onPress={() => { updateSetting({ 'ui.immersiveExternalEffect': 'native' }); setEffectsOpen(false); show() }} />
      {(['mineradio', 'folia'] as const).map(engine => {
        const modes = engine === 'mineradio' ? MINERADIO_MODES : FOLIA_MODES
        return <View key={engine}>
          <View style={panelStyles.galleryHeading}>
            <Text accessibilityRole="header" style={{ color: theme.text, fontSize: 16, fontWeight: '700' }}>{effectTitle(engine)}</Text>
            <Text style={{ color: theme.muted, fontSize: 13 }}>{modes.length} 款</Text>
          </View>
          <View style={panelStyles.gallery}>
            {modes.map(([id, name]) => {
              const key = `${engine}:${id}`
              const selected = selectedEffect === key
              return <Pressable key={key} accessibilityRole="button" accessibilityLabel={name} accessibilityState={{ selected }}
                onPress={() => { setEffectState(null); updateSetting({ 'ui.immersiveExternalEffect': key }); setEffectsOpen(false); show() }}
                style={({ pressed }) => [panelStyles.card, { width: effectWidth, backgroundColor: theme.raised, borderColor: selected ? theme.gold : theme.border, opacity: pressed ? 0.78 : 1 }]}>
                <View style={{ height: previewHeight, backgroundColor: theme.background }}>
                  <Image source={EFFECT_PREVIEWS[key]} accessible={false} resizeMode="contain" style={panelStyles.previewImage} />
                </View>
                <View style={panelStyles.cardCaption}>
                  <Text numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.82} style={{ color: selected ? theme.gold : theme.text, fontSize: 13, fontWeight: '600', textAlign: 'center' }}>{name}</Text>
                </View>
                {selected && <View style={[panelStyles.selectedMark, { backgroundColor: theme.surface }]}><Glyph name="check" size={13} color={theme.gold} /></View>}
              </Pressable>
            })}
          </View>
        </View>
      })}
    </Sheet>
    <Sheet visible={backgroundsOpen} title="Folia 背景" onClose={() => { setBackgroundsOpen(false); show() }}>
      {FOLIA_BACKGROUNDS.map(([id, name]) => <Choice key={id} label={name}
        leading={id === 'url' ? settingsIcon('link') : effectImage(FOLIA_BACKGROUND_PREVIEWS[id])} selected={foliaBackground === id} onPress={() => {
        updateSetting({ 'ui.immersiveFoliaBackground': id })
        if (id !== 'url') { setBackgroundsOpen(false); show() }
      }} />)}
      {foliaBackground === 'url' && <>
        <TextInput accessibilityLabel="Folia 背景网页地址" value={foliaUrlDraft} onChangeText={setFoliaUrlDraft} placeholder="https://" placeholderTextColor={theme.muted} autoCapitalize="none" autoCorrect={false} keyboardType="url" style={{ minHeight: 54, color: theme.text, backgroundColor: theme.raised, borderRadius: 12, paddingHorizontal: 12 }} />
        <Choice label="保存网页背景" detail="请输入 HTTPS 网页地址" disabled={!foliaEmbedUrl(foliaUrlDraft)} onPress={() => {
          updateSetting({ 'ui.immersiveFoliaBackgroundUrl': foliaEmbedUrl(foliaUrlDraft) }); setBackgroundsOpen(false); show()
        }} />
      </>}
    </Sheet>
    <PlayerPlaylist ref={queue} />
  </View>
}

const panelStyles = StyleSheet.create({
  heading: { fontSize: 17, fontWeight: '700', marginTop: 18, marginBottom: 4 },
  icon: { width: 58, height: 46, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  thumbnail: { width: 58, height: 58, borderRadius: 10 },
  intensity: { marginTop: 8, marginBottom: 4, borderRadius: 16, padding: 14 },
  intensityHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  intensityLabel: { flex: 1, fontSize: 17, fontWeight: '600' },
  intensityEnds: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 },
  galleryHeading: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 12, marginBottom: 6 },
  gallery: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, rowGap: 6 },
  card: { minHeight: 48, borderRadius: 10, borderWidth: 1, overflow: 'hidden' },
  previewImage: { width: '100%', height: '100%' },
  cardCaption: { height: 42, justifyContent: 'center', paddingHorizontal: 4 },
  selectedMark: { position: 'absolute', top: 3, right: 3, width: 19, height: 19, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
})
