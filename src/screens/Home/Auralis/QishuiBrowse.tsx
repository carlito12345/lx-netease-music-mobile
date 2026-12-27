import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, BackHandler, FlatList, Text, TextInput, View } from 'react-native'
import Image from '@/components/common/Image'
import { LIST_IDS } from '@/config/constant'
import { createList, overwriteListMusics, setTempList } from '@/core/list'
import { playList } from '@/core/player/player'
import {
  getQishuiPublicPlaylist, getQishuiRecommendations, parseQishuiPlaylistId, QishuiAuthError, searchQishui, type QishuiPublicList,
} from '@/core/qishui'
import listState from '@/store/list/state'
import { usePlayerMusicInfo } from '@/store/player/hook'
import { AURALIS, discoveryFeatureCount, useAuralis } from '@/theme/auralis'
import { toast } from '@/utils/tools'
import { Action, Choice, Section, Sheet } from './Primitives'
import SongRow from './SongRow'
import QishuiRadioSheet from './QishuiRadioSheet'
import DiscoveryLead from './DiscoveryLead'
import RecommendationShelf from './RecommendationShelf'
import { browseIntent } from './intents'

type Result = { tracks: LX.Music.MusicInfoLocal[], lists: QishuiPublicList[], cursor: string }
type Detail = Awaited<ReturnType<typeof getQishuiPublicPlaylist>>
const empty: Result = { tracks: [], lists: [], cursor: '' }

export default function QishuiBrowse({ keyword }: { keyword?: string }) {
  const c = useAuralis()
  const discovery = keyword === undefined
  const [type, setType] = useState<'track' | 'playlist'>('track')
  const [result, setResult] = useState(empty)
  const [selected, setSelected] = useState<QishuiPublicList | null>(null)
  const [detail, setDetail] = useState<Detail | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [needsLogin, setNeedsLogin] = useState(false)
  const [radioOpen, setRadioOpen] = useState(false)
  const [openLink, setOpenLink] = useState(discovery && browseIntent.importPlaylist)
  const [link, setLink] = useState('')
  const requestId = useRef(0)
  const playing = useRef(false)
  const currentTrack = usePlayerMusicInfo()

  useEffect(() => {
    if (discovery) browseIntent.importPlaylist = false
  }, [discovery])

  const load = async (cursor = '', list = selected) => {
    const token = ++requestId.current
    setError('')
    setNeedsLogin(false)
    if (!list && !discovery && !keyword?.trim()) { setLoading(false); return }
    setLoading(true)
    try {
      if (list) {
        const data = await getQishuiPublicPlaylist(list)
        if (token === requestId.current) setDetail(data)
      } else {
        const data = discovery ? { ...empty, lists: await getQishuiRecommendations() }
          : await searchQishui(keyword.trim(), type, cursor || '0')
        if (token !== requestId.current) return
        setResult(previous => {
          const tracks = new Map((cursor ? [...previous.tracks, ...data.tracks] : data.tracks).map(item => [item.id, item]))
          const lists = new Map((cursor ? [...previous.lists, ...data.lists] : data.lists).map(item => [item.id, item]))
          return { tracks: [...tracks.values()], lists: [...lists.values()], cursor: data.cursor === cursor ? '' : data.cursor }
        })
      }
    } catch (cause) {
      if (token === requestId.current) {
        setError(cause instanceof Error ? cause.message : '汽水音乐读取失败')
        setNeedsLogin(cause instanceof QishuiAuthError && cause.needsLogin)
      }
    } finally {
      if (token === requestId.current) setLoading(false)
    }
  }

  useEffect(() => {
    setResult(empty)
    setSelected(null)
    setDetail(null)
    void load('', null)
    return () => { requestId.current++ }
  }, [keyword, type])

  const openPlaylist = (item: QishuiPublicList) => {
    setSelected(item)
    setDetail(null)
    void load('', item)
  }

  const closeDetail = () => {
    requestId.current++
    setSelected(null)
    setDetail(null)
    setError('')
    setNeedsLogin(false)
    setLoading(false)
  }

  useEffect(() => {
    if (!selected) return
    const listener = BackHandler.addEventListener('hardwareBackPress', () => { closeDetail(); return true })
    return () => { listener.remove() }
  }, [selected])

  const play = async (tracks: LX.Music.MusicInfoLocal[], index: number, id: string) => {
    if (playing.current || !tracks[index]) return
    playing.current = true
    try { await setTempList(id, tracks); await playList(LIST_IDS.TEMP, index) }
    catch { toast('播放失败，请检查汽水音乐登录状态后重试') }
    finally { playing.current = false }
  }

  const save = async (list: Detail) => {
    if (playing.current) return
    playing.current = true
    try {
      if (listState.userList.some(item => item.id === list.id)) await overwriteListMusics(list.id, list.tracks)
      else await createList({ id: list.id, name: list.name, list: list.tracks })
      toast(`已导入 ${list.tracks.length} 首到我的歌单`)
    } catch { toast('保存汽水歌单失败，请重试') }
    finally { playing.current = false }
  }

  const tracks = selected ? detail?.tracks ?? [] : result.tracks
  const featureCount = discoveryFeatureCount(c.material)
  const themedHome = discovery && !selected && featureCount > 0
  const featured = themedHome ? result.lists.slice(0, featureCount) : []
  const rows: Array<LX.Music.MusicInfoLocal | QishuiPublicList> = selected || (!discovery && type === 'track') ? tracks : result.lists.slice(featured.length)
  return <>
    <View style={{ paddingHorizontal: AURALIS.gutter }}>
      {selected ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 10 }}>
        <Action label="返回汽水歌单列表" icon="arrow-back" onPress={closeDetail} />
        <Text accessibilityRole="header" numberOfLines={2} style={{ flexShrink: 1, color: c.text, fontSize: 22, fontWeight: '700' }}>{detail?.name ?? selected.name}</Text>
        {detail && <>
          <Action label="播放全部" icon="play-arrow" disabled={!tracks.length} onPress={() => { void play(tracks, 0, detail.id) }} />
          <Action label="导入到我的歌单" icon="playlist-add" onPress={() => { void save(detail) }} />
        </>}
      </View> : discovery ? (!themedHome && <>
        <Section title="汽水推荐歌单" action="打开分享歌单" onPress={() => { setOpenLink(true) }} />
        <Choice label="随心听" detail="个性推荐与场景电台" onPress={() => { setRadioOpen(true) }} />
      </>)
        : <View style={{ flexDirection: 'row', gap: 8, paddingVertical: 6 }}>
          {(['track', 'playlist'] as const).map(kind => <View key={kind} style={{ flex: 1 }}>
            <Choice label={kind === 'track' ? '单曲' : '歌单'} selected={type === kind} onPress={() => { setType(kind) }} />
          </View>)}
        </View>}
    </View>
    <FlatList key={selected?.id ?? (discovery ? 'discover' : type)} data={rows} keyExtractor={item => item.id}
      contentContainerStyle={{ paddingBottom: c.miniClearance }}
      ListHeaderComponent={<>
        {discovery && !selected && <View style={{ paddingHorizontal: AURALIS.gutter }}><RecommendationShelf /></View>}
        {themedHome ? <View style={{ paddingHorizontal: AURALIS.gutter }}>
        <DiscoveryLead cards={featured} shortcuts={[
          { label: '随心听', onPress: () => { setRadioOpen(true) } }, { label: '打开分享歌单', onPress: () => { setOpenLink(true) } },
        ]} onOpen={id => { const list = featured.find(item => item.id === id); if (list) openPlaylist(list) }}
        onPlay={id => {
          const list = featured.find(item => item.id === id)
          if (!list) return
          void getQishuiPublicPlaylist(list).then(data => play(data.tracks, 0, data.id)).catch(error => {
            if (error instanceof QishuiAuthError && error.needsLogin) global.app_event.showAccountLogin('qishui')
            else toast(error instanceof Error ? error.message : '汽水歌单播放失败')
          })
        }} />
        <Section title="更多汽水歌单" />
      </View> : null}</>}
      renderItem={({ item, index }) => 'meta' in item
        ? <SongRow item={item} index={index} selectedList={[]} playingId={currentTrack.id} onPress={() => { void play(tracks, index, detail?.id ?? 'qishui_search') }} />
        : <View style={{ paddingHorizontal: AURALIS.gutter }}>
          <Choice label={item.name} detail="汽水音乐" leading={<Image url={item.cover} style={{ width: 56, height: 56, borderRadius: 9 }} />}
            onPress={() => { openPlaylist(item) }} />
        </View>}
      ListEmptyComponent={!featured.length && !loading && !error ? <Text style={{ color: c.muted, padding: AURALIS.gutter }}>
        {discovery || keyword?.trim() ? '暂无结果' : '输入歌名、歌手或歌单名搜索汽水音乐'}
      </Text> : null}
      ListFooterComponent={<View style={{ padding: AURALIS.gutter }}>
        {loading && <ActivityIndicator color={c.gold} />}
        {!!error && <Text accessibilityRole="alert" style={{ color: c.muted, paddingBottom: 8 }}>{error}</Text>}
        {needsLogin && <Choice label="登录汽水音乐" onPress={() => { global.app_event.showAccountLogin('qishui') }} />}
        {!!error && <Choice label="重试" onPress={() => { void load() }} />}
        {!selected && !discovery && !loading && !!result.cursor && !error &&
          <Choice label="加载更多" onPress={() => { void load(result.cursor) }} />}
      </View>} />
    {radioOpen && <QishuiRadioSheet onClose={() => { setRadioOpen(false) }} onRandomPlaylist={() => {
      setRadioOpen(false)
      if (playing.current || !result.lists.length) return
      const item = result.lists[Math.floor(Math.random() * result.lists.length)]
      void getQishuiPublicPlaylist(item).then(data => play(data.tracks, 0, data.id)).catch(error => {
        toast(error instanceof Error ? error.message : '汽水歌单播放失败')
      })
    }} />}
    {openLink && <Sheet visible title="打开汽水歌单" onClose={() => { setOpenLink(false) }}>
      <TextInput value={link} onChangeText={setLink} autoCapitalize="none" multiline accessibilityLabel="汽水歌单分享链接或 ID"
        placeholder="粘贴汽水歌单分享链接或 ID" placeholderTextColor={c.muted} style={{ color: c.text, backgroundColor: c.raised, minHeight: 72, padding: 14, borderRadius: 12 }} />
      <Choice label="打开歌单" onPress={() => {
        const id = parseQishuiPlaylistId(link)
        if (!id) { toast('请输入汽水歌单 ID 或完整分享链接'); return }
        setOpenLink(false)
        openPlaylist({ id, name: '汽水分享歌单', cover: '' })
      }} />
    </Sheet>}
  </>
}
