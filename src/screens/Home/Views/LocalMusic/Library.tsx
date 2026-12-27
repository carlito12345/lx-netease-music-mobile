import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FlatList, PermissionsAndroid, Platform, ScrollView, View, Pressable, Text as NativeText, TextInput } from 'react-native'
import { AURALIS, useAuralis } from '@/theme/auralis'
import { Action, Choice, Sheet } from '../../Auralis/Primitives'
import MusicAddModal, { type MusicAddModalType } from '@/components/MusicAddModal'
import MetadataEditModal, { type MetadataEditType } from '@/components/MetadataEditModal'
import { addTempPlayList } from '@/core/player/tempPlayList'
import settingState from '@/store/setting/state'
import Image from '@/components/common/Image'
import RNFetchBlob from 'rn-fetch-blob'
import Text from '@/components/common/Text'
import FileSelect, { type FileSelectType } from '@/components/common/FileSelect'
import Button from '../Setting/components/Button'
import { useSettingValue } from '@/store/setting/hook'
import { useTheme } from '@/store/theme/hook'
import commonState from '@/store/common/state'
import { updateSetting } from '@/core/common'
import { localMusicCache, normalizeLocalPath, parseLocalPaths, type LocalMusicEntry } from '@/core/localMusic'
import { addListMusics, getListMusics, removeListMusics, overwriteListMusics, setActiveList } from '@/core/list'
import listAction from '@/store/list/action'
import { playList } from '@/core/player/player'
import { clearPlayedList } from '@/core/player/playedList'
import { LIST_IDS } from '@/config/constant'
import { createStyle, toast } from '@/utils/tools'
import { usePlayMusicInfo } from '@/store/player/hook'
import { type BadgeType } from '@/components/common/Badge'
import { useI18n } from '@/lang'
import SubsonicLibrary from './SubsonicLibrary'
import { discoverUsbMusic, ensureLocalLibrary, getLocalLibraryPaths, loadLocalLibrary, refreshLocalLibrary, subscribeLocalLibrary } from '@/plugins/localMusicLibrary'
import NativeSongList from '@/components/common/NativeSongList'

// 复用其他歌单的行布局，音质仅根据本地格式和实际码率展示。
const getQualityTag = (entry: LocalMusicEntry, t: ReturnType<typeof useI18n>): { type: BadgeType, text: string } | undefined => {
  const ext = entry.musicInfo.meta.ext.toLowerCase()
  // 与原歌单共用 SQ/HQ 文案和 Badge 类型，普通音质不额外显示码率标签。
  if (['flac', 'alac', 'ape', 'wav', 'aiff', 'aif'].includes(ext)) return { type: 'sq', text: t('quality_lossless') }
  if (entry.bitrate >= 320) return { type: 'hq', text: t('quality_high_quality') }
}

let requestedWritePermission = false

export default memo(({ active: embeddedActive }: { active?: boolean }) => {
  const theme = useTheme()
  const c = useAuralis()
  const t = useI18n()
  // 跟随播放歌曲与歌单显示设置，切歌时更新当前行高亮。
  const playMusicInfo = usePlayMusicInfo()
  const isShowAlbumName = useSettingValue('list.isShowAlbumName')
  const isShowInterval = useSettingValue('list.isShowInterval')
  const downloadPath = useSettingValue('download.path')
  const savedPaths = useSettingValue('localMusic.paths')
  const extraPaths = useMemo(() => parseLocalPaths(savedPaths), [savedPaths])
  const defaultPath = normalizeLocalPath(downloadPath || `${RNFetchBlob.fs.dirs.MusicDir}/LX-N Music`)
  const paths = useMemo(() => {
    return getLocalLibraryPaths()
  }, [defaultPath, extraPaths])
  const fileSelect = useRef<FileSelectType>(null)
  const [navActive, setNavActive] = useState(commonState.navActiveId === 'nav_local')
  const active = embeddedActive ?? navActive
  const [entries, setEntries] = useState<LocalMusicEntry[]>(localMusicCache.entries)
  const [loading, setLoading] = useState(localMusicCache.loading)
  const [findingUsb, setFindingUsb] = useState(false)
  const usbRevision = useRef(0)
  const [errors, setErrors] = useState<string[]>(localMusicCache.errors)
  const [managePaths, setManagePaths] = useState(false)
  const [nasOpen, setNasOpen] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [query, setQuery] = useState('')
  const [groupBy, setGroupBy] = useState<'songs' | 'folders' | 'albums' | 'artists'>('songs')
  const [group, setGroup] = useState<string | null>(null)
  const [sort, setSort] = useState<'name' | 'artist' | 'recent'>('name')
  const [descending, setDescending] = useState(false)
  const [selected, setSelected] = useState<LocalMusicEntry | null>(null)
  const [liked, setLiked] = useState(false)
  const addMusic = useRef<MusicAddModalType>(null)
  const metadata = useRef<MetadataEditType>(null)
  useEffect(() => {
    let active = true
    setLiked(false)
    if (selected) void getListMusics(LIST_IDS.LOVE).then(list => { if (active) setLiked(list.some(song => song.id === selected.musicInfo.id)) })
    return () => { active = false }
  }, [selected])
  const favorite = async () => {
    if (!selected) return
    const info = selected.musicInfo
    setSelected(null)
    try {
      if (liked) await removeListMusics(LIST_IDS.LOVE, [info.id])
      else await addListMusics(LIST_IDS.LOVE, [info], settingState.setting['list.addMusicLocationType'])
      toast(liked ? '已从我喜欢移除' : '已加入我喜欢')
    } catch { toast('收藏失败，请重试') }
  }
  const groupKey = useCallback((entry: LocalMusicEntry) => groupBy === 'folders'
    ? entry.musicInfo.meta.filePath.replace(/[/\\][^/\\]+$/, '')
    : groupBy === 'albums' ? entry.musicInfo.meta.albumName || '未知专辑' : entry.musicInfo.singer || '未知歌手', [groupBy])
  const filtered = useMemo(() => {
    const word = query.trim().toLocaleLowerCase()
    return entries.filter(({ musicInfo: info }) => !word || `${info.name} ${info.singer} ${info.meta.albumName}`.toLocaleLowerCase().includes(word))
      .sort((a, b) => (descending ? -1 : 1) * (sort === 'recent' ? b.modifiedAt - a.modifiedAt
        : (sort === 'artist' ? a.musicInfo.singer : a.musicInfo.name).localeCompare(sort === 'artist' ? b.musicInfo.singer : b.musicInfo.name, 'zh')))
  }, [entries, query, sort, descending])
  const groups = useMemo(() => {
    const counts = new Map<string, number>()
    for (const entry of filtered) { const key = groupKey(entry); counts.set(key, (counts.get(key) ?? 0) + 1) }
    return [...counts].map(([name, count]) => ({ name, count }))
  }, [filtered, groupKey])
  const visibleEntries = useMemo(() => groupBy === 'songs' || !group ? filtered : filtered.filter(entry => groupKey(entry) === group), [filtered, groupBy, group, groupKey])

  const requestPermission = useCallback(async () => {
      // 系统授权目录由文件选择器负责；普通路径按 Android 版本申请读取权限。
      if (Platform.OS === 'android' && paths.some(path => !path.startsWith('content://'))) {
        const legacyPermission = PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE
        // 当前应用目标版本仍使用旧存储权限，升级目标版本后回退到媒体权限。
        if (!await PermissionsAndroid.check(legacyPermission)) {
          const result = await PermissionsAndroid.request(legacyPermission)
          if (result !== PermissionsAndroid.RESULTS.GRANTED && Number(Platform.Version) >= 33) {
            await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.READ_MEDIA_AUDIO)
          }
        }
      }
      if (Platform.OS === 'android' && Number(Platform.Version) <= 29 && !requestedWritePermission) {
        requestedWritePermission = true
        const permission = PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE
        if (!await PermissionsAndroid.check(permission)) await PermissionsAndroid.request(permission)
      }
  }, [paths])

  const scan = useCallback(async () => {
    try { await requestPermission(); await refreshLocalLibrary(true) }
    catch (error) { toast(error instanceof Error ? error.message : '本地音乐扫描失败') }
  }, [requestPermission])

  useEffect(() => {
    if (embeddedActive != null) return
    const onNav = (id: typeof commonState.navActiveId) => setNavActive(id === 'nav_local')
    onNav(commonState.navActiveId)
    global.state_event.on('navActiveIdUpdated', onNav)
    return () => { global.state_event.off('navActiveIdUpdated', onNav) }
  }, [embeddedActive])

  useEffect(() => {
    if (!active) return
    let current = true
    const update = () => {
      setEntries(localMusicCache.entries)
      setErrors(localMusicCache.errors)
      setLoading(localMusicCache.loading)
    }
    const unsubscribe = subscribeLocalLibrary(update)
    update()
    void (async () => {
      await loadLocalLibrary()
      if (!current) return
      await requestPermission()
      if (current) await ensureLocalLibrary()
    })().catch(error => { if (current) toast(error instanceof Error ? error.message : '本地音乐读取失败') })
    return () => { current = false; unsubscribe() }
  }, [active, paths, requestPermission])

  const addPath = useCallback(() => fileSelect.current?.show({ title: '添加本地音乐扫描目录', dirOnly: true }, path => {
    if (!path) return
    const normalized = normalizeLocalPath(path)
    if (paths.includes(normalized)) { toast('此目录已在扫描列表中'); return }
    updateSetting({ 'localMusic.paths': JSON.stringify([...extraPaths, normalized]) })
  }), [paths, extraPaths])

  const refreshUsb = useCallback(async () => {
    const revision = ++usbRevision.current
    setFindingUsb(true)
    try {
      await requestPermission()
      const directories = await discoverUsbMusic(true)
      if (revision !== usbRevision.current) return
      if (!directories.length) {
        toast('未识别到 U 盘，请选择 U 盘目录'); addPath()
        return
      }
    } catch {
      if (revision === usbRevision.current) { toast('请手动选择 U 盘目录'); addPath() }
    } finally {
      if (revision === usbRevision.current) setFindingUsb(false)
    }
  }, [requestPermission, addPath])

  useEffect(() => {
    return () => { ++usbRevision.current }
  }, [])

  // 使用临时播放列表保留本地音源类型，支持按扫描顺序连续播放。
  const play = async (index: number) => {
    if (playing || !visibleEntries.length) return
    setPlaying(true)
    try {
      await overwriteListMusics(LIST_IDS.TEMP, visibleEntries.map(entry => entry.musicInfo))
      listAction.setTempListMeta({ id: 'local_music' })
      clearPlayedList()
      setActiveList(LIST_IDS.TEMP)
      await playList(LIST_IDS.TEMP, index)
    } catch (error) {
      toast(error instanceof Error ? error.message : '本地音乐播放失败')
    } finally {
      setPlaying(false)
    }
  }

  const nativeSongs = useMemo(() => visibleEntries.map(entry => entry.musicInfo), [visibleEntries])
  const nativeQuality = useMemo(() => Object.fromEntries(visibleEntries.map(entry => [entry.musicInfo.id, getQualityTag(entry, t)?.text ?? ''])), [visibleEntries, t])
  return <View style={styles.container}>
    <View style={styles.toolbar}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <NativeText style={{ color: c.muted, fontSize: 15 }}>本地 · {entries.length} 首</NativeText>
        <Action label="播放全部本地音乐" icon="play-arrow" disabled={!visibleEntries.length || playing} onPress={() => { void play(0) }} />
      </View>
      <Button disabled={loading} onPress={() => { void scan() }}>{loading ? '扫描中…' : '重新扫描'}</Button>
      <Button disabled={loading || findingUsb} onPress={() => { void refreshUsb() }}>{findingUsb ? '正在查找 USB…' : '快速扫描 USB'}</Button>
      <Button onPress={() => setManagePaths(!managePaths)}>{managePaths ? '收起目录' : `管理目录 (${paths.length})`}</Button>
      <Button onPress={() => { setNasOpen(true) }}>NAS 曲库</Button>
    </View>
    {managePaths && <ScrollView style={styles.paths}>
      {paths.map(path => <View key={path} style={styles.pathRow}>
        <Text selectable size={12} style={styles.pathText}>{path === defaultPath ? '下载目录：' : ''}{path}</Text>
        {extraPaths.includes(path) && <Button onPress={() => updateSetting({ 'localMusic.paths': JSON.stringify(extraPaths.filter(item => item !== path)) })}>移出扫描</Button>}
      </View>)}
      <Button onPress={addPath}>添加目录</Button>
      <Text size={12} style={styles.hint}>包含子目录；移出扫描仅修改列表，不会删除文件。</Text>
    </ScrollView>}
    {!!errors.length && <Text size={12} style={styles.hint} color={theme['c-600']} numberOfLines={3}>
      {errors.length} 个目录无法读取，请检查路径或存储权限：{errors.join('；')}
    </Text>}
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: AURALIS.gutter, paddingBottom: 12 }}>
      {(['songs', 'folders', 'albums', 'artists'] as const).map((id, index) => <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: groupBy === id }} onPress={() => { setGroupBy(id); setGroup(null) }} style={{ minHeight: 48, paddingHorizontal: 18, justifyContent: 'center', borderRadius: 24, backgroundColor: groupBy === id ? c.gold : c.surface }}><NativeText style={{ fontSize: 16, color: groupBy === id ? c.onGold : c.text }}>{['歌曲', '文件夹', '专辑', '歌手'][index]}</NativeText></Pressable>)}
    </View>
    <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: AURALIS.gutter, paddingBottom: 14 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="切换排序字段" onPress={() => { setSort(sort === 'name' ? 'artist' : sort === 'artist' ? 'recent' : 'name') }} style={{ minHeight: 48, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 14, backgroundColor: c.surface }}><NativeText style={{ color: c.text, fontSize: 15 }}>{sort === 'name' ? '名称' : sort === 'artist' ? '歌手' : '最近添加'}</NativeText></Pressable>
      <Action label={descending ? '改为升序' : '改为降序'} icon={descending ? 'south' : 'north'} onPress={() => { setDescending(!descending) }} style={{ width: 48, minHeight: 48 }} />
      {(Platform.OS !== 'android' || groupBy !== 'songs' && !group) && <TextInput accessibilityLabel="搜索本地歌曲" value={query} onChangeText={setQuery} placeholder="搜索歌曲、专辑、歌手" placeholderTextColor={c.muted} style={{ flex: 1, minWidth: 0, minHeight: 48, paddingHorizontal: 14, color: c.text, backgroundColor: c.surface, fontSize: 16, borderRadius: 14 }} />}
    </View>
    {group && <View style={{ paddingHorizontal: AURALIS.gutter }}><Choice label={group.split('/').pop() || group} detail="返回全部分组" onPress={() => { setGroup(null) }} /></View>}
    {groupBy !== 'songs' && !group ? <FlatList data={groups} keyExtractor={item => item.name} contentContainerStyle={{ paddingHorizontal: AURALIS.gutter }} ListEmptyComponent={<Text style={styles.empty}>{loading ? '正在扫描…' : '没有找到音乐，试试其他关键词或添加文件夹。'}</Text>} renderItem={({ item }) => <Choice label={groupBy === 'folders' ? item.name.split('/').pop() || item.name : item.name} detail={`${item.count} 首${groupBy === 'folders' ? ` · ${item.name}` : ''}`} onPress={() => { setGroup(item.name) }} />} /> : Platform.OS === 'android' ? <NativeSongList items={nativeSongs} listId={`local:${groupBy}:${group ?? ''}`} playingId={playMusicInfo.musicInfo?.id}
      status={loading ? 'loading' : 'end'} query={query} searchLabel="搜索本地歌曲、专辑、歌手" onQuery={setQuery} qualityLabels={nativeQuality}
      showAlbum={isShowAlbumName} showDuration={isShowInterval} onRefresh={() => { void scan() }}
      emptyText={query ? '没有找到匹配的本地歌曲' : '暂无本地音乐，可在管理目录中添加音乐文件夹'}
      onPress={(_, index) => { void play(index) }} onLongPress={(_, index) => { setSelected(visibleEntries[index]) }} onMenu={(_, index) => { setSelected(visibleEntries[index]) }} /> : <FlatList data={visibleEntries} keyExtractor={entry => entry.musicInfo.id}
      refreshing={loading} onRefresh={() => { void scan() }}
      ListEmptyComponent={<Text style={styles.empty}>{loading ? '正在扫描本地音乐…' : '暂无本地音乐，可在管理目录中添加音乐文件夹'}</Text>}
      renderItem={({ item, index }) => <Pressable accessibilityRole="button" accessibilityLabel={`播放 ${item.musicInfo.name}`} accessibilityHint="长按打开歌曲操作" onPress={() => { void play(index) }} onLongPress={() => { setSelected(item) }} style={{ minHeight: 81, paddingHorizontal: AURALIS.gutter, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <Image url={item.musicInfo.meta.picUrl} style={{ width: 54, height: 54, borderRadius: 10 }} />
        <View style={{ flex: 1 }}><NativeText numberOfLines={1} style={{ color: playMusicInfo.musicInfo?.id === item.musicInfo.id ? c.gold : c.text, fontSize: 19, fontWeight: '600' }}>{item.musicInfo.name}</NativeText><NativeText numberOfLines={1} style={{ color: c.muted, fontSize: 14, marginTop: 5 }}>{item.musicInfo.singer || '未知歌手'}{isShowAlbumName ? ` · ${item.musicInfo.meta.albumName || '未知专辑'}` : ''}</NativeText></View>
        <NativeText style={{ color: c.muted, fontSize: 13 }}>{getQualityTag(item, t)?.text ?? ''}{isShowInterval ? `  ${item.musicInfo.interval ?? ''}` : ''}</NativeText><Action label={`${item.musicInfo.name}的更多操作`} icon="more-vert" onPress={() => { setSelected(item) }} />
      </Pressable>} />}
    <Sheet visible={selected != null} title={selected?.musicInfo.name ?? '歌曲'} onClose={() => { setSelected(null) }}>
      <Choice label={liked ? '从我喜欢移除' : '加入我喜欢'} onPress={() => { void favorite() }} />
      <Choice label="收藏到歌单" onPress={() => { if (selected) addMusic.current?.show({ musicInfo: selected.musicInfo, listId: '', isMove: false }); setSelected(null) }} />
      <Choice label="下一首播放" onPress={() => { if (selected) addTempPlayList([{ musicInfo: selected.musicInfo, listId: null }]); setSelected(null); toast('已加入下一首播放') }} />
      <Choice label="编辑歌曲资料" detail="修改标签、封面和歌词，写入本地文件" onPress={() => { if (selected) metadata.current?.show(selected.musicInfo.meta.filePath); setSelected(null) }} />
    </Sheet>
    <MusicAddModal ref={addMusic} /><MetadataEditModal ref={metadata} onUpdate={() => { void scan() }} />
    <FileSelect ref={fileSelect} />
    <SubsonicLibrary visible={nasOpen} onClose={() => { setNasOpen(false) }} />
  </View>
})

const styles = createStyle({
  container: { flex: 1 },
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, padding: 10 },
  hint: { paddingHorizontal: 12, paddingVertical: 6 },
  paths: { maxHeight: 220, paddingHorizontal: 12 },
  pathRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  pathText: { flex: 1, marginRight: 8 },
  empty: { padding: 24, textAlign: 'center' },
})
