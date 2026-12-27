import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FlatList, Platform, Pressable, Text, TextInput, View } from 'react-native'
import NativeSongList from '@/components/common/NativeSongList'
import { useMyList } from '@/store/list/hook'
import { usePlayMusicInfo } from '@/store/player/hook'
import { addListMusics, getListMusics, overwriteListMusics, removeListMusics, setActiveList } from '@/core/list'
import { localMusicCache } from '@/core/localMusic'
import { loadLocalLibrary, subscribeLocalLibrary } from '@/plugins/localMusicLibrary'
import { playList } from '@/core/player/player'
import { clearPlayedList } from '@/core/player/playedList'
import { addTempPlayList } from '@/core/player/tempPlayList'
import listAction from '@/store/list/action'
import settingState from '@/store/setting/state'
import { LIST_IDS } from '@/config/constant'
import { AURALIS, useAuralis } from '@/theme/auralis'
import { toast } from '@/utils/tools'
import Image from '@/components/common/Image'
import MusicAddModal, { type MusicAddModalType } from '@/components/MusicAddModal'
import { Action, Choice, Sheet } from './Primitives'
import { getQishuiSourceLabel, SOURCE_NAMES } from './sources'

export default function AllMusic() {
  const c = useAuralis()
  const lists = useMyList()
  const playInfo = usePlayMusicInfo()
  const [songs, setSongs] = useState<LX.Music.MusicInfo[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<LX.Music.MusicInfo | null>(null)
  const [favorites, setFavorites] = useState(new Set<string>())
  const request = useRef(0)
  const playing = useRef(false)
  const add = useRef<MusicAddModalType>(null)
  const load = useCallback(async () => {
    const token = ++request.current
    setLoading(true); setError(false)
    try {
      await loadLocalLibrary()
      const data = await Promise.all(lists.map(list => getListMusics(list.id)))
      if (token !== request.current) return
      const unique = new Map<string, LX.Music.MusicInfo>()
      for (const song of [...data.flat(), ...localMusicCache.entries.map(item => item.musicInfo)]) unique.set(song.id, song)
      setSongs([...unique.values()])
      setFavorites(new Set(data[lists.findIndex(list => list.id === LIST_IDS.LOVE)]?.map(song => song.id)))
    } catch { if (token === request.current) setError(true) }
    finally { if (token === request.current) setLoading(false) }
  }, [lists])
  useEffect(() => {
    void load()
    const update = () => { void load() }
    const unsubscribe = subscribeLocalLibrary(update)
    global.app_event.on('myListMusicUpdate', update)
    return () => { request.current++; unsubscribe(); global.app_event.off('myListMusicUpdate', update) }
  }, [load])
  const visible = useMemo(() => {
    const term = query.trim().toLocaleLowerCase()
    return songs.filter(song => !term || `${song.name} ${song.singer} ${song.meta.albumName}`.toLocaleLowerCase().includes(term))
  }, [songs, query])
  const play = async (index: number) => {
    if (playing.current || !visible.length) return
    playing.current = true
    try {
      await overwriteListMusics(LIST_IDS.TEMP, [...visible])
      listAction.setTempListMeta({ id: 'all_music' }); clearPlayedList(); setActiveList(LIST_IDS.TEMP)
      await playList(LIST_IDS.TEMP, index)
    } catch { toast('歌曲暂时无法播放，请重试') }
    finally { playing.current = false }
  }
  const favorite = async () => {
    if (!selected) return
    const song = selected
    setSelected(null)
    try {
      if (favorites.has(song.id)) await removeListMusics(LIST_IDS.LOVE, [song.id])
      else await addListMusics(LIST_IDS.LOVE, [song], settingState.setting['list.addMusicLocationType'])
    } catch { toast('收藏失败，请重试') }
  }
  const menus = <>
    <Sheet visible={selected != null} title={selected?.name ?? '歌曲'} onClose={() => { setSelected(null) }}>
      <Choice label={selected && favorites.has(selected.id) ? '从我喜欢移除' : '加入我喜欢'} onPress={() => { void favorite() }} />
      <Choice label="收藏到歌单" onPress={() => { if (selected) add.current?.show({ musicInfo: selected, listId: '', isMove: false }); setSelected(null) }} />
      <Choice label="下一首播放" onPress={() => { if (selected) addTempPlayList([{ musicInfo: selected, listId: null }]); setSelected(null); toast('已加入下一首播放') }} />
    </Sheet>
    <MusicAddModal ref={add} />
  </>
  if (Platform.OS === 'android') return <View style={{ flex: 1 }}>
    <NativeSongList items={visible} listId="all_music" playingId={playInfo.musicInfo?.id} favoriteMode="local"
      heading={`全部歌曲 · ${songs.length} 首`} onPlayAll={() => { void play(0) }} query={query} searchLabel="搜索全部歌曲、歌手、专辑" onQuery={setQuery}
      status={loading ? 'loading' : error ? 'error' : 'end'} onRefresh={() => { void load() }} bottom={c.miniClearance}
      emptyText={query ? '没有找到匹配的歌曲' : '收藏歌曲或扫描本地音乐后，会出现在这里'}
      onPress={(_, index) => { void play(index) }} onLongPress={item => { setSelected(item) }} onMenu={item => { setSelected(item) }} />
    {menus}
  </View>
  return <View style={{ flex: 1 }}>
    <View style={{ paddingHorizontal: AURALIS.gutter, paddingVertical: 18, gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Text numberOfLines={1} style={{ flexShrink: 1, color: c.muted, fontSize: 16 }}>全部歌曲 · {songs.length} 首</Text><Action label="播放全部歌曲" icon="play-arrow" disabled={!visible.length} onPress={() => { void play(0) }} /></View>
      <TextInput accessibilityLabel="搜索全部歌曲" value={query} onChangeText={setQuery} placeholder="搜索歌曲、歌手、专辑" placeholderTextColor={c.muted} style={{ minHeight: 52, borderRadius: 14, backgroundColor: c.surface, color: c.text, paddingHorizontal: 18, fontSize: 17 }} />
    </View>
    <FlatList data={visible} keyExtractor={item => item.id} refreshing={loading} onRefresh={() => { void load() }} contentContainerStyle={{ paddingBottom: c.miniClearance }}
      ListEmptyComponent={<View style={{ padding: AURALIS.gutter }}>{error ? <Choice label="音乐库读取失败" detail="点击重试" onPress={() => { void load() }} /> : <Text style={{ color: c.muted, fontSize: 17 }}>{loading ? '正在读取音乐库…' : query ? '没有找到匹配的歌曲' : '收藏歌曲或扫描本地音乐后，会出现在这里'}</Text>}</View>}
      renderItem={({ item, index }) => <View style={{ minHeight: 82, flexDirection: 'row', alignItems: 'center', paddingHorizontal: AURALIS.gutter, gap: 12 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`播放 ${item.name}`} onPress={() => { void play(index) }} onLongPress={() => { setSelected(item) }} style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 12 }}>
          <Image url={item.meta.picUrl} style={{ width: 54, height: 54, borderRadius: 10 }} />
          <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={{ color: playInfo.musicInfo?.id === item.id ? c.gold : c.text, fontSize: 17, fontWeight: '600' }}>{item.name}</Text><Text numberOfLines={1} style={{ color: c.muted, fontSize: 14, marginTop: 5 }}>{item.singer || '未知歌手'} · {getQishuiSourceLabel(item) ?? SOURCE_NAMES[item.source] ?? item.source}</Text></View>
        </Pressable>
        <Action label={`${item.name}的更多操作`} icon="more-vert" onPress={() => { setSelected(item) }} />
      </View>} />
    {menus}
  </View>
}
