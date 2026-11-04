import { useEffect, useRef, useState } from 'react'
import { BackHandler, Keyboard, Pressable, StatusBar as RNStatusBar, StyleSheet, Text, View } from 'react-native'
import { Navigation } from 'react-native-navigation'
import { useComponentIds, useNavActiveId } from '@/store/common/hook'
import { useSettingValue } from '@/store/setting/hook'
import commonState from '@/store/common/state'
import { setNavActiveId, exitApp } from '@/core/common'
import { screenkeepAwake, screenUnkeepAwake, setNavigationBarLight } from '@/utils/nativeModules/utils'
import { useWindowSize } from '@/utils/hooks'
import { getData, saveData } from '@/plugins/storage'
import { COMPONENT_IDS, type NAV_ID_Type } from '@/config/constant'
import songlistState from '@/store/songlist/state'
import StatusBar from '@/components/common/StatusBar'
import ThemeBackdrop from '@/components/common/ThemeBackdrop'
import ThemeCenter from './ThemeCenter'
import { AURALIS, useAuralis } from '@/theme/auralis'
import Discover from './Discover'
import { SOURCE_NAMES } from './sources'
import Mine from './Mine'
import Settings from './Settings'
import Rankings from './Rankings'
import AllMusic from './AllMusic'
import Main from '../Horizontal/Main'
import MiniPlayer from './MiniPlayer'
import { Action, Choice, Glyph, Sheet } from './Primitives'

const tabs: Array<{ id: NAV_ID_Type, title: string }> = [
  { id: 'nav_discover', title: '发现' }, { id: 'nav_songlist', title: '歌单' }, { id: 'nav_top', title: '排行榜' }, { id: 'nav_mine', title: '我的' },
]
const titles: Partial<Record<NAV_ID_Type, string>> = {
  nav_search: '搜索音乐', nav_all_music: '全部歌曲', nav_auralis_settings: '设置', nav_setting: '更多设置', nav_love: '我的歌单', nav_local: '本地音乐', nav_onedrive: 'OneDrive', nav_play_history: '最近播放',
  nav_daily_rec: '每日推荐', nav_my_playlist: '网易云歌单', nav_subscribed_albums: '收藏的专辑', nav_followed_artists: '关注的歌手',
}

export default function AuralisHome({ componentId }: { componentId: string }) {
  const c = useAuralis()
  const { width } = useWindowSize()
  const nav = useNavActiveId()
  const componentIds = useComponentIds()
  const keepAwake = useSettingValue('ui.keepAwake')
  const immersive = useSettingValue('ui.immersive')
  const playerFullscreen = useSettingValue('ui.playerFullscreen')
  const playerLayout = useSettingValue('ui.playerLayout')
  const immersivePlayer = useSettingValue('ui.immersivePlayer')
  const fullscreenMargin = useSettingValue('ui.fullscreenMargin')
  const dynamic = useSettingValue('theme.dynamicBg')
  const [source, setSource] = useState<LX.OnlineSource>('wy')
  const [sourceOpen, setSourceOpen] = useState(false)
  const [keyboard, setKeyboard] = useState(false)
  const [themesOpen, setThemesOpen] = useState(false)
  const sourceChosen = useRef(false)
  const rootTab = useRef<NAV_ID_Type>(['nav_local', 'nav_love', 'nav_all_music', 'nav_play_history', 'nav_auralis_settings', 'nav_setting', 'nav_onedrive', 'nav_my_playlist'].includes(nav) ? 'nav_mine' : 'nav_discover')
  const isRoot = tabs.some(item => item.id === nav)
  if (isRoot) rootTab.current = nav
  const availableWidth = width - (immersive ? fullscreenMargin * 2 : 0)
  const compact = availableWidth < 700
  const back = () => { setNavActiveId(nav === 'nav_setting' ? 'nav_auralis_settings' : rootTab.current) }

  useEffect(() => {
    void getData<LX.OnlineSource>('auralis.browseSource').then(saved => { if (!sourceChosen.current && saved && songlistState.sources.includes(saved)) setSource(saved) })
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
      const hidden = immersive || (item.name === COMPONENT_IDS.playDetail && (immersivePlayer || (playerLayout === 'auralis' && playerFullscreen)))
      Navigation.mergeOptions(item.id, { statusBar: { visible: !hidden, style: c.isDark ? 'light' : 'dark' }, navigationBar: { visible: !hidden, backgroundColor: c.background } })
    }
    setNavigationBarLight(!c.isDark)
  }, [immersive, immersivePlayer, playerFullscreen, playerLayout, componentIds, c.background, c.isDark])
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

  return <View style={[s.root, { backgroundColor: dynamic ? 'transparent' : c.background, padding: immersive ? fullscreenMargin : 0, paddingTop: (immersive ? fullscreenMargin : RNStatusBar.currentHeight ?? 0) + 22.5 }]}>
    {!dynamic && <ThemeBackdrop />}
    <StatusBar />
    <View style={[s.toolbar, { paddingHorizontal: compact ? 16 : AURALIS.gutter, flexWrap: compact && isRoot ? 'wrap' : 'nowrap' }]}>
      {isRoot ? <View style={[s.tabs, { backgroundColor: c.surface, borderRadius: c.radius, width: compact ? '100%' : Math.min(394, availableWidth - 398) }]}>
        {tabs.map(tab => <Pressable key={tab.id} accessibilityRole="tab" accessibilityState={{ selected: nav === tab.id }} onPress={() => { setNavActiveId(tab.id) }} style={[s.tab, { borderRadius: Math.max(6, c.radius - 5), backgroundColor: nav === tab.id ? c.gold : 'transparent' }]}>
          <Text numberOfLines={1} style={{ color: nav === tab.id ? c.onGold : c.muted, fontSize: 18, fontWeight: '700' }}>{tab.title}</Text>
        </Pressable>)}
      </View> : <View style={s.secondary}><Action label="返回" icon="arrow-back" onPress={back} /><Text accessibilityRole="header" style={{ color: c.text, fontSize: 26, fontWeight: '700', flex: 1 }}>{titles[nav] ?? '音乐'}</Text></View>}
      <View style={[s.tools, compact && { gap: 8 }]}>
        {isRoot && (nav === 'nav_mine' ? <Action label="设置" icon="settings" style={s.tool} onPress={() => { setNavActiveId('nav_auralis_settings') }} /> : <Pressable accessibilityRole="button" accessibilityLabel="选择音乐平台" onPress={() => { setSourceOpen(true) }} style={[s.source, compact && { width: 115 }]}><Text numberOfLines={1} style={{ color: c.text, fontSize: 16, flexShrink: 1 }}>{SOURCE_NAMES[source] ?? source}</Text><Glyph name="expand-more" size={19} color={c.muted} /></Pressable>)}
        {nav !== 'nav_search' && <Action label="搜索音乐" icon="search" style={s.tool} onPress={() => { setNavActiveId('nav_search') }} />}
        {isRoot && <Action label="装扮中心" icon="palette" style={s.tool} onPress={() => { setThemesOpen(true) }} />}
        {isRoot && <Action label="退出 LX-N Music" icon="power-settings-new" style={s.tool} onPress={() => { exitApp('auralis_power') }} />}
      </View>
    </View>
    <View style={{ flex: 1 }}>
      {nav === 'nav_discover' || nav === 'nav_songlist' ? <Discover key={nav} source={source} componentId={componentId} playlists={nav === 'nav_songlist'} />
        : nav === 'nav_top' ? <Rankings source={source} />
          : nav === 'nav_mine' ? <Mine componentId={componentId} />
          : nav === 'nav_auralis_settings' ? <Settings />
            : nav === 'nav_all_music' ? <AllMusic />
            : <View style={{ flex: 1, paddingBottom: 118 }}><Main /></View>}
    </View>
    {!keyboard && <MiniPlayer componentId={componentId} />}
    <ThemeCenter visible={themesOpen} onClose={() => { setThemesOpen(false) }} />
    <Sheet visible={sourceOpen} title="音乐平台" onClose={() => { setSourceOpen(false) }}>
      {songlistState.sources.map(id => <Choice key={id} label={SOURCE_NAMES[id] ?? id} selected={source === id} onPress={() => { sourceChosen.current = true; setSource(id); void saveData('auralis.browseSource', id); setSourceOpen(false) }} />)}
    </Sheet>
  </View>
}
const s = StyleSheet.create({
  root: { flex: 1 }, toolbar: { flexDirection: 'row', alignItems: 'center', gap: 13.5, paddingBottom: 1 },
  tabs: { flexDirection: 'row', borderRadius: 17, padding: 4.5 }, tab: { flex: 1, minHeight: 48, paddingHorizontal: 9, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tools: { flexDirection: 'row', alignItems: 'center', gap: 13.5, marginLeft: 'auto' }, tool: { borderWidth: 0 }, source: { minHeight: 54, width: 132, paddingHorizontal: 8, flexDirection: 'row', gap: 8, alignItems: 'center' },
  secondary: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 18 },
})
