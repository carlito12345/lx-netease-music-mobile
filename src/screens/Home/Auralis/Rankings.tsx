import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { getBoardsList } from '@/core/leaderboard'
import { type BoardItem } from '@/store/leaderboard/state'
import MusicList, { type MusicListType } from '../Views/Leaderboard/MusicList'
import { handleCollect, handlePlay } from '../Views/Leaderboard/listAction'
import { AURALIS, useAuralis } from '@/theme/auralis'
import { toast } from '@/utils/tools'
import { Action, Choice, Glyph, Section } from './Primitives'
import { browseIntent } from './intents'

export default function Rankings({ source }: { source: LX.OnlineSource }) {
  const c = useAuralis()
  const [boards, setBoards] = useState<BoardItem[]>([])
  const [selected, setSelected] = useState<BoardItem>()
  const [error, setError] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const list = useRef<MusicListType>(null)
  const generation = useRef(0)
  const load = useCallback(async () => {
    const token = ++generation.current
    setLoading(true); setError(false)
    try {
      const data = await getBoardsList(source)
      if (token !== generation.current) return
      setBoards(data)
      setSelected(browseIntent.newest ? data.find(item => /新歌|新曲/.test(item.name)) ?? data[0] : data[0])
      browseIntent.newest = false
    } catch { if (token === generation.current) setError(true) }
    finally { if (token === generation.current) setLoading(false) }
  }, [source])
  useEffect(() => { setSelected(undefined); setBoards([]); void load(); return () => { generation.current++ } }, [load])
  useEffect(() => { if (selected) list.current?.loadList(source, selected.id) }, [selected, source])
  const run = async (collect: boolean) => {
    if (!selected || busy) return
    setBusy(true)
    try {
      if (collect) await handleCollect(selected.id, selected.name, source)
      else await handlePlay(selected.id)
    } catch { toast(collect ? '榜单收藏失败，请重试' : '榜单播放失败，请检查音源') }
    finally { setBusy(false) }
  }
  return <View style={{ flex: 1, paddingBottom: AURALIS.miniClearance }}>
    <View style={{ paddingHorizontal: AURALIS.gutter }}><Section title="切换榜单" /></View>
    {loading && <ActivityIndicator color={c.gold} style={{ padding: 48 }} />}
    {error && <Choice label="排行榜加载失败，点此重试" onPress={() => { void load() }} />}
    {!!boards.length && <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ paddingHorizontal: AURALIS.gutter, gap: 10 }}>
      {boards.map(board => <Pressable key={board.id} accessibilityRole="tab" accessibilityState={{ selected: selected?.id === board.id }} onPress={() => { setSelected(board) }} style={{ minWidth: 158, minHeight: 58, maxWidth: 280, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 9, backgroundColor: selected?.id === board.id ? c.raised : 'transparent' }}>
        <Text numberOfLines={1} style={{ color: selected?.id === board.id ? c.gold : c.text, fontSize: 18, fontWeight: selected?.id === board.id ? '700' : '400' }}>{board.name}</Text>
      </Pressable>)}
    </ScrollView>}
    {selected && <>
      <View style={[s.detailHead, { borderColor: c.border }]}><Text accessibilityRole="header" numberOfLines={2} style={{ flex: 1, fontSize: 23, fontWeight: '700', color: c.text }}>{selected.name}</Text>
        <Pressable accessibilityRole="button" disabled={busy} accessibilityState={{ disabled: busy }} onPress={() => { void run(false) }} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, borderRadius: 12, paddingHorizontal: 16, backgroundColor: c.gold, opacity: busy ? 0.5 : 1 }}><Glyph name="play-arrow" color={c.onGold} /><Text style={{ fontSize: 17, color: c.onGold }}>播放全部</Text></Pressable>
        <Action label="收藏榜单" icon="favorite-border" disabled={busy} onPress={() => { void run(true) }} />
      </View>
      <MusicList key={source} ref={list} />
    </>}
  </View>
}
const s = StyleSheet.create({
  detailHead: { marginHorizontal: AURALIS.gutter, marginTop: 10, paddingVertical: 10, borderTopWidth: 1, flexDirection: 'row', gap: 12, alignItems: 'center' },
})
