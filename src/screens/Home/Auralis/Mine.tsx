import { useEffect, useRef, useState } from 'react'
import { Image, Platform, ScrollView, StyleSheet, Switch, Text, View, useWindowDimensions } from 'react-native'
import NativeBrowse, { type NativeBrowseSection } from '@/components/common/NativeBrowse'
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
import { Choice, Section, Sheet } from './Primitives'
import OptionRow from './OptionRow'
import { browseIntent } from './intents'
import PlaylistShare from './PlaylistShare'
import AmbientLight from './AmbientLight'
import { homeColumns } from './homeColumns'
import { playlistShareEnabled } from '@/core/playlistShare'

export default function Mine({ componentId, shortWide = false }: { componentId: string, shortWide?: boolean }) {
  const c = useAuralis()
  const { width } = useWindowSize()
  const { fontScale } = useWindowDimensions()
  const gutter = width < 560 ? 20 : AURALIS.gutter
  const gridWidth = Math.max(0, width - gutter * 2)
  const columns = homeColumns(gridWidth, fontScale)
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
  const sections: NativeBrowseSection[] = [
    { key: 'my-music', title: '我的音乐', kind: 'options', columns, items: [
      { key: 'love', title: '我喜欢', detail: `${loveCount} 首歌曲`, icon: 'favorite-border', onPress: () => { openList(LIST_IDS.LOVE) } },
      { key: 'history', title: '最近播放', detail: '收听记录', icon: 'history', onPress: () => { setNavActiveId('nav_play_history') } },
      { key: 'all', title: '全部歌曲', detail: '收藏与本地音乐', icon: 'library-music', onPress: () => { setNavActiveId('nav_all_music') } },
    ] },
    { key: 'library', title: '音乐库', kind: 'options', columns, actionLabel: '管理音乐库', actionIcon: 'settings', onAction: () => { setSourcesOpen(true) }, items: [
      { key: 'local', title: '本地音乐', detail: '设备与 USB', icon: 'folder-open', onPress: () => { setNavActiveId('nav_local') } },
      { key: 'oem', title: '原车媒体', detail: '本地 / USB 与原车播放', icon: 'radio', onPress: () => { setNavActiveId('nav_oem_media') } },
      { key: 'source', title: '导入音源', detail: '洛雪 JS 或青听配置', icon: 'add', onPress: () => { setSourcesOpen(true) } },
    ] },
    { key: 'ambient', kind: 'options', columns: 1, items: [{ key: 'light', title: '氛围灯', detail: '原车主题 · 渐变 · 音乐律动', image: c.isDark ? require('@/resources/auralis/ambience/cabin-dark.webp') : require('@/resources/auralis/ambience/cabin-light.webp'), onPress: () => { setAmbientOpen(true) } }] },
    { key: 'created', kind: 'options', columns: 1, title: '我创建的', actionLabel: '新建歌单', actionIcon: 'add', onAction: () => { create.current?.showCreate(0) },
      items: created.length ? created.map(item => ({ key: item.id, title: item.name, icon: 'queue-music', onPress: () => { openList(item.id) } }))
        : [{ key: 'empty', title: '新建歌单，把不同来源的好歌放在一起', icon: 'add', onPress: () => { create.current?.showCreate(0) } }] },
    { key: 'collected', kind: 'options', columns: 1, title: '我收藏 / 导入的', actionLabel: '导入歌单', actionIcon: 'download', onAction: () => { setImportOpen(true) }, items: [
      ...(playlistShareEnabled ? [{ key: 'share', title: '歌单分享码', detail: '生成分享码或提取好友的歌单', icon: 'share', onPress: () => { setShareOpen(true) } }] : []),
      ...collected.map(item => ({ key: item.id, title: item.name, icon: 'queue-music', onPress: () => { openList(item.id) } })),
      ...(!collected.length ? [{ key: 'empty', title: '收藏发现里的歌单，或导入已有歌单', icon: 'download', onPress: () => { setImportOpen(true) } }] : []),
    ] },
    { key: 'accounts', kind: 'options', columns: 1, title: '平台账号', items: [
      { key: 'account', title: '账号中心', detail: '连接音乐平台和浏览账号歌单', icon: 'person-outline', onPress: () => { global.app_event.showAccountLogin() } },
      { key: 'wy', title: '网易云音乐', detail: '账号歌单、每日推荐、关注歌手与收藏专辑', icon: 'library-music', onPress: () => { setNavActiveId('nav_my_playlist') } },
      { key: 'download', title: '下载管理', detail: '查看进度和已下载的歌曲', icon: 'download', onPress: () => { void navigations.pushDownloadManagerScreen(componentId) } },
      { key: 'daily', title: '每日推荐', icon: 'album', onPress: () => { setNavActiveId('nav_daily_rec') } },
      { key: 'artists', title: '关注的歌手', icon: 'person-outline', onPress: () => { setNavActiveId('nav_followed_artists') } },
      { key: 'albums', title: '收藏的专辑', icon: 'album', onPress: () => { setNavActiveId('nav_subscribed_albums') } },
    ] },
  ]
  return <>
    {Platform.OS === 'android' ? <NativeBrowse scene="mine" gutter={gutter} bottom={c.miniClearance} sections={sections} />
      : <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: c.miniClearance }}>
      {sections.map(section => <View key={section.key}>
        {!!section.title && <Section title={section.title} action={section.actionLabel} onPress={section.onAction}
          style={shortWide ? { marginTop: 0, marginBottom: 2 } : undefined} />}
        <View style={s.options}>
          {section.items?.map(item => item.onPress && <OptionRow key={item.key} label={item.title} detail={item.detail}
            icon={item.icon} onPress={item.onPress}
            leading={typeof item.image === 'number' ? <Image source={item.image} style={s.thumbnail} /> : undefined}
            style={{ flexBasis: (gridWidth - ((section.columns ?? 1) - 1) * 8) / (section.columns ?? 1) }} />)}
        </View>
      </View>)}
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
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  thumbnail: { width: 32, height: 32, borderRadius: 8 },
  sourceRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth },
})
