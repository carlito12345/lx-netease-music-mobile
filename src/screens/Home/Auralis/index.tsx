import { useEffect, useRef, useState } from 'react'
import { BackHandler, Keyboard, Pressable, StatusBar as RNStatusBar, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { Navigation } from 'react-native-navigation'
import { useComponentIds, useNavActiveId } from '@/store/common/hook'
import { useSettingValue } from '@/store/setting/hook'
import commonState from '@/store/common/state'
import { setNavActiveId, exitApp } from '@/core/common'
import { screenkeepAwake, screenUnkeepAwake, setNavigationBarLight, getNavigationBottomInset } from '@/utils/nativeModules/utils'
import { useWindowSize } from '@/utils/hooks'
import { ContentWindowProvider } from '@/utils/hooks/useWindowSize'
import { getData, saveData } from '@/plugins/storage'
import { COMPONENT_IDS, type NAV_ID_Type } from '@/config/constant'
import songlistState from '@/store/songlist/state'
import StatusBar from '@/components/common/StatusBar'
import ThemeBackdrop from '@/components/common/ThemeBackdrop'
import ThemeCenter from './ThemeCenter'
import { AURALIS, PlayerClearance, useAuralis } from '@/theme/auralis'
import Discover from './Discover'
import { QISHUI_SOURCE_LABEL, SOURCE_NAMES } from './sources'
import QishuiBrowse from './QishuiBrowse'
import Mine from './Mine'
import Settings from './Settings'
import Rankings from './Rankings'
import AllMusic from './AllMusic'
import Main from '../Horizontal/Main'
import MiniPlayer from './MiniPlayer'
import { Action, Choice, Glyph, GradientFill, Sheet } from './Primitives'
import SceneTransition from '@/components/common/SceneTransition'

const tabs: Array<{ id: NAV_ID_Type, title: string }> = [
  { id: 'nav_discover', title: '发现' }, { id: 'nav_songlist', title: '歌单' }, { id: 'nav_top', title: '排行榜' }, { id: 'nav_mine', title: '我的' },
]
const tabIcons = ['explore', 'library-music', 'leaderboard', 'person-outline']
const titles: Partial<Record<NAV_ID_Type, string>> = {
  nav_search: '搜索音乐', nav_all_music: '全部歌曲', nav_auralis_settings: '设置', nav_setting: '更多设置', nav_love: '我的歌单', nav_local: '本地音乐', nav_onedrive: 'OneDrive', nav_play_history: '最近播放',
  nav_daily_rec: '每日推荐', nav_my_playlist: '网易云歌单', nav_subscribed_albums: '收藏的专辑', nav_followed_artists: '关注的歌手',
}

export default function AuralisHome({ componentId }: { componentId: string }) {
  const c = useAuralis()
  const { width, height } = useWindowSize()
  const { fontScale } = useWindowDimensions()
  const nav = useNavActiveId()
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
  const [miniHeight, setMiniHeight] = useState(94)
  const [navigationInset, setNavigationInset] = useState(0)
  const miniBottom = 30 + (immersive ? navigationInset : 0)
  const sourceChosen = useRef(false)
  const rootTab = useRef<NAV_ID_Type>(['nav_local', 'nav_love', 'nav_all_music', 'nav_play_history', 'nav_auralis_settings', 'nav_setting', 'nav_onedrive', 'nav_my_playlist'].includes(nav) ? 'nav_mine' : 'nav_discover')
  const isRoot = tabs.some(item => item.id === nav)
  const isBrowse = nav === 'nav_discover' || nav === 'nav_songlist'
  if (isRoot) rootTab.current = nav
  const availableWidth = width - (immersive ? fullscreenMargin * 2 : 0)
  const expanded = availableWidth >= 840 && width > height
  const contentWidth = availableWidth - (expanded ? 104 : 0)
  const compact = contentWidth < 700 * Math.max(1, fontScale)
  const ember = c.material === 'ember'
  const docked = !expanded && (ember || c.material === 'nightwave')
  const miniClearance = keyboard || docked ? 16 : miniHeight + miniBottom + 16
  const back = () => { setNavActiveId(nav === 'nav_setting' ? 'nav_auralis_settings' : rootTab.current) }

  useEffect(() => { void getNavigationBottomInset().then(setNavigationInset).catch(() => {}) }, [width, height, immersive])

  useEffect(() => {
    void getData<LX.OnlineSource | 'qishui'>('auralis.browseSource').then(saved => {
      if (sourceChosen.current || !saved) return
      if (saved === 'qishui') setQishui(true)
      else if (songlistState.sources.includes(saved)) setSource(saved)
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
      if (commonState.componentIds.length > 1 || isRoot || nav === 'nav_setting') return false
      back()
      return true
    })
    return () => { subscription.remove() }
  }, [nav, isRoot])

  return <PlayerClearance.Provider value={miniClearance}><View style={[s.root, { backgroundColor: dynamic ? 'transparent' : c.background, padding: immersive ? fullscreenMargin : 0, paddingTop: (immersive ? fullscreenMargin : RNStatusBar.currentHeight ?? 0) + 22.5 }]}>
    {!dynamic && <ThemeBackdrop />}
    <StatusBar />
    <View style={{ flex: 1, flexDirection: 'row' }}>
    {expanded && <View accessibilityLabel="主导航" style={{ width: 104, paddingHorizontal: 10, gap: 14, paddingTop: 8, borderRightWidth: StyleSheet.hairlineWidth, borderColor: c.border }}>
      {tabs.map((tab, index) => <Pressable key={tab.id} accessibilityRole="tab" accessibilityState={{ selected: rootTab.current === tab.id }} onPress={() => { setNavActiveId(tab.id) }} style={{ minHeight: 78, alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: c.radius, backgroundColor: rootTab.current === tab.id ? c.gold : 'transparent' }}>
        <Glyph name={tabIcons[index]} color={rootTab.current === tab.id ? c.onGold : c.muted} />
        <Text style={{ fontSize: 16, color: rootTab.current === tab.id ? c.onGold : c.muted }}>{tab.title}</Text>
      </Pressable>)}
    </View>}
    <View style={{ flex: 1, minWidth: 0 }}>
    <View style={[s.toolbar, { paddingHorizontal: compact ? 16 : AURALIS.gutter, flexWrap: compact && isRoot ? 'wrap' : 'nowrap' }]}>
      {isRoot && (expanded || docked) ? <Text accessibilityRole="header" numberOfLines={1} style={{ color: c.text, fontSize: 26, fontWeight: '700', flex: 1, minWidth: docked && compact ? '100%' : 0 }}>{tabs.find(tab => tab.id === nav)?.title}</Text> : isRoot ? <View style={[s.tabs, { backgroundColor: c.surface, borderRadius: c.radius, width: compact ? '100%' : Math.min(394, contentWidth - 398) }]}>
        {tabs.map(tab => <Pressable key={tab.id} accessibilityRole="tab" accessibilityState={{ selected: nav === tab.id }} onPress={() => { setNavActiveId(tab.id) }} style={[s.tab, { borderRadius: Math.max(6, c.radius - 5), backgroundColor: nav === tab.id ? c.gold : 'transparent' }]}>
          <Text numberOfLines={compact ? 2 : 1} style={{ color: nav === tab.id ? c.onGold : c.muted, fontSize: 18, fontWeight: '700', textAlign: 'center' }}>{tab.title}</Text>
        </Pressable>)}
      </View> : <View style={s.secondary}><Action label="返回" icon="arrow-back" onPress={back} /><Text accessibilityRole="header" style={{ color: c.text, fontSize: 26, fontWeight: '700', flex: 1 }}>{titles[nav] ?? '音乐'}</Text></View>}
      <View style={[s.tools, compact && { gap: 8 }]}>
        {isRoot && (nav === 'nav_mine' ? <Action label="设置" icon="settings" style={s.tool} onPress={() => { setNavActiveId('nav_auralis_settings') }} /> : <Pressable accessibilityRole="button" accessibilityLabel="选择音乐平台" onPress={() => { setSourceOpen(true) }} style={[s.source, compact && { width: 115 }]}><Text numberOfLines={1} style={{ color: c.text, fontSize: 16, flexShrink: 1 }}>{isBrowse && qishui ? QISHUI_SOURCE_LABEL : SOURCE_NAMES[source] ?? source}</Text><Glyph name="expand-more" size={19} color={c.muted} /></Pressable>)}
        {nav !== 'nav_search' && <Action label="搜索音乐" icon="search" style={s.tool} onPress={() => { setNavActiveId('nav_search') }} />}
        {isRoot && <Action label="装扮中心" icon="palette" style={s.tool} onPress={() => { setThemesOpen(true) }} />}
        {isRoot && <Action label="退出 LX-N Music" icon="power-settings-new" style={s.tool} onPress={() => { exitApp('auralis_power') }} />}
      </View>
    </View>
    <View style={{ flex: 1 }}>
      <ContentWindowProvider value={{ width: contentWidth, height }}>
      <SceneTransition sceneKey={nav}>
      {isBrowse ? (qishui ? <QishuiBrowse key={nav} /> : <Discover key={nav} source={source} componentId={componentId} playlists={nav === 'nav_songlist'} />)
        : nav === 'nav_top' ? <Rankings source={source} />
          : nav === 'nav_mine' ? <Mine componentId={componentId} />
          : nav === 'nav_auralis_settings' ? <Settings />
            : nav === 'nav_all_music' ? <AllMusic />
            : <View style={{ flex: 1, paddingBottom: miniClearance }}><Main /></View>}
      </SceneTransition></ContentWindowProvider>
    </View>
    </View>
    </View>
    {!keyboard && (docked ? <View style={[s.dock, { paddingBottom: immersive ? Math.max(navigationInset, 10) : 10 }]}>
      <MiniPlayer componentId={componentId} docked />
      {isRoot && <View accessibilityLabel="主导航" style={[s.dockTabs, { backgroundColor: c.surface, borderColor: c.border, borderRadius: ember ? 36 : 27 }]}>
        {tabs.map((tab, index) => {
          const selected = nav === tab.id
          const warmAccent = selected && ember && c.isDark
          return <Pressable key={tab.id} accessibilityRole="tab" accessibilityLabel={tab.title} accessibilityState={{ selected }}
            onPress={() => { setNavActiveId(tab.id) }} style={[s.dockTab, { borderRadius: ember ? 29 : 21, backgroundColor: selected ? c.gold : ember ? c.raised : 'transparent' }]}>
            {warmAccent && <GradientFill from="#e5b1fb" to="#ff9b65" />}
            <Glyph name={tabIcons[index]} color={selected ? c.onGold : c.muted} size={24} />
            <Text numberOfLines={1} style={{ color: selected ? c.onGold : c.muted, fontSize: 13, fontWeight: selected ? '700' : '500' }}>{tab.title}</Text>
          </Pressable>
        })}
      </View>}
    </View> : <MiniPlayer componentId={componentId} bottom={miniBottom} onHeight={setMiniHeight} />)}
    <ThemeCenter visible={themesOpen} onClose={() => { setThemesOpen(false) }} />
    <Sheet visible={sourceOpen} title="音乐平台" onClose={() => { setSourceOpen(false) }}>
      {songlistState.sources.map(id => <Choice key={id} label={SOURCE_NAMES[id] ?? id} selected={(!isBrowse || !qishui) && source === id} onPress={() => { sourceChosen.current = true; setSource(id); setQishui(false); void saveData('auralis.browseSource', id); setSourceOpen(false) }} />)}
      {isBrowse && <Choice label={QISHUI_SOURCE_LABEL} selected={qishui} onPress={() => {
        sourceChosen.current = true
        setQishui(true)
        void saveData('auralis.browseSource', 'qishui')
        setSourceOpen(false)
      }} />}
    </Sheet>
  </View></PlayerClearance.Provider>
}
const s = StyleSheet.create({
  root: { flex: 1 }, toolbar: { flexDirection: 'row', alignItems: 'center', gap: 13.5, paddingBottom: 1 },
  tabs: { flexDirection: 'row', borderRadius: 17, padding: 4.5 }, tab: { flex: 1, minHeight: 48, paddingHorizontal: 9, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tools: { flexDirection: 'row', alignItems: 'center', gap: 13.5, marginLeft: 'auto' }, tool: { borderWidth: 0 }, source: { minHeight: 54, width: 132, paddingHorizontal: 8, flexDirection: 'row', gap: 8, alignItems: 'center' },
  secondary: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 18 },
  dock: { width: '100%', maxWidth: 790, alignSelf: 'center', paddingHorizontal: 16, gap: 6 },
  dockTabs: { flexDirection: 'row', borderWidth: 1, padding: 5, gap: 6 },
  dockTab: { flex: 1, minHeight: 52, paddingVertical: 4, alignItems: 'center', justifyContent: 'center', gap: 2, overflow: 'hidden' },
})
