import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, ImageBackground, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useWindowSize } from '@/utils/hooks'
import Image from '@/components/common/Image'
import { getList, getSortList, getTags } from '@/core/songlist'
import { handlePlay } from '@/screens/SonglistDetail/listAction'
import { type ListInfoItem, type TagInfo } from '@/store/songlist/state'
import { setNavActiveId } from '@/core/common'
import { navigations } from '@/navigation'
import { toast } from '@/utils/tools'
import { AURALIS, useAuralis } from '@/theme/auralis'
import { Action, Choice, Glyph, Section, Sheet } from './Primitives'
import { browseIntent } from './intents'
import QishuiRadioSheet from './QishuiRadioSheet'
import DiscoveryLead from './DiscoveryLead'

import { SOURCE_NAMES } from './sources'
const features = [
  { title: '随心听', icon: 'play-circle-outline', image: require('@/resources/auralis/freestyle.png') },
  { title: '歌单广场', icon: 'queue-music', image: require('@/resources/auralis/playlists.png') },
  { title: '排行榜', icon: 'explore', image: require('@/resources/auralis/rankings.png') },
  { title: '新歌速递', icon: 'music-note', image: require('@/resources/auralis/newest.png') },
]

export default function Discover({ source, componentId, playlists = false }: { source: LX.OnlineSource, componentId: string, playlists?: boolean }) {
  const c = useAuralis()
  const { width } = useWindowSize()
  const columns = width < 560 ? 2 : width >= 1080 ? 4 : 3
  const gutter = width < 560 ? 16 : AURALIS.gutter
  const gap = width < 560 ? 14 : AURALIS.gap
  const cardWidth = (width - gutter * 2 - gap * (columns - 1)) / columns
  const [list, setList] = useState<ListInfoItem[]>([])
  const [category, setCategory] = useState({ id: '', name: '全部分类' })
  const [tags, setTags] = useState<TagInfo>()
  const [tagsOpen, setTagsOpen] = useState(false)
  const [tagsError, setTagsError] = useState(false)
  const [sort, setSort] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [playing, setPlaying] = useState('')
  const [radioOpen, setRadioOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(browseIntent.importPlaylist)
  const [link, setLink] = useState('')
  const themedHome = !playlists && (c.material === 'ember' || c.material === 'nightwave')
  const featured = themedHome ? list.slice(0, c.material === 'ember' ? 5 : 1) : []
  useEffect(() => { browseIntent.importPlaylist = false }, [])
  const request = useRef(0)
  const tagRequest = useRef(0)
  const page = useRef(0)
  const maxPage = useRef(1)
  const fetching = useRef(false)
  const listRef = useRef<FlatList<ListInfoItem>>(null)
  const sorts = getSortList(source) ?? []
  const sortId = sorts.some(item => item.id === sort) ? sort : sorts[0]?.id ?? ''

  const load = useCallback(async (refresh = false) => {
    if (fetching.current && !refresh) return
    const nextPage = refresh ? 1 : page.current + 1
    if (!refresh && nextPage > maxPage.current) return
    const token = ++request.current
    fetching.current = true
    setLoading(true)
    setError('')
    try {
      const data = await getList(source, category.id, sortId, nextPage, refresh)
      if (token !== request.current) return
      page.current = nextPage
      maxPage.current = data.maxPage || 1
      setList(previous => {
        const seen = new Set<string>()
        return (refresh ? data.list : [...previous, ...data.list]).filter(item => {
          const key = `${item.source}:${item.id}`
          if (seen.has(key)) return false
          seen.add(key)
          return true
        })
      })
    } catch {
      if (token === request.current) setError('歌单加载失败，请检查网络或切换音乐平台。')
    } finally {
      if (token === request.current) { fetching.current = false; setLoading(false) }
    }
  }, [source, category.id, sortId])

  useEffect(() => {
    setList([])
    listRef.current?.scrollToOffset({ offset: 0, animated: false })
    void load(true)
    return () => { request.current++; fetching.current = false }
  }, [load])

  const loadTags = useCallback(() => {
    const token = ++tagRequest.current
    setTagsError(false)
    return getTags(source).then(value => { if (token === tagRequest.current) setTags(value) }).catch(() => { if (token === tagRequest.current) setTagsError(true) })
  }, [source])
  useEffect(() => { tagRequest.current++; setTags(undefined); setCategory({ id: '', name: '全部分类' }); return () => { tagRequest.current++ } }, [source])
  useEffect(() => { if (tagsOpen) void loadTags() }, [tagsOpen, loadTags])

  const play = async (item: ListInfoItem) => {
    if (playing) return
    setPlaying(item.id)
    try { await handlePlay(item.id, item.source) }
    catch { toast('播放失败，请检查音源设置或稍后重试') }
    finally { setPlaying('') }
  }
  const shortcut = (index: number) => {
    if (index === 0) {
      setRadioOpen(true)
    } else if (index === 1) setNavActiveId('nav_songlist')
    else if (index === 2) setNavActiveId('nav_top')
    else {
      // Each source's new-song chart lives in the real leaderboard provider.
      browseIntent.newest = true
      setNavActiveId('nav_top')
    }
  }
  return <>
    <FlatList ref={listRef} key={columns} data={themedHome ? list.slice(featured.length) : list} numColumns={columns} keyExtractor={item => `${item.source}:${item.id}`}
      style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: c.miniClearance }}
      columnWrapperStyle={{ gap }} showsVerticalScrollIndicator={false}
      refreshing={loading && page.current === 0} onRefresh={() => { void load(true) }}
      onEndReached={() => { if (!error) void load() }} onEndReachedThreshold={0.6}
      ListHeaderComponent={<>
        {themedHome ? <DiscoveryLead cards={featured.map(item => ({ id: item.id, name: item.name, cover: item.img }))}
          shortcuts={[{ label: category.name, onPress: () => { setTagsOpen(true) } }, ...features.map((item, index) => ({ label: item.title, onPress: () => { shortcut(index) } }))]}
          onOpen={id => { const item = featured.find(item => item.id === id); if (item) navigations.pushSonglistDetailScreen(componentId, item) }}
          onPlay={id => { const item = featured.find(item => item.id === id); if (item) void play(item) }} />
          : !playlists && <View style={[s.features, { gap: width < 560 ? 10 : 11.5 }]}>
          {features.map((item, index) => <Pressable key={item.title} accessibilityRole="button" accessibilityLabel={item.title} onPress={() => { shortcut(index) }} style={({ pressed }) => [s.feature, { opacity: pressed ? 0.7 : 1 }]}>
            <ImageBackground source={item.image} style={[s.featureImage, { height: width < 560 ? 80 : (width - gutter * 2 - 34.5) / 4 * 0.535 }]} imageStyle={{ borderRadius: 14 }}>
              <View style={[s.featureShade, width < 560 && { paddingHorizontal: 6 }]}><Glyph name={item.icon} size={width < 560 ? 23 : 28} color="#ffffff" /><Text numberOfLines={width < 560 ? 2 : 1} style={[s.featureTitle, { fontSize: width < 560 ? 13 : 18 }]}>{item.title}</Text></View>
            </ImageBackground>
          </Pressable>)}
        </View>}
        {playlists ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 26, marginBottom: 7, flexWrap: width < 560 ? 'wrap' : 'nowrap' }}>
          <Text accessibilityRole="header" style={{ color: c.text, fontSize: 24, fontWeight: '700' }}>歌单</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="选择歌单分类" onPress={() => { setTagsOpen(true) }} style={{ minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 8 }}><Text numberOfLines={1} style={{ color: c.muted, fontSize: 17, maxWidth: 130 }}>{category.name}</Text><Glyph name="expand-more" color={c.muted} /></Pressable>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1, minWidth: width < 560 ? 200 : 80 }} contentContainerStyle={{ gap: 5 }}>{sorts.map(item => <Pressable key={item.id} accessibilityRole="tab" accessibilityState={{ selected: item.id === sortId }} onPress={() => { setSort(item.id) }} style={{ paddingHorizontal: 14, minHeight: 54, justifyContent: 'center', borderRadius: 8, backgroundColor: item.id === sortId ? c.raised : 'transparent' }}><Text style={{ color: item.id === sortId ? c.gold : c.muted, fontSize: 17 }}>{item.name}</Text>{item.id === sortId && <View style={{ position: 'absolute', bottom: 0, left: 13, right: 13, height: 3, borderRadius: 2, backgroundColor: c.gold }} />}</Pressable>)}</ScrollView>
        </View> : <Section title={themedHome ? '更多歌单' : '为你精选'} action={themedHome ? undefined : category.name} onPress={() => { setTagsOpen(true) }} />}
      </>}
      ListEmptyComponent={!list.length && !loading && !error ? <Text style={[s.message, { color: c.muted }]}>这个分类暂时没有歌单，试试其他分类。</Text> : null}
      ListFooterComponent={<View style={{ paddingVertical: 24, alignItems: 'center', gap: 12 }}>{loading && <ActivityIndicator color={c.gold} />}{!!error && <><Text accessibilityRole="alert" style={{ color: c.muted, textAlign: 'center' }}>{error}</Text><Action label="重新加载歌单" icon="refresh" onPress={() => { void load(page.current === 0) }} /></>}</View>}
      renderItem={({ item }) => <View style={{ width: cardWidth, marginBottom: 22 }}>
        <View style={{ width: cardWidth, height: cardWidth }}>
          <Pressable accessibilityRole="button" accessibilityLabel={`打开歌单：${item.name}`} onPress={() => navigations.pushSonglistDetailScreen(componentId, item)}>
            <Image url={item.img} style={{ width: cardWidth, height: cardWidth, borderRadius: 12, backgroundColor: c.surface }} />
            {!!item.play_count && <View style={s.playCount}><Glyph name="headset" size={12} color="#fff" /><Text style={{ color: '#fff', fontSize: 12 }}>{item.play_count}</Text></View>}
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`播放歌单：${item.name}`} disabled={!!playing} accessibilityState={{ disabled: !!playing, busy: playing === item.id }} onPress={() => { void play(item) }} style={s.cardPlay}>
            {playing === item.id ? <ActivityIndicator color="#fff" /> : <Glyph name="play-arrow" size={28} color="#fff" />}
          </Pressable>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={`查看${item.name}`} onPress={() => navigations.pushSonglistDetailScreen(componentId, item)} style={{ paddingTop: 10, minHeight: 56 }}>
          <Text numberOfLines={1} style={{ color: c.text, fontSize: 18, fontWeight: '600' }}>{item.name}</Text>
          <Text numberOfLines={1} style={{ color: c.muted, fontSize: 14, marginTop: 5 }}>{SOURCE_NAMES[item.source] ?? item.author}</Text>
        </Pressable>
      </View>} />
    {radioOpen && <QishuiRadioSheet onClose={() => { setRadioOpen(false) }} onRandomPlaylist={() => {
      setRadioOpen(false)
      if (list.length) void play(list[Math.floor(Math.random() * list.length)])
      else toast('歌单还未加载完成，请稍后重试')
    }} />}
    <Sheet visible={tagsOpen} title="歌单分类" onClose={() => { setTagsOpen(false) }}>
      <Choice label="全部分类" selected={!category.id} onPress={() => { setCategory({ id: '', name: '全部分类' }); setTagsOpen(false) }} />
      {!tags && !tagsError && <ActivityIndicator color={c.gold} style={{ padding: 24 }} />}
      {tagsError && <Choice label="分类加载失败，点此重试" onPress={() => { void loadTags() }} />}
      {tags?.tags.map(group => <View key={group.name}><Section title={group.name} /><View style={s.tagList}>{group.list.map(tag => <Pressable key={tag.id} accessibilityRole="button" accessibilityState={{ selected: category.id === tag.id }} onPress={() => { setCategory(tag); setTagsOpen(false) }} style={[s.tag, { borderColor: c.border, backgroundColor: category.id === tag.id ? c.gold : c.raised }]}><Text style={{ color: category.id === tag.id ? c.onGold : c.text, fontSize: 16 }}>{tag.name}</Text></Pressable>)}</View></View>)}
    </Sheet>
    <Sheet visible={importOpen} title={`打开${SOURCE_NAMES[source] ?? ''}歌单`} onClose={() => { setImportOpen(false) }}>
      <TextInput accessibilityLabel="歌单链接或 ID" placeholder="粘贴歌单链接或 ID" placeholderTextColor={c.muted} value={link} onChangeText={setLink} autoCapitalize="none" multiline style={{ minHeight: 100, color: c.text, backgroundColor: c.raised, borderRadius: 12, padding: 16, fontSize: 16 }} />
      <Choice label="打开歌单" onPress={() => {
        if (!link.trim()) { toast('请先输入歌单链接或 ID'); return }
        setImportOpen(false)
        navigations.pushSonglistDetailScreen(componentId, { id: link.trim(), source, name: '', author: '' })
      }} />
    </Sheet>
  </>
}

const s = StyleSheet.create({
  features: { flexDirection: 'row', paddingTop: 26 }, feature: { flex: 1 }, featureImage: { width: '100%', overflow: 'hidden', borderRadius: 14 },
  featureShade: { flex: 1, backgroundColor: '#0000002b', justifyContent: 'space-between', padding: 13 }, featureTitle: { color: '#fff', fontWeight: '700' },
  playCount: { position: 'absolute', top: 9, left: 9, borderRadius: 9, backgroundColor: '#00000080', flexDirection: 'row', alignItems: 'center', padding: 5, gap: 4 },
  cardPlay: { position: 'absolute', bottom: 9, right: 9, width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: '#ffffff99', backgroundColor: '#10192555', alignItems: 'center', justifyContent: 'center' },
  message: { fontSize: 16, paddingVertical: 64, textAlign: 'center' }, sorts: { flexDirection: 'row', gap: 12, marginBottom: 18 }, sort: { paddingHorizontal: 20, minHeight: 48, justifyContent: 'center', borderRadius: 24 },
  tagList: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, tag: { minHeight: 48, paddingHorizontal: 18, justifyContent: 'center', borderRadius: 24, borderWidth: 1 },
})
