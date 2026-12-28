import { useEffect, useRef, useState } from 'react'
import { Image, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View, useWindowDimensions } from 'react-native'
import NativeBrowse from '@/components/common/NativeBrowse'
import { AURALIS, useAuralis } from '@/theme/auralis'
import { musicType } from '@/theme/musicTypography'
import { useWindowSize } from '@/utils/hooks'
import { useMyList } from '@/store/list/hook'
import { getListMusics, setActiveList } from '@/core/list'
import { setNavActiveId, updateSetting } from '@/core/common'
import { setApiSource } from '@/core/apiSource'
import { isMusicSourceEnabled, managedMusicSources, withMusicSourceEnabled } from '@/core/music/sourceAvailability'
import { useSettingValue } from '@/store/setting/hook'
import { useStatus, useUserApiList } from '@/store/userApi'
import { QISHUI_SOURCE_LABEL, SOURCE_NAMES } from './sources'
import { LIST_IDS } from '@/config/constant'
import ListNameEdit, { type ListNameEditType } from '../Views/Mylist/MyList/ListNameEdit'
import ListImportExport, { type ListImportExportType } from '../Views/Setting/settings/Backup/ListImportExport'
import SourceImport from './SourceImport'
import QingMusicSources from './QingMusicSources'
import { navigations } from '@/navigation'
import { Choice, Glyph, Section, Sheet } from './Primitives'
import { browseIntent } from './intents'
import PlaylistShare from './PlaylistShare'
import AmbientLight from './AmbientLight'
import { homeColumns } from './homeColumns'
import { playlistShareEnabled } from '@/core/playlistShare'

export default function Mine({ componentId, shortWide = false }: { componentId: string, shortWide?: boolean }) {
  const c = useAuralis()
  const { width } = useWindowSize()
  const { fontScale } = useWindowDimensions()
  const [gridWidth, setGridWidth] = useState(Math.max(0, width - (width < 560 ? 32 : AURALIS.gutter * 2)))
  const columns = homeColumns(gridWidth, fontScale)
  const narrow = columns === 1
  const tileBasis = Math.max(0, (gridWidth - (columns - 1) * 10) / columns)
  const layout: string = narrow ? 'list' : 'cards'
  const lists = useMyList()
  const [loveCount, setLoveCount] = useState(0)
  const [sourcesOpen, setSourcesOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)
  const create = useRef<ListNameEditType>(null)
  const importer = useRef<ListImportExportType>(null)
  const [sourceImport, setSourceImport] = useState(false)
  const [qingMusicOpen, setQingMusicOpen] = useState(false)
  const [ambientOpen, setAmbientOpen] = useState(false)
  useEffect(() => { if (Platform.OS === 'android') setGridWidth(Math.max(0, width - (width < 560 ? 32 : AURALIS.gutter * 2))) }, [width])
  useEffect(() => {
    let active = true
    const update = () => { void getListMusics(LIST_IDS.LOVE).then(songs => { if (active) setLoveCount(songs.length) }) }
    update()
    global.app_event.on('myListMusicUpdate', update)
    return () => { active = false; global.app_event.off('myListMusicUpdate', update) }
  }, [])
  const openList = (id: string) => { setActiveList(id); setNavActiveId('nav_love') }
  const created = lists.slice(2).filter(item => !('sourceListId' in item && item.sourceListId))
  const collected = lists.slice(2).filter(item => 'sourceListId' in item && item.sourceListId)
  const tile = (title: string, subtitle: string, icon: string, onPress: () => void, artwork?: number, lead = false) => {
    const list = !shortWide && (layout === 'list' || narrow)
    const artworkBehind = false
    const tone = layout === 'collage' && lead ? c.raised : c.surface
    return <Pressable key={title} accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => [s.tile, !list && { flexBasis: tileBasis }, list && s.lineTile, shortWide && s.shortTile, !shortWide && lead && layout === 'collage' && !narrow && s.leadTile,
        { backgroundColor: tone, borderColor: 'transparent', borderRadius: 18, opacity: pressed ? 0.74 : 1 }]}>
      {!!artworkBehind && <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Image source={artwork} resizeMode="cover" style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: tone, opacity: c.isDark ? 0.64 : 0.88 }]} />
      </View>}
      <View style={[s.tileIcon, { backgroundColor: artworkBehind ? tone : c.raised, borderRadius: c.material === 'cobalt' ? 22 : Math.min(13, c.radius) }]}>
        <Glyph name={icon} color={c.gold} size={24} />
      </View>
      <View style={s.tileText}><Text style={[musicType.title, { color: c.text }]}>{title}</Text>
        <Text style={[musicType.detail, { color: c.muted }]}>{subtitle}</Text>
      </View>
      {list && <Glyph name="chevron-right" color={c.muted} size={20} />}
    </Pressable>
  }
  const vertical = !shortWide && (layout === 'list' || narrow)
  const row = [s.row, vertical && s.column, !vertical && s.wrap]
  return <>
    {Platform.OS === 'android' ? <NativeBrowse scene="mine" gutter={width < 560 ? 16 : AURALIS.gutter} bottom={c.miniClearance} sections={[
      { key: 'my-music', title: '我的音乐', kind: 'tiles', columns: shortWide ? columns : narrow ? 1 : columns, items: [
        { key: 'love', title: '我喜欢', detail: `${loveCount} 首歌曲`, icon: 'favorite-border', onPress: () => { openList(LIST_IDS.LOVE) } },
        { key: 'history', title: '最近播放', detail: '收听记录', icon: 'history', onPress: () => { setNavActiveId('nav_play_history') } },
        { key: 'all', title: '全部歌曲', detail: '收藏与本地音乐', icon: 'library-music', onPress: () => { setNavActiveId('nav_all_music') } },
      ] },
      { key: 'library', title: '音乐库', kind: 'tiles', columns, actionLabel: '管理音乐库', actionIcon: 'settings', onAction: () => { setSourcesOpen(true) }, items: [
        { key: 'local', title: '本地音乐', detail: '设备与 USB', icon: 'folder-open', onPress: () => { setNavActiveId('nav_local') } },
        { key: 'oem', title: '原车媒体', detail: '本地 / USB 与原车播放', icon: 'radio', onPress: () => { setNavActiveId('nav_oem_media') } },
        { key: 'source', title: '导入音源', detail: '洛雪 JS 或青听配置', icon: 'add', onPress: () => { setSourcesOpen(true) } },
      ] },
      { key: 'ambient', items: [{ key: 'light', title: '氛围灯', detail: '原车主题 · 渐变 · 音乐律动', image: c.isDark ? require('@/resources/auralis/ambience/cabin-dark.webp') : require('@/resources/auralis/ambience/cabin-light.webp'), onPress: () => { setAmbientOpen(true) } }] },
      { key: 'created', title: '我创建的', actionLabel: '新建歌单', actionIcon: 'add', onAction: () => { create.current?.showCreate(0) },
        items: created.length ? created.map(item => ({ key: item.id, title: item.name, icon: 'queue-music', onPress: () => { openList(item.id) } }))
          : [{ key: 'empty', title: '新建歌单，把不同来源的好歌放在一起', icon: 'add', onPress: () => { create.current?.showCreate(0) } }] },
      { key: 'collected', title: '我收藏 / 导入的', actionLabel: '导入歌单', actionIcon: 'download', onAction: () => { setImportOpen(true) }, items: [
        ...(playlistShareEnabled ? [{ key: 'share', title: '歌单分享码', detail: '生成分享码或提取好友的歌单', icon: 'share', onPress: () => { setShareOpen(true) } }] : []),
        ...collected.map(item => ({ key: item.id, title: item.name, icon: 'queue-music', onPress: () => { openList(item.id) } })),
        ...(!collected.length ? [{ key: 'empty', title: '收藏发现里的歌单，或导入已有歌单', icon: 'download', onPress: () => { setImportOpen(true) } }] : []),
      ] },
      { key: 'accounts', title: '平台账号', items: [
        { key: 'account', title: '账号中心', detail: '连接音乐平台和浏览账号歌单', icon: 'person-outline', onPress: () => { global.app_event.showAccountLogin() } },
        { key: 'wy', title: '网易云音乐', detail: '账号歌单、每日推荐、关注歌手与收藏专辑', icon: 'library-music', onPress: () => { setNavActiveId('nav_my_playlist') } },
        { key: 'download', title: '下载管理', detail: '查看进度和已下载的歌曲', icon: 'download', onPress: () => { void navigations.pushDownloadManagerScreen(componentId) } },
        { key: 'daily', title: '每日推荐', icon: 'album', onPress: () => { setNavActiveId('nav_daily_rec') } },
        { key: 'artists', title: '关注的歌手', icon: 'person-outline', onPress: () => { setNavActiveId('nav_followed_artists') } },
        { key: 'albums', title: '收藏的专辑', icon: 'album', onPress: () => { setNavActiveId('nav_subscribed_albums') } },
      ] },
    ]} /> : <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: width < 560 ? 16 : AURALIS.gutter, paddingBottom: c.miniClearance }}>
      <Section title="我的音乐" style={{ minHeight: 32, marginTop: shortWide ? 2 : 18 }} />
      <View style={row} onLayout={event => { setGridWidth(event.nativeEvent.layout.width) }}>
        {tile('我喜欢', `${loveCount} 首歌曲`, 'favorite-border', () => { openList(LIST_IDS.LOVE) }, require('@/resources/auralis/freestyle.webp'), true)}
        {tile('最近播放', '收听记录', 'history', () => { setNavActiveId('nav_play_history') }, require('@/resources/auralis/newest.webp'))}
        {tile('全部歌曲', '收藏与本地音乐', 'library-music', () => { setNavActiveId('nav_all_music') }, require('@/resources/auralis/playlists.webp'))}
      </View>
      <Section title="音乐库" action="管理" onPress={() => { setSourcesOpen(true) }} style={shortWide ? { marginTop: 0, marginBottom: 2 } : undefined} />
      <View style={row}>
        {tile('本地音乐', '设备与 USB', 'folder-open', () => { setNavActiveId('nav_local') })}
        {tile('原车媒体', '本地 / USB 与原车播放', 'radio', () => { setNavActiveId('nav_oem_media') })}
        {tile('导入音源', '洛雪 JS 或青听配置', 'add', () => { setSourcesOpen(true) })}
      </View>
      <AmbientLight />
      <Section title="我创建的" action="新建歌单" onPress={() => { create.current?.showCreate(0) }} />
      {created.length ? created.map(item => <Choice key={item.id} label={item.name} onPress={() => { openList(item.id) }} />) : <Text style={[s.empty, { color: c.muted }]}>新建歌单，把不同来源的好歌放在一起</Text>}
      <Section title="我收藏 / 导入的" action="导入歌单" onPress={() => { setImportOpen(true) }} />
      {playlistShareEnabled && <Choice label="歌单分享码" detail="生成分享码或提取好友的歌单" onPress={() => { setShareOpen(true) }} />}
      {collected.length ? collected.map(item => <Choice key={item.id} label={item.name} onPress={() => { openList(item.id) }} />) : <Text style={[s.empty, { color: c.muted }]}>收藏发现里的歌单，或导入已有歌单</Text>}
      <Section title="平台账号" />
      <Choice label="账号中心" detail="连接音乐平台和浏览账号歌单" onPress={() => { global.app_event.showAccountLogin() }} />
      <Choice label="网易云音乐" detail="账号歌单、每日推荐、关注歌手与收藏专辑" onPress={() => { setNavActiveId('nav_my_playlist') }} />
      <Choice label="下载管理" detail="查看进度和已下载的歌曲" onPress={() => { void navigations.pushDownloadManagerScreen(componentId) }} />
      <Choice label="每日推荐" onPress={() => { setNavActiveId('nav_daily_rec') }} />
      <Choice label="关注的歌手" onPress={() => { setNavActiveId('nav_followed_artists') }} />
      <Choice label="收藏的专辑" onPress={() => { setNavActiveId('nav_subscribed_albums') }} />
    </ScrollView>}
    {ambientOpen && <AmbientLight initiallyOpen hideEntry onClose={() => { setAmbientOpen(false) }} />}
    <Sheet visible={sourcesOpen} title="导入音源" onClose={() => { setSourcesOpen(false) }}>
      <Choice label="导入洛雪音源" detail="手机扫码传送、链接或本地 JS 文件" onPress={() => { setSourcesOpen(false); setSourceImport(true) }} />
      <Choice label="青听音源" detail="导入 music.json，选择线路搜歌" onPress={() => { setSourcesOpen(false); setQingMusicOpen(true) }} />
      <Choice label="账号中心" detail="登录音乐平台和浏览账号歌单" onPress={() => {
        setSourcesOpen(false)
        requestAnimationFrame(() => { global.app_event.showAccountLogin() })
      }} />
      {sourcesOpen && <PlaybackSources />}
      <MusicSourceSwitches />
      <Section title="本地与云端" />
      <Choice label="本地音乐 / USB" detail="扫描设备文件夹与外接存储" onPress={() => { setSourcesOpen(false); setNavActiveId('nav_local') }} />
      <Choice label="OneDrive 音乐库" onPress={() => { setSourcesOpen(false); setNavActiveId('nav_onedrive') }} />
      <Choice label="WebDAV" detail="配置音乐下载目录和歌单同步" onPress={() => { setSourcesOpen(false); global.lx.settingActiveId = 'sync'; setNavActiveId('nav_setting') }} />
    </Sheet>
    <Sheet visible={importOpen} title="导入歌单" onClose={() => { setImportOpen(false) }}>
      {playlistShareEnabled && <Choice label="用分享码导入" onPress={() => { setImportOpen(false); setShareOpen(true) }} />}
      <Choice label="从歌单链接导入" detail="打开平台歌单，再收藏到我的音乐" onPress={() => { setImportOpen(false); browseIntent.importPlaylist = true; setNavActiveId('nav_songlist') }} />
      <Choice label="从备份文件导入" detail="支持 LX Music 歌单备份" onPress={() => { setImportOpen(false); importer.current?.import() }} />
      <Choice label="网易云账号歌单" onPress={() => { setImportOpen(false); setNavActiveId('nav_my_playlist') }} />
      <Choice label="汽水音乐账号歌单" onPress={() => { setImportOpen(false); requestAnimationFrame(() => { global.app_event.showAccountLogin('qishui') }) }} />
    </Sheet>
    {shareOpen && <PlaylistShare onClose={() => { setShareOpen(false) }} onOpenList={openList} />}
    <ListNameEdit ref={create} /><ListImportExport ref={importer} /><SourceImport visible={sourceImport} onClose={() => { setSourceImport(false) }} />
    {qingMusicOpen && <QingMusicSources onClose={() => { setQingMusicOpen(false) }} />}
  </>
}

function PlaybackSources() {
  const sources = useUserApiList()
  const activeId = useSettingValue('common.apiSource')
  const status = useStatus()
  return <>
    <Section title="音源启用管理" />
    <Choice label="内置账号融合音源" detail="网易云、QQ 音乐、酷狗" selected={!activeId} onPress={() => { setApiSource('') }} />
    {sources.length > 0 && <>
      {sources.map(source => <Choice key={source.id} label={source.name} selected={activeId === source.id}
        detail={activeId !== source.id ? '点击启用' : status.status ? '已启用' : status.message === 'initing' ? '初始化中' : '初始化失败，点击重试'}
        onPress={() => { if (activeId !== source.id || !status.status && status.message !== 'initing') setApiSource(source.id) }} />)}
    </>}
  </>
}

function MusicSourceSwitches() {
  const c = useAuralis()
  const disabled = useSettingValue('common.disabledMusicSources')
  return <>
    <Section title="在线平台" />
    <Text style={[musicType.detail, { color: c.muted, marginBottom: 8 }]}>选择在发现、歌单、排行榜和搜索中使用的在线平台。</Text>
    {managedMusicSources.map(id => {
      const name = id === 'qishui' ? QISHUI_SOURCE_LABEL : SOURCE_NAMES[id] ?? id
      const enabled = isMusicSourceEnabled(id, disabled)
      return <View key={id} style={[s.sourceRow, { borderBottomColor: c.border }]}>
        <Text style={[musicType.title, { flex: 1, color: c.text }]}>{name}</Text>
        <Switch accessibilityLabel={`启用${name}音源`} value={enabled}
          thumbColor={enabled ? c.gold : c.muted} trackColor={{ false: c.border, true: c.raised }}
          onValueChange={value => {
            updateSetting({ 'common.disabledMusicSources': withMusicSourceEnabled(id, value) })
          }} />
      </View>
    })}
  </>
}
const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
  column: { flexDirection: 'column', gap: 8 },
  wrap: { flexWrap: 'wrap' },
  tile: { flexGrow: 1, flexBasis: 0, minWidth: 0, minHeight: 118, padding: 11, borderWidth: 1, gap: 8, overflow: 'hidden' },
  lineTile: { flexBasis: 'auto', flexDirection: 'row', alignItems: 'center', minHeight: 68, paddingHorizontal: 13, gap: 12 },
  shortTile: { flexDirection: 'row', alignItems: 'center', minHeight: 66, padding: 8 },
  leadTile: { flexBasis: '100%', minHeight: 104, flexDirection: 'row', alignItems: 'flex-end' },
  tileIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  tileText: { flex: 1, minWidth: 0, gap: 2 },
  empty: { fontSize: 16, paddingVertical: 18, lineHeight: 25 },
  sourceRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth },
})
