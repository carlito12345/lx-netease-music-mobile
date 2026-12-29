import { useEffect, useRef, useState } from 'react'
import { BackHandler, Keyboard, Platform, Pressable, ScrollView, StatusBar as RNStatusBar, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { Navigation } from 'react-native-navigation'
import { useComponentIds, useNavActiveId } from '@/store/common/hook'
import { useSettingValue } from '@/store/setting/hook'
import { useIsPlay } from '@/store/player/hook'
import commonState from '@/store/common/state'
import { setNavActiveId, exitApp } from '@/core/common'
import { screenkeepAwake, screenUnkeepAwake, setNavigationBarLight, getNavigationBottomInset } from '@/utils/nativeModules/utils'
import { useWindowSize } from '@/utils/hooks'
import { ContentWindowProvider, isShortWideWindow } from '@/utils/hooks/useWindowSize'
import { getData, saveData } from '@/plugins/storage'
import { COMPONENT_IDS, type NAV_ID_Type } from '@/config/constant'
import songlistState from '@/store/songlist/state'
import leaderboardState from '@/store/leaderboard/state'
import { isMusicSourceEnabled } from '@/core/music/sourceAvailability'
import StatusBar from '@/components/common/StatusBar'
import ThemeBackdrop from '@/components/common/ThemeBackdrop'
import PluginCenter from './PluginCenter'
import { AURALIS, PlayerClearance, useAuralis, navigationUsesUnderline } from '@/theme/auralis'
import { musicType } from '@/theme/musicTypography'
import Discover from './Discover'
import RecommendationShelf from './RecommendationShelf'
import { QISHUI_SOURCE_LABEL, SOURCE_NAMES } from './sources'
import QishuiBrowse from './QishuiBrowse'
import Mine from './Mine'
import Settings, { advancedSettingsTitles } from './Settings'
import { settingsTitle, type SettingsCategory } from './SettingsNavigation'
import Rankings from './Rankings'
import AllMusic from './AllMusic'
import Main from '../Horizontal/Main'
import { AdvancedSettingsPage } from '../Views/Setting/Main'
import MiniPlayer from './MiniPlayer'
import { Action, Choice, Glyph, Sheet } from './Primitives'
import SceneTransition from '@/components/common/SceneTransition'
import VehicleMedia from './VehicleMedia'
import { useOneOsConnection } from '@/plugins/oneOsMedia'
import SimpleHome from './SimpleHome'
import NativeHomeNavigation from './NativeHomeNavigation'
import NativeHomeChrome from '@/components/common/NativeHomeChrome'
import { useNativePalette } from '@/components/common/NativeGallery'
import { openCoverWorld } from '@/screens/PlayDetail/coverWorld'
import { toast } from '@/utils/tools'

const tabs = [
  { id: 'nav_discover', title: '发现' },
  { id: 'nav_songlist', title: '歌单' },
  { id: 'nav_top', title: '排行榜' },
  { id: 'nav_oem_media', title: '原车媒体' },
  { id: 'nav_mine', title: '我的' },
] as const
const titles: Partial<Record<NAV_ID_Type, string>> = {
  nav_search: '搜索音乐', nav_all_music: '全部歌曲', nav_auralis_settings: '设置', nav_setting: '更多设置', nav_love: '我的歌单', nav_local: '本地音乐', nav_onedrive: 'OneDrive', nav_play_history: '最近播放',
  nav_daily_rec: '每日推荐', nav_my_playlist: '网易云歌单', nav_subscribed_albums: '收藏的专辑', nav_followed_artists: '关注的歌手',
}

function MainNavigation({ active, rail = false, short = false, width }: { active: NAV_ID_Type, rail?: boolean, short?: boolean, width?: number | '100%' }) {
  const c = useAuralis()
  const underline = navigationUsesUnderline(c.material)
  if (Platform.OS === 'android') return <NativeHomeNavigation active={active} tabs={tabs} rail={rail} short={short} width={width} />
  return <View accessibilityRole="tablist" accessibilityLabel="主导航"
    style={rail ? [s.navRail, short && s.shortRail, { borderColor: c.border }] : [s.navBar, { width, backgroundColor: c.surface, borderRadius: c.radius }]}>
    {tabs.map(tab => {
      const selected = tab.id === active
      return <Pressable key={tab.id} accessibilityRole="tab" accessibilityLabel={tab.title}
        accessibilityState={{ selected }} onPress={() => { setNavActiveId(tab.id) }}
        style={({ pressed }) => [s.navItem, rail ? !short && s.navRailItem : [s.navBarItem, { flex: tab.title.length + 1.8 }], {
          borderRadius: Math.max(6, c.radius - 5),
          backgroundColor: selected && !underline ? c.gold : pressed ? c.raised : 'transparent',
          opacity: selected && pressed ? 0.8 : 1,
        }]}>
        <Text style={[musicType.nav, s.navLabel, { color: selected ? underline ? c.gold : c.onGold : c.muted }]}>{tab.title}</Text>
        {selected && underline && <View pointerEvents="none" style={[s.navMarker, { backgroundColor: c.gold }]} />}
      </Pressable>
    })}
  </View>
}

export default function AuralisHome({ componentId }: { componentId: string }) {
  const c = useAuralis()
  const simple = useSettingValue('ui.simpleMode')
  const palette = useNativePalette()
  const { width, height } = useWindowSize()
  const { fontScale } = useWindowDimensions()
  const nav = useNavActiveId()
  const ambientEnabled = useSettingValue('ambientLight.gradientEnabled')
  const lxPlaying = useIsPlay()
  useOneOsConnection(nav === 'nav_oem_media', ambientEnabled || lxPlaying)
  const componentIds = useComponentIds()
  const keepAwake = useSettingValue('ui.keepAwake')
  const immersive = useSettingValue('ui.immersive')
  const fullscreenMargin = useSettingValue('ui.fullscreenMargin')
  const dynamic = useSettingValue('theme.dynamicBg')
  const [source, setSource] = useState<LX.OnlineSource>('wy')
  const [qishui, setQishui] = useState(false)
  const [sourceOpen, setSourceOpen] = useState(false)
  const [keyboard, setKeyboard] = useState(false)
  const [themesOpen, setThemesOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const [settingsCategory, setSettingsCategory] = useState<SettingsCategory | null>(null)
  const [miniHeight, setMiniHeight] = useState(94)
  const [glassDockHeight, setGlassDockHeight] = useState(156)
  const [navigationInset, setNavigationInset] = useState(0)
  const [sceneWidth, setSceneWidth] = useState(0)
  const miniBottom = 30 + (immersive ? navigationInset : 0)
  const sourceChosen = useRef(false)
  const rootTab = useRef<NAV_ID_Type>(['nav_local', 'nav_love', 'nav_all_music', 'nav_play_history', 'nav_auralis_settings', 'nav_setting', 'nav_onedrive', 'nav_my_playlist'].includes(nav) ? 'nav_mine' : 'nav_discover')
  const isRoot = tabs.some(item => item.id === nav)
  const isBrowse = nav === 'nav_discover' || nav === 'nav_songlist'
  const disabledSources = useSettingValue('common.disabledMusicSources')
  const sources = (nav === 'nav_top' ? leaderboardState.sources : songlistState.sources)
    .filter(id => isMusicSourceEnabled(id, disabledSources))
  const qishuiEnabled = isMusicSourceEnabled('qishui', disabledSources)
  const browseQishui = isBrowse && qishuiEnabled && (qishui || !sources.length)
  const activeSource = sources.includes(source) ? source : sources[0]
  const platformName = browseQishui ? QISHUI_SOURCE_LABEL : activeSource ? SOURCE_NAMES[activeSource] ?? activeSource : '音乐平台'
  if (isRoot) rootTab.current = nav
  const availableWidth = width - (immersive ? fullscreenMargin * 2 : 0)
  const shortWide = availableWidth >= 680 && isShortWideWindow(width, height)
  const expanded = shortWide || availableWidth >= 840 && width > height
  const contentWidth = availableWidth - (expanded ? 104 : 0)
  const compact = contentWidth < 700 * Math.max(1, fontScale)
  const frostedDock = !expanded && c.material === 'frosted-glass'
  const docked = frostedDock || !expanded && ['ember', 'nightwave', 'cobalt', 'record', 'collage', 'cinema'].includes(c.material)
  const miniClearance = keyboard || shortWide ? 16 : frostedDock ? glassDockHeight + 16 : docked ? 16 : miniHeight + miniBottom + 16
  const settingsRoute = nav === 'nav_auralis_settings' || nav === 'nav_setting'
  const pageTitle = nav === 'nav_auralis_settings' ? settingsTitle(settingsCategory)
    : nav === 'nav_setting' ? advancedSettingsTitles[global.lx.settingActiveId] ?? titles.nav_setting
      : titles[nav] ?? '音乐'
  const back = () => {
    if (nav === 'nav_auralis_settings' && settingsCategory) setSettingsCategory(null)
    else setNavActiveId(nav === 'nav_setting' ? commonState.lastNavActiveId : rootTab.current)
  }
  const openCovers = () => { void openCoverWorld('mosaic', palette).catch(error => { toast(error instanceof Error ? error.message : '封面视界暂未打开，请重试') }) }

  useEffect(() => { void getNavigationBottomInset().then(setNavigationInset).catch(() => {}) }, [width, height, immersive])
  useEffect(() => { if (!settingsRoute) setSettingsCategory(null) }, [settingsRoute])

  useEffect(() => {
    void getData<LX.OnlineSource | 'qishui'>('auralis.browseSource').then(saved => {
      if (sourceChosen.current || !saved) return
      if (saved === 'qishui') setQishui(true)
      else if (songlistState.sources.includes(saved) || leaderboardState.sources.includes(saved)) setSource(saved)
    })
    const show = Keyboard.addListener('keyboardDidShow', () => { setKeyboard(true) })
    const hide = Keyboard.addListener('keyboardDidHide', () => { setKeyboard(false) })
    return () => { show.remove(); hide.remove() }
  }, [])
  useEffect(() => {
    if (keepAwake) screenkeepAwake()
    else screenUnkeepAwake()
  }, [keepAwake])
  useEffect(() => {
    for (const item of componentIds) {
      // The mounted player owns its transient in-place immersive state/chrome.
      if (item.name === COMPONENT_IDS.playDetail) continue
      const hidden = immersive
      Navigation.mergeOptions(item.id, { statusBar: { visible: !hidden, style: c.isDark ? 'light' : 'dark' }, navigationBar: { visible: !hidden, backgroundColor: c.background } })
    }
    setNavigationBarLight(!c.isDark)
  }, [immersive, componentIds, c.background, c.isDark])
  useEffect(() => {
    // Navigation reapplies native chrome after presenting a screen, including
    // the initial root. Set icon contrast after that presentation has finished.
    const listener = Navigation.events().registerComponentDidAppearListener(() => { setNavigationBarLight(!c.isDark) })
    return () => { listener.remove() }
  }, [c.isDark])
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (simple || commonState.componentIds.length > 1 || isRoot) return false
      back()
      return true
    })
    return () => { subscription.remove() }
  }, [nav, isRoot, settingsCategory, simple])

  if (simple) return <SimpleHome componentId={componentId} category={settingsCategory} onCategory={setSettingsCategory} />

  return <PlayerClearance.Provider value={miniClearance}><View style={[s.root, { backgroundColor: dynamic ? 'transparent' : c.background, padding: immersive ? fullscreenMargin : 0, paddingTop: (immersive ? fullscreenMargin : RNStatusBar.currentHeight ?? 0) + (shortWide ? 4 : 12) }]}>
    {!dynamic && <ThemeBackdrop />}
    <StatusBar />
    <View style={{ flex: 1, flexDirection: 'row' }}>
    {expanded && <MainNavigation rail short={shortWide} active={rootTab.current} />}
    <View style={{ flex: 1, minWidth: 0 }}>
    <View style={[s.toolbar, { paddingHorizontal: compact ? 16 : AURALIS.gutter, flexWrap: compact && isRoot && !shortWide ? 'wrap' : 'nowrap' }]}>
      {Platform.OS === 'android' ? <>
        {isRoot && !expanded && !docked && <MainNavigation active={nav} width={compact ? '100%' : Math.min(448, contentWidth - 240)} />}
        <NativeHomeChrome title={isRoot ? expanded || docked ? tabs.find(tab => tab.id === nav)?.title : '' : pageTitle}
          style={isRoot && !expanded && !docked ? { width: Math.ceil(128 + 60 * Math.max(1, fontScale)), height: 60, marginLeft: 'auto' } : { flex: 1, height: 64 }} buttons={[
            ...(!isRoot ? [{ id: 'back', label: '返回', icon: 'arrow-back', onPress: back }] : []),
            ...(isRoot ? [{ id: 'cover-world', label: '封面视界', icon: 'view-carousel', showLabel: true, onPress: openCovers }] : []),
            ...(nav !== 'nav_search' ? [{ id: 'search', label: '搜索音乐', icon: 'search', onPress: () => { setNavActiveId('nav_search') } }] : []),
            { id: 'more', label: '更多选项', icon: 'more-horiz', onPress: () => { setMoreOpen(true) } },
          ]} />
      </> : <>{isRoot && (expanded || docked) ? <Text accessibilityRole="header" numberOfLines={2} style={[musicType.display, { color: c.text, flex: 1, minWidth: 0 }]}>{tabs.find(tab => tab.id === nav)?.title}</Text>
        : isRoot ? <MainNavigation active={nav} width={compact ? '100%' : Math.min(448, contentWidth - 240)} />
        : <View style={s.secondary}><Action label="返回" icon="arrow-back" onPress={back} /><Text accessibilityRole="header" style={[musicType.heading, { color: c.text, flex: 1 }]}>{pageTitle}</Text></View>}
      <View style={[s.tools, compact && isRoot && !expanded && !docked && { paddingTop: 10 }]}>
        {isRoot && <Pressable accessibilityRole="button" onPress={openCovers} style={[s.coverWorld, { backgroundColor: c.surface, borderColor: c.border }]}><Text style={[musicType.label, { color: c.text }]}>封面视界</Text></Pressable>}
        {nav !== 'nav_search' && <Action label="搜索音乐" icon="search" style={s.tool} onPress={() => { setNavActiveId('nav_search') }} />}
        <Action label="更多选项" icon="more-horiz" style={s.tool} onPress={() => { setMoreOpen(true) }} />
      </View>
      </>}
    </View>
    {(isBrowse || nav === 'nav_top') && <Pressable accessibilityRole="button" accessibilityLabel="选择音乐平台" onPress={() => { setSourceOpen(true) }} style={[s.source, { marginLeft: compact ? 16 : AURALIS.gutter }]}>
      <Text numberOfLines={1} style={[musicType.label, { color: c.gold }]}>{platformName}</Text><Glyph name="expand-more" size={18} color={c.gold} />
    </Pressable>}
    <View style={{ flex: 1 }} onLayout={event => { setSceneWidth(Math.round(event.nativeEvent.layout.width)) }}>
      <ContentWindowProvider value={{ width: shortWide ? Math.min(sceneWidth || contentWidth, contentWidth) : contentWidth, height }}>
      <SceneTransition sceneKey={nav}>
      {(isBrowse || nav === 'nav_top') && !activeSource && !browseQishui
        ? nav === 'nav_discover' ? <ScrollView contentContainerStyle={{ paddingHorizontal: AURALIS.gutter, paddingBottom: miniClearance }}>
          <RecommendationShelf />
          <Text style={[musicType.detail, { color: c.muted, marginTop: 16 }]}>可在「我的 → 音乐库 → 添加音源」启用更多音乐平台。</Text>
        </ScrollView> : <Text style={[musicType.detail, { color: c.muted, padding: AURALIS.gutter }]}>请在「我的 → 音乐库 → 添加音源」启用音乐平台。</Text>
        : isBrowse ? (browseQishui ? <QishuiBrowse key={nav} /> : activeSource && <Discover key={nav} source={activeSource} componentId={componentId} playlists={nav === 'nav_songlist'} shortWide={shortWide} />)
        : nav === 'nav_top' ? activeSource && <Rankings source={activeSource} shortWide={shortWide} />
          : nav === 'nav_mine' ? <Mine componentId={componentId} shortWide={shortWide} />
          : nav === 'nav_oem_media' ? <VehicleMedia />
          : nav === 'nav_auralis_settings' ? <Settings category={settingsCategory} onCategory={setSettingsCategory} />
            : nav === 'nav_setting' ? <AdvancedSettingsPage auralis />
            : nav === 'nav_all_music' ? <AllMusic />
            : <View style={{ flex: 1, paddingBottom: miniClearance }}><Main /></View>}
      </SceneTransition></ContentWindowProvider>
    </View>
    {shortWide && !keyboard && <View style={[s.wideDock, { paddingBottom: immersive ? Math.max(navigationInset, 5) : 5 }]}>
      <MiniPlayer componentId={componentId} placement="inline" />
    </View>}
    </View>
    </View>
    {!keyboard && !shortWide && (docked ? <View pointerEvents={frostedDock ? 'box-none' : 'auto'}
      onLayout={frostedDock ? event => { setGlassDockHeight(Math.ceil(event.nativeEvent.layout.height)) } : undefined}
      style={[s.dock, frostedDock && s.frostedDock, { paddingBottom: immersive ? Math.max(navigationInset, 10) : 10 }]}>
      <MiniPlayer componentId={componentId} placement="docked" />
      {isRoot && <MainNavigation active={nav} />}
    </View> : <MiniPlayer componentId={componentId} bottom={miniBottom} onHeight={setMiniHeight} />)}
    <Sheet visible={moreOpen} title="更多选项" onClose={() => { setMoreOpen(false) }}>
      <Choice label="设置" leading={<Glyph name="settings" color={c.gold} />} onPress={() => { setMoreOpen(false); setNavActiveId('nav_auralis_settings') }} />
      <Choice label="扩展中心" leading={<Glyph name="palette" color={c.gold} />} onPress={() => { setMoreOpen(false); setThemesOpen(true) }} />
      <Choice label="退出应用" leading={<Glyph name="power-settings-new" color={c.muted} />} onPress={() => { setMoreOpen(false); exitApp('auralis_power') }} />
    </Sheet>
    <PluginCenter visible={themesOpen} onClose={() => { setThemesOpen(false) }} />
    <Sheet visible={sourceOpen} title="音乐平台" onClose={() => { setSourceOpen(false) }}>
      {sources.map(id => <Choice key={id} label={SOURCE_NAMES[id] ?? id} selected={!browseQishui && activeSource === id} onPress={() => { sourceChosen.current = true; setSource(id); setQishui(false); void saveData('auralis.browseSource', id); setSourceOpen(false) }} />)}
      {isBrowse && qishuiEnabled && <Choice label={QISHUI_SOURCE_LABEL} selected={browseQishui} onPress={() => {
        sourceChosen.current = true
        setQishui(true)
        void saveData('auralis.browseSource', 'qishui')
        setSourceOpen(false)
      }} />}
      {!sources.length && !browseQishui && <Choice label="前往我的音乐库" onPress={() => { setSourceOpen(false); setNavActiveId('nav_mine') }} />}
    </Sheet>
  </View></PlayerClearance.Provider>
}
const s = StyleSheet.create({
  coverWorld: { minHeight: 48, paddingHorizontal: 14, borderRadius: 24, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  root: { flex: 1 }, toolbar: { flexDirection: 'row', alignItems: 'center', gap: 13.5, paddingBottom: 1 },
  navBar: { flexDirection: 'row', padding: 4.5 },
  navRail: { width: 104, borderRightWidth: StyleSheet.hairlineWidth, paddingHorizontal: 10, paddingTop: 8, gap: 8 },
  shortRail: { paddingTop: 2, gap: 3 },
  wideDock: { paddingHorizontal: 16, paddingTop: 3 },
  navItem: { minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2, paddingVertical: 5 },
  navBarItem: { minWidth: 0 },
  navRailItem: { minHeight: 56 },
  navLabel: { textAlign: 'center' },
  navMarker: { position: 'absolute', bottom: 2, width: 18, height: 2, borderRadius: 1 },
  tools: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: 'auto' }, tool: { borderWidth: 0 }, source: { minHeight: 44, alignSelf: 'flex-start', paddingHorizontal: 0, flexDirection: 'row', gap: 6, alignItems: 'center', marginBottom: 4 },
  secondary: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 18 },
  dock: { width: '100%', alignSelf: 'center', paddingHorizontal: 12, gap: 6 },
  frostedDock: { position: 'absolute', bottom: 0 },
})
