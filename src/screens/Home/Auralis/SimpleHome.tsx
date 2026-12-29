import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, BackHandler, Keyboard, Platform, Pressable, ScrollView, StatusBar as NativeStatusBar, StyleSheet, Text, View } from 'react-native'
import NativeBrowse from '@/components/common/NativeBrowse'
import { useNavActiveId } from '@/store/common/hook'
import commonState from '@/store/common/state'
import { useSettingValue } from '@/store/setting/hook'
import { useMyList } from '@/store/list/hook'
import { getListMusics, setActiveList } from '@/core/list'
import { setNavActiveId } from '@/core/common'
import { playList } from '@/core/player/player'
import { getRecommendations, type Recommendation } from '@/core/recommendations'
import { startRadioQueue } from '@/core/player/qishuiRadio'
import { createGenreFeed } from '@/core/player/genreRadio'
import { LIST_IDS } from '@/config/constant'
import { useWindowSize } from '@/utils/hooks'
import { ContentWindowProvider } from '@/utils/hooks/useWindowSize'
import { useAuralis, PlayerClearance, navigationUsesUnderline } from '@/theme/auralis'
import { toast } from '@/utils/tools'
import { navigations } from '@/navigation'
import StatusBar from '@/components/common/StatusBar'
import ThemeBackdrop from '@/components/common/ThemeBackdrop'
import LiquidSurface from '@/components/common/LiquidSurface'
import Image from '@/components/common/Image'
import SceneTransition from '@/components/common/SceneTransition'
import Main from '../Horizontal/Main'
import { AdvancedSettingsPage } from '../Views/Setting/Main'
import ListNameEdit, { type ListNameEditType } from '../Views/Mylist/MyList/ListNameEdit'
import Settings, { advancedSettingsTitles } from './Settings'
import { settingsTitle, type SettingsRoute } from './SettingsNavigation'
import AllMusic from './AllMusic'
import VehicleMedia from './VehicleMedia'
import MiniPlayer from './MiniPlayer'
import NativeHomeNavigation from './NativeHomeNavigation'
import NativeHomeChrome from '@/components/common/NativeHomeChrome'
import { useNativePalette } from '@/components/common/NativeGallery'
import { openCoverWorld } from '@/screens/PlayDetail/coverWorld'
import RecordArtwork from './RecordArtwork'
import QishuiRadioSheet from './QishuiRadioSheet'
import { Action, Choice, Glyph, Sheet } from './Primitives'

const roots = ['nav_discover', 'nav_mine']
const genres = [['粤语', 'album'], ['华语', 'music-note'], ['欧美', 'public'], ['R&B', 'graphic-eq'], ['KPOP', 'star-border'], ['电子', 'equalizer'], ['Hip-Hop', 'headset'], ['民谣', 'piano'], ['纯音乐', 'spa'], ['古典', 'piano'], ['影视', 'movie'], ['日语', 'language']] as const
const openList = (id: string) => { setActiveList(id); setNavActiveId('nav_love') }

function Artwork({ music, size, square = false }: { music?: LX.Music.MusicInfo, size: number, square?: boolean }) {
  const c = useAuralis(), uri = music?.meta.picUrl
  return <View style={{ width: size, height: size, backgroundColor: c.raised, borderRadius: square ? 14 : 10, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
    {uri ? <Image url={uri} style={StyleSheet.absoluteFill} /> : <RecordArtwork size={size} square />}
  </View>
}

function GenreChoices({ onPlay, pending, limit, inSheet = false }: { onPlay: (genre: string) => void, pending: string, limit?: number, inSheet?: boolean }) {
  const c = useAuralis()
  return <View style={s.genres}>{genres.slice(0, limit).map(([name, icon]) => <Pressable key={name} accessibilityRole="button" accessibilityLabel={`随机播放${name}音乐`} accessibilityState={{ disabled: !!pending, busy: pending === name }} disabled={!!pending} onPress={() => { onPlay(name) }}
    style={({ pressed }) => [s.genre, { backgroundColor: inSheet ? c.raised : c.surface, opacity: pressed || pending && pending !== name ? .6 : 1 }]}>
    {pending === name ? <ActivityIndicator color={c.gold} size={26} /> : <Glyph name={icon} color={c.gold} size={26} />}<Text style={{ color: c.text, fontSize: 15, marginTop: 12 }}>{pending === name ? '正在选歌…' : name}</Text>
  </Pressable>)}</View>
}

function SimpleDiscover({ componentId, onScenes, onGenre, pendingGenre }: { componentId: string, onScenes: () => void, onGenre: (genre: string) => void, pendingGenre: string }) {
  const c = useAuralis(), window = useWindowSize()
  const disabled = useSettingValue('common.disabledMusicSources'), api = useSettingValue('common.apiSource')
  const [items, setItems] = useState<Recommendation[]>([]), [loading, setLoading] = useState(true), [error, setError] = useState('')
  const [revision, setRevision] = useState(0), [busy, setBusy] = useState(false)
  const alive = useRef(false), starting = useRef(false)
  useEffect(() => {
    let current = true; alive.current = true; setLoading(true); setError('')
    void getRecommendations().then(value => { if (current) setItems(value) }).catch(cause => { if (current) setError(cause instanceof Error ? cause.message : '推荐暂未加载，请重试') }).finally(() => { if (current) setLoading(false) })
    return () => { current = false; alive.current = false }
  }, [revision, disabled, api])
  const play = async (selected = 0) => {
    if (!items.length || starting.current) return
    starting.current = true; setBusy(true)
    try {
      const ordered = [...items.slice(selected), ...items.slice(0, selected)].map(row => row.music)
      if (await startRadioQueue('为你推荐', async () => (await getRecommendations()).map(row => row.music), () => alive.current, ordered)) {
        await playList(LIST_IDS.TEMP, 0)
        if (alive.current) navigations.pushPlayDetailScreen(componentId, true)
      }
    } catch (cause) { toast(cause instanceof Error ? cause.message : '暂时无法播放，请检查音源') }
    finally { starting.current = false; if (alive.current) setBusy(false) }
  }
  const cardSize = Math.max(140, Math.min(245, (window.width - 58) / 2))
  if (Platform.OS === 'android') return <NativeBrowse scene="simple-discover" gutter={20} bottom={200} onRefresh={() => { setRevision(value => value + 1) }} refreshing={loading} sections={[
    { key: 'curated', kind: 'shelf', items: [
      { key: 'recommended', title: '为你推荐', detail: '每天都有好音乐', image: items[0]?.music.meta.picUrl, icon: 'album', endIcon: 'play-arrow', disabled: loading || busy || !items.length, onPress: () => { void play(0) } },
      { key: 'discovery', title: '一首就心动', detail: '发现新的喜欢', image: items[Math.max(0, Math.min(3, items.length - 1))]?.music.meta.picUrl, icon: 'album', endIcon: 'play-arrow', disabled: loading || busy || !items.length, onPress: () => { void play(Math.min(3, items.length - 1)) } },
    ] },
    { key: 'songs', title: '此刻，听点喜欢的', actionLabel: '换一批推荐', actionIcon: 'refresh', actionDisabled: loading || busy, onAction: () => { setRevision(value => value + 1) },
      items: items.slice(0, 3).map((item, index) => ({ key: item.music.id, title: item.music.name, detail: item.music.singer, image: item.music.meta.picUrl, endIcon: 'play-arrow', disabled: busy, onPress: () => { void play(index) } })) },
    (loading || !!error || !items.length) && { key: 'state', kind: 'status', items: [{ key: 'status', title: error ? '重新加载推荐' : loading ? '正在挑选好歌…' : '还没有推荐歌曲',
      detail: error || (!loading ? '连接音乐平台，或从本地曲库开始聆听' : undefined), loading, icon: error ? 'refresh' : 'music-note',
      onPress: error ? () => { setRevision(value => value + 1) } : !loading ? () => { setNavActiveId('nav_mine') } : undefined }] },
    { key: 'genres', title: '听我想听', kind: 'chips', columns: 3, actionLabel: '更多听歌场景', actionIcon: 'chevron-right', onAction: onScenes,
      items: genres.slice(0, 6).map(([name, icon]) => ({ key: name, title: pendingGenre === name ? '正在选歌…' : name, icon, loading: pendingGenre === name, disabled: !!pendingGenre, onPress: () => { onGenre(name) } })) },
  ]} />
  return <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 200 }}>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingBottom: 8 }}>
      {[['为你推荐', '每天都有好音乐', 0], ['一首就心动', '发现新的喜欢', Math.min(3, items.length - 1)]] .map(([title, detail, index]) => <Pressable key={title} accessibilityRole="button" accessibilityLabel={`播放${title}`} disabled={loading || busy || !items.length}
        onPress={() => { void play(Number(index)) }} style={({ pressed }) => ({ width: cardSize + 20, padding: 10, backgroundColor: c.surface, borderRadius: 22, opacity: pressed ? .76 : 1 })}>
        <Artwork music={items[Math.max(0, Number(index))]?.music} size={cardSize} square />
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', paddingTop: 14, paddingBottom: 6 }}><View style={{ flex: 1 }}>
          <Text style={{ color: c.text, fontSize: 21, fontWeight: '700' }}>{title}</Text><Text style={{ color: c.muted, fontSize: 14, marginTop: 5 }}>{detail}</Text>
        </View><View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: c.gold, alignItems: 'center', justifyContent: 'center' }}><Glyph name="play-arrow" size={25} color={c.onGold} /></View></View>
      </Pressable>)}
    </ScrollView>
    <View style={s.section}><Text style={{ color: c.text, fontSize: 22, fontWeight: '700', flex: 1 }}>此刻，听点喜欢的</Text><Action label="换一批推荐" icon="refresh" disabled={loading || busy} onPress={() => { setRevision(value => value + 1) }} style={s.bare} /></View>
    {loading && <View style={s.status}><ActivityIndicator color={c.gold} /><Text style={{ color: c.muted, fontSize: 16 }}>正在挑选好歌…</Text></View>}
    {!!error && <Choice label="重新加载推荐" detail={error} onPress={() => { setRevision(value => value + 1) }} />}
    {!loading && !items.length && !error && <Choice label="还没有推荐歌曲" detail="连接音乐平台，或从本地曲库开始聆听" onPress={() => { setNavActiveId('nav_mine') }} />}
    {!!items.length && <View style={{ backgroundColor: c.surface, borderRadius: 22, padding: 8 }}>{items.slice(0, 3).map((item, index) => <Pressable key={item.music.id} accessibilityRole="button" accessibilityLabel={`播放 ${item.music.name}`} disabled={busy} onPress={() => { void play(index) }} style={({ pressed }) => [s.song, { opacity: pressed ? .72 : 1 }]}>
      <Artwork music={item.music} size={56} /><View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={{ color: c.text, fontSize: 17, fontWeight: '600' }}>{item.music.name}</Text><Text numberOfLines={1} style={{ color: c.muted, fontSize: 14, marginTop: 5 }}>{item.music.singer}</Text></View><Glyph name="play-arrow" color={c.muted} />
    </Pressable>)}</View>}
    <View style={s.section}><Text style={{ color: c.text, fontSize: 22, fontWeight: '700', flex: 1 }}>听我想听</Text><Action label="更多听歌场景" icon="chevron-right" onPress={onScenes} style={s.bare} /></View>
    <GenreChoices onPlay={onGenre} pending={pendingGenre} limit={6} />
  </ScrollView>
}

function SimpleLibrary() {
  const c = useAuralis(), lists = useMyList(), create = useRef<ListNameEditType>(null)
  const [previews, setPreviews] = useState<Record<string, { count: number, music?: LX.Music.MusicInfo }>>({})
  useEffect(() => {
    let alive = true
    const load = () => { void Promise.all(lists.map(async list => { const rows = await getListMusics(list.id); return [list.id, { count: rows.length, music: rows[0] }] as const })).then(rows => { if (alive) setPreviews(Object.fromEntries(rows)) }) }
    load(); global.app_event.on('myListMusicUpdate', load)
    return () => { alive = false; global.app_event.off('myListMusicUpdate', load) }
  }, [lists])
  return <>{Platform.OS === 'android' ? <NativeBrowse scene="simple-library" gutter={20} bottom={200} sections={[
    { key: 'account', kind: 'tiles', columns: 1, items: [{ key: 'account', title: '我的音乐', detail: '连接账号，收藏每一份喜欢', icon: 'person-outline', onPress: () => { global.app_event.showAccountLogin() } }] },
    { key: 'quick', kind: 'chips', columns: 3, items: [
      { key: 'love', title: '喜欢', detail: `${previews[LIST_IDS.LOVE]?.count ?? 0} 首`, image: previews[LIST_IDS.LOVE]?.music?.meta.picUrl, icon: 'favorite-border', onPress: () => { openList(LIST_IDS.LOVE) } },
      { key: 'history', title: '最近', detail: '最近播放', icon: 'history', onPress: () => { setNavActiveId('nav_play_history') } },
      { key: 'local', title: '本地', detail: '设备与 USB', icon: 'folder-open', onPress: () => { setNavActiveId('nav_local') } },
    ] },
    { key: 'playlists', title: '我的歌单', actionLabel: '新建歌单', actionIcon: 'add', onAction: () => { create.current?.showCreate(0) },
      items: lists.map(list => ({ key: list.id, title: list.name, detail: `${previews[list.id]?.count ?? 0} 首歌曲`, image: previews[list.id]?.music?.meta.picUrl, icon: 'queue-music', onPress: () => { openList(list.id) } })) },
    { key: 'library', items: [
      { key: 'all', title: '全部歌曲', detail: '收藏与本地音乐', icon: 'library-music', onPress: () => { setNavActiveId('nav_all_music') } },
      { key: 'oem', title: '原车媒体', detail: '原车播放信息与控制', icon: 'radio', onPress: () => { setNavActiveId('nav_oem_media') } },
    ] },
  ]} /> : <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 20, paddingBottom: 200 }}>
    <Pressable accessibilityRole="button" accessibilityLabel="打开账号中心" onPress={() => { global.app_event.showAccountLogin() }} style={[s.account, { backgroundColor: c.surface }]}>
      <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' }}><Glyph name="person-outline" size={30} color={c.gold} /></View>
      <View style={{ flex: 1 }}><Text style={{ color: c.text, fontSize: 20, fontWeight: '700' }}>我的音乐</Text><Text style={{ color: c.muted, fontSize: 14, marginTop: 5 }}>连接账号，收藏每一份喜欢</Text></View><Glyph name="chevron-right" color={c.muted} />
    </Pressable>
    <View style={[s.quick, { marginTop: 20 }]}>{[
      { name: '喜欢', icon: 'favorite-border', detail: `${previews[LIST_IDS.LOVE]?.count ?? 0} 首`, action: () => { openList(LIST_IDS.LOVE) }, music: previews[LIST_IDS.LOVE]?.music },
      { name: '最近', icon: 'history', detail: '最近播放', action: () => { setNavActiveId('nav_play_history') } },
      { name: '本地', icon: 'folder-open', detail: '设备与 USB', action: () => { setNavActiveId('nav_local') } },
    ].map(item => <Pressable key={item.name} accessibilityRole="button" accessibilityLabel={item.name} onPress={item.action} style={({ pressed }) => [s.quickItem, { backgroundColor: c.surface, opacity: pressed ? .7 : 1 }]}>
      {item.music ? <Artwork music={item.music} size={58} /> : <View style={{ minHeight: 58, justifyContent: 'center' }}><Glyph name={item.icon} size={32} color={c.gold} /></View>}
      <Text style={{ color: c.text, fontSize: 17, marginTop: 12, fontWeight: '600' }}>{item.name}</Text><Text style={{ color: c.muted, fontSize: 13, marginTop: 5 }}>{item.detail}</Text>
    </Pressable>)}</View>
    <View style={s.section}><Text style={{ color: c.text, fontSize: 22, fontWeight: '700', flex: 1 }}>我的歌单</Text><Action label="新建歌单" icon="add" style={s.bare} onPress={() => { create.current?.showCreate(0) }} /></View>
    {lists.map(list => <Pressable key={list.id} accessibilityRole="button" accessibilityLabel={`打开歌单 ${list.name}`} onPress={() => { openList(list.id) }} style={({ pressed }) => [s.song, { opacity: pressed ? .7 : 1 }]}>
      <Artwork music={previews[list.id]?.music} size={68} /><View style={{ flex: 1 }}><Text numberOfLines={2} style={{ color: c.text, fontSize: 17, fontWeight: '600' }}>{list.name}</Text><Text style={{ color: c.muted, fontSize: 14, marginTop: 5 }}>{previews[list.id]?.count ?? 0} 首歌曲</Text></View><Glyph name="chevron-right" color={c.muted} />
    </Pressable>)}
    <Choice label="全部歌曲" detail="收藏与本地音乐" onPress={() => { setNavActiveId('nav_all_music') }} />
    <Choice label="原车媒体" detail="原车播放信息与控制" onPress={() => { setNavActiveId('nav_oem_media') }} />
  </ScrollView>}<ListNameEdit ref={create} /></>
}

/** Coda 视觉参考：https://github.com/Wow-CaiCai/Coda；使用 LX 原有原生页面与数据。 */
export default function SimpleHome({ componentId, category, onCategory }: { componentId: string } & SettingsRoute) {
  const c = useAuralis(), window = useWindowSize(), nav = useNavActiveId(), immersive = useSettingValue('ui.immersive')
  const palette = useNativePalette()
  const underline = navigationUsesUnderline(c.material)
  const [scenes, setScenes] = useState(false), [radio, setRadio] = useState(false), [keyboard, setKeyboard] = useState(false)
  const [dockHeight, setDockHeight] = useState(96)
  const miniClearance = keyboard ? 16 : dockHeight + 16
  const [pendingGenre, setPendingGenre] = useState('')
  const genreRun = useRef(0), genreBusy = useRef(false)
  const expanded = window.width > window.height && window.width >= 760, primary = roots.includes(nav)
  const root = useRef<'nav_discover' | 'nav_mine'>(nav === 'nav_discover' ? 'nav_discover' : 'nav_mine')
  if (primary) root.current = nav as typeof root.current
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => { setKeyboard(true) }), hide = Keyboard.addListener('keyboardDidHide', () => { setKeyboard(false) })
    return () => { show.remove(); hide.remove() }
  }, [])
  useEffect(() => {
    genreBusy.current = false; setPendingGenre('')
    return () => { genreRun.current++ }
  }, [nav])
  const playGenre = async (name: string) => {
    if (genreBusy.current) return
    const id = ++genreRun.current, active = () => genreRun.current === id
    genreBusy.current = true; setPendingGenre(name)
    try {
      if (await startRadioQueue(name, createGenreFeed(name), active)) {
        setScenes(false)
        await playList(LIST_IDS.TEMP, 0)
        if (active()) navigations.pushPlayDetailScreen(componentId, true)
      }
    } catch (cause) { if (active()) toast(cause instanceof Error ? cause.message : '暂时无法播放，请检查音源后重试') }
    finally { if (active()) { genreBusy.current = false; setPendingGenre('') } }
  }
  const onGenre = (name: string) => { void playGenre(name) }
  const back = () => {
    if (nav === 'nav_auralis_settings' && category) onCategory(null)
    else setNavActiveId(nav === 'nav_setting' ? commonState.lastNavActiveId : root.current)
  }
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (primary || commonState.componentIds.length > 1) return false
      back()
      return true
    })
    return () => { subscription.remove() }
  }, [category, nav, primary])
  const title = primary ? nav === 'nav_mine' ? '我的' : '音乐'
    : nav === 'nav_auralis_settings' ? settingsTitle(category)
      : nav === 'nav_local' ? '本地 / USB'
        : nav === 'nav_search' ? '搜索音乐'
          : nav === 'nav_setting' ? advancedSettingsTitles[global.lx.settingActiveId] ?? '更多设置' : '我的音乐'
  const openCovers = () => { void openCoverWorld('mosaic', palette).catch(error => { toast(error instanceof Error ? error.message : '封面视界暂未打开，请重试') }) }
  const tabs = [{ id: 'nav_discover', title: '推荐', icon: 'home' }, { id: 'nav_mine', title: '我的', icon: 'library-music' }] as const
  const nativeNav = Platform.OS === 'android'
  const frostedDock = nativeNav && !expanded && c.material === 'frosted-glass'
  const dockBottom = immersive ? 24 : 14
  const navSurface = (selected: boolean, pressed: boolean) => ({
    backgroundColor: selected && !underline ? c.gold : pressed ? c.raised : c.surface,
    borderColor: selected ? c.gold : c.border,
    opacity: pressed ? .65 : 1,
  })
  const navInk = (selected: boolean) => selected ? underline ? c.gold : c.onGold : c.muted
  return <PlayerClearance.Provider value={miniClearance}><View style={{ flex: 1, backgroundColor: c.background, paddingTop: (immersive ? 0 : NativeStatusBar.currentHeight ?? 0) + 12 }}>
    <ThemeBackdrop /><StatusBar />
    <View style={{ flex: 1, flexDirection: 'row' }}>
      {expanded && <View style={{ width: 100, paddingHorizontal: 12, gap: 12, paddingTop: 14, borderRightWidth: .5, borderColor: c.border }}>
        {nativeNav ? <NativeHomeNavigation active={root.current} tabs={tabs} rail style={s.nativeRail} />
          : tabs.map(tab => <Pressable key={tab.id} accessibilityRole="tab" accessibilityLabel={tab.title} accessibilityState={{ selected: root.current === tab.id }} onPress={() => { setNavActiveId(tab.id) }} style={[s.railItem, { backgroundColor: root.current === tab.id ? c.surface : 'transparent' }]}><Glyph name={tab.icon} color={root.current === tab.id ? c.gold : c.muted} /><Text style={{ color: c.text, fontSize: 14 }}>{tab.title}</Text></Pressable>)}
        <Action label="听歌场景" icon="explore" onPress={() => { setScenes(true) }} style={s.bare} /><Action label="设置" icon="settings" onPress={() => { setNavActiveId('nav_auralis_settings') }} style={s.bare} />
      </View>}
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={s.header}>
          {Platform.OS === 'android' ? <NativeHomeChrome title={title}
            titleSize={34} style={{ flex: 1, height: 64 }} buttons={[
              ...(!primary ? [{ id: 'back', label: '返回', icon: 'arrow-back', onPress: back }] : []),
              ...(primary ? [{ id: 'cover-world', label: '封面视界', icon: 'view-carousel', showLabel: true, onPress: openCovers }] : []),
              ...(primary ? [{ id: 'search', label: '搜索音乐', icon: 'search', onPress: () => { setNavActiveId('nav_search') } }, { id: 'more', label: nav === 'nav_mine' ? '设置' : '听歌场景', icon: nav === 'nav_mine' ? 'settings' : 'explore', onPress: () => { if (nav === 'nav_mine') setNavActiveId('nav_auralis_settings'); else setScenes(true) } }] : []),
            ]} /> : <>
          {!primary && <Action label="返回" icon="arrow-back" onPress={back} style={s.bare} />}
          <Text accessibilityRole="header" numberOfLines={1} style={{ color: c.text, fontSize: 34, letterSpacing: -.5, fontWeight: '700', flex: 1 }}>{title}</Text>
          {primary && <><Pressable accessibilityRole="button" onPress={openCovers} style={[s.coverWorld, { backgroundColor: c.surface, borderColor: c.border }]}><Text style={{ color: c.text, fontSize: 15 }}>封面视界</Text></Pressable><Action label="搜索音乐" icon="search" onPress={() => { setNavActiveId('nav_search') }} style={s.bare} /><Action label={nav === 'nav_mine' ? '设置' : '听歌场景'} icon={nav === 'nav_mine' ? 'settings' : 'explore'} onPress={() => { if (nav === 'nav_mine') setNavActiveId('nav_auralis_settings'); else setScenes(true) }} style={s.bare} /></>}
          </>}
        </View>
        <ContentWindowProvider value={{ width: window.width - (expanded ? 100 : 0), height: window.height }}><SceneTransition sceneKey={nav}>
          {nav === 'nav_discover' ? <SimpleDiscover componentId={componentId} onScenes={() => { setScenes(true) }} onGenre={onGenre} pendingGenre={pendingGenre} />
            : nav === 'nav_mine' ? <SimpleLibrary /> : nav === 'nav_auralis_settings' ? <Settings category={category} onCategory={onCategory} />
              : nav === 'nav_setting' ? <AdvancedSettingsPage /> : nav === 'nav_all_music' ? <AllMusic />
                : nav === 'nav_oem_media' ? <VehicleMedia /> : <View style={{ flex: 1, paddingBottom: miniClearance }}><Main /></View>}
        </SceneTransition></ContentWindowProvider>
      </View>
    </View>
    {!keyboard && <View pointerEvents="box-none" onLayout={event => { setDockHeight(Math.ceil(event.nativeEvent.layout.height)) }}
      style={[s.dock, { paddingBottom: dockBottom, paddingLeft: expanded ? 112 : 16 }]}>
      {frostedDock && <LiquidSurface palette={c} radius={c.radius} />}
      {!expanded && nativeNav && <NativeHomeNavigation active={root.current} tabs={tabs} spread style={[s.nativeDock, { bottom: dockBottom }]} />}
      {!expanded && (nativeNav ? <View pointerEvents="none" style={s.dockSlot} /> : <Pressable accessibilityRole="tab" accessibilityLabel="推荐" accessibilityState={{ selected: primary && root.current === 'nav_discover' }} onPress={() => { setNavActiveId('nav_discover') }} style={({ pressed }) => [s.dockTab, navSurface(root.current === 'nav_discover', pressed)]}>
        <Glyph name="home" color={navInk(root.current === 'nav_discover')} size={25} />
      </Pressable>)}
      <View style={{ flex: 1, minWidth: 0, maxWidth: 620 }}><MiniPlayer componentId={componentId} placement="docked" minimal useParentGlass={frostedDock} /></View>
      {!expanded && (nativeNav ? <View pointerEvents="none" style={s.dockSlot} /> : <Pressable accessibilityRole="tab" accessibilityLabel="我的音乐" accessibilityState={{ selected: primary && root.current === 'nav_mine' }} onPress={() => { setNavActiveId('nav_mine') }} style={({ pressed }) => [s.dockTab, navSurface(root.current === 'nav_mine', pressed)]}>
        <Glyph name="library-music" color={navInk(root.current === 'nav_mine')} size={25} />
      </Pressable>)}
    </View>}
    <Sheet visible={scenes} title="听我想听" onClose={() => { setScenes(false) }}>
      <Choice label="猜你喜欢" detail="全部已启用平台，为你挑选好歌" onPress={() => { setScenes(false); setNavActiveId('nav_discover') }} />
      <Choice label="我喜欢的" detail="回到熟悉的旋律" onPress={() => { setScenes(false); openList(LIST_IDS.LOVE) }} />
      <Choice label="随心听" detail="汽水个性推荐与场景电台" onPress={() => { setScenes(false); setRadio(true) }} />
      <GenreChoices onPlay={onGenre} pending={pendingGenre} inSheet />
    </Sheet>
    {radio && <QishuiRadioSheet onClose={() => { setRadio(false) }} />}
  </View></PlayerClearance.Provider>
}
const s = StyleSheet.create({
  coverWorld: { minHeight: 48, paddingHorizontal: 14, borderRadius: 24, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  header: { minHeight: 64, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, gap: 8 },
  bare: { borderWidth: 0, backgroundColor: 'transparent', borderRadius: 28 },
  section: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 24, paddingBottom: 10 },
  song: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 80, padding: 8 },
  genres: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, genre: { flexBasis: '30%', flexGrow: 1, minHeight: 100, borderRadius: 18, alignItems: 'center', justifyContent: 'center', padding: 10 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 24 },
  account: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 22, padding: 20 },
  quick: { flexDirection: 'row', gap: 12 }, quickItem: { flex: 1, minWidth: 0, borderRadius: 20, padding: 14 },
  railItem: { minHeight: 80, alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 22 },
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  dockTab: { width: 52, height: 52, borderRadius: 26, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  nativeRail: { width: '100%', height: 168 },
  nativeDock: { position: 'absolute', left: 16, right: 16, top: 8 },
  dockSlot: { width: 52, height: 52 },
})
