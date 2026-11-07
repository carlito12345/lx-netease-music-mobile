import { useEffect, useRef, useState } from 'react'
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import { AURALIS, useAuralis } from '@/theme/auralis'
import { useWindowSize } from '@/utils/hooks'
import { useMyList } from '@/store/list/hook'
import { getListMusics, setActiveList } from '@/core/list'
import { setNavActiveId } from '@/core/common'
import { LIST_IDS } from '@/config/constant'
import ListNameEdit, { type ListNameEditType } from '../Views/Mylist/MyList/ListNameEdit'
import ListImportExport, { type ListImportExportType } from '../Views/Setting/settings/Backup/ListImportExport'
import SourceImport from './SourceImport'
import { navigations } from '@/navigation'
import { Choice, Glyph, Section, Sheet } from './Primitives'
import { browseIntent } from './intents'
import PlaylistShare from './PlaylistShare'
import { playlistShareEnabled } from '@/core/playlistShare'

export default function Mine({ componentId }: { componentId: string }) {
  const c = useAuralis()
  const { width } = useWindowSize()
  const lists = useMyList()
  const [loveCount, setLoveCount] = useState(0)
  const [sourcesOpen, setSourcesOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)
  const create = useRef<ListNameEditType>(null)
  const importer = useRef<ListImportExportType>(null)
  const [sourceImport, setSourceImport] = useState(false)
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
  const tile = (title: string, subtitle: string, icon: string, onPress: () => void, wide = false, artwork?: number) => <Pressable key={title} accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.tile, wide && s.wide, { backgroundColor: c.surface, borderColor: c.border, opacity: pressed ? 0.7 : 1 }]}>
    {!!artwork && <View pointerEvents="none" style={StyleSheet.absoluteFill}><Image source={artwork} resizeMode="cover" style={{ position: 'absolute', width: '100%', height: '100%', opacity: 0.85 }} /><Svg width="100%" height="100%"><Defs><LinearGradient id="shade" x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor={c.surface} stopOpacity="0.88" /><Stop offset="1" stopColor={c.surface} stopOpacity="0.12" /></LinearGradient></Defs><Rect width="100%" height="100%" fill="url(#shade)" /></Svg></View>}
    <Glyph name={icon} color={c.gold} size={28} />
    <View style={{ flexShrink: 1 }}><Text style={{ color: c.text, fontSize: width < 560 ? 17 : 21, fontWeight: '700', lineHeight: 28 }}>{title}</Text><Text style={{ color: c.muted, fontSize: 14, lineHeight: 20, marginTop: 4 }}>{subtitle}</Text></View>
  </Pressable>
  return <>
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: width < 560 ? 16 : AURALIS.gutter, paddingBottom: c.miniClearance }}>
      <Section title="我的音乐" style={{ minHeight: 32, marginTop: 18 }} />
      <View style={s.row}>
        {tile('我喜欢', `${loveCount} 首歌曲`, 'favorite-border', () => { openList(LIST_IDS.LOVE) }, false, require('@/resources/auralis/freestyle.png'))}
        {tile('最近播放', '收听记录', 'history', () => { setNavActiveId('nav_play_history') }, false, require('@/resources/auralis/newest.png'))}
        {tile('全部歌曲', '收藏与本地音乐', 'library-music', () => { setNavActiveId('nav_all_music') }, false, require('@/resources/auralis/playlists.png'))}
      </View>
      <Section title="音乐库" action="管理" onPress={() => { setSourcesOpen(true) }} />
      <View style={s.row}>
        {tile('本地音乐', '设备与 USB', 'folder-open', () => { setNavActiveId('nav_local') }, width >= 560)}
        {tile('添加音源', '连接更多音乐来源', 'add', () => { setSourcesOpen(true) }, width >= 560)}
      </View>
      <Section title="我创建的" action="新建歌单" onPress={() => { create.current?.showCreate(0) }} />
      {created.length ? created.map(item => <Choice key={item.id} label={item.name} onPress={() => { openList(item.id) }} />) : <Text style={[s.empty, { color: c.muted }]}>新建歌单，把不同来源的好歌放在一起</Text>}
      <Section title="我收藏 / 导入的" action="导入歌单" onPress={() => { setImportOpen(true) }} />
      {playlistShareEnabled && <Choice label="歌单分享码" detail="生成分享码或提取好友的歌单" onPress={() => { setShareOpen(true) }} />}
      {collected.length ? collected.map(item => <Choice key={item.id} label={item.name} onPress={() => { openList(item.id) }} />) : <Text style={[s.empty, { color: c.muted }]}>收藏发现里的歌单，或导入已有歌单</Text>}
      <Section title="平台账号" />
      <Choice label="账号登录" detail="网易云音乐、汽水音乐、QQ 音乐扫码登录" onPress={() => { global.app_event.showAccountLogin() }} />
      <Choice label="网易云音乐" detail="账号歌单、每日推荐、关注歌手与收藏专辑" onPress={() => { setNavActiveId('nav_my_playlist') }} />
      <Choice label="下载管理" detail="查看进度和已下载的歌曲" onPress={() => { void navigations.pushDownloadManagerScreen(componentId) }} />
      <Choice label="每日推荐" onPress={() => { setNavActiveId('nav_daily_rec') }} />
      <Choice label="关注的歌手" onPress={() => { setNavActiveId('nav_followed_artists') }} />
      <Choice label="收藏的专辑" onPress={() => { setNavActiveId('nav_subscribed_albums') }} />
    </ScrollView>
    <Sheet visible={sourcesOpen} title="添加我的音源" onClose={() => { setSourcesOpen(false) }}>
      <Choice label="导入洛雪音源" detail="手机扫码传送、链接或本地 JS 文件" onPress={() => { setSourcesOpen(false); setSourceImport(true) }} />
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
  </>
}
const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: 14 }, tile: { flex: 1, minHeight: 126, padding: 18, borderRadius: 17, borderWidth: 1, gap: 8, justifyContent: 'center', overflow: 'hidden' },
  wide: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', minHeight: 86, gap: 14 },
  empty: { fontSize: 16, paddingVertical: 18, lineHeight: 25 },
})
