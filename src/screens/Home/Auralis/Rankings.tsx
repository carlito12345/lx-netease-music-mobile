import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { getBoardsList } from '@/core/leaderboard'
import { type BoardItem } from '@/store/leaderboard/state'
import MusicList, { type MusicListType } from '../Views/Leaderboard/MusicList'
import { handleCollect, handlePlay } from '../Views/Leaderboard/listAction'
import { AURALIS, useAuralis } from '@/theme/auralis'
import { musicType } from '@/theme/musicTypography'
import { toast } from '@/utils/tools'
import { Action, Choice, Glyph, Section } from './Primitives'
import { browseIntent } from './intents'

export default function Rankings({ source, shortWide = false }: { source: LX.OnlineSource, shortWide?: boolean }) {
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
  const chartTitle = selected && <>
    <Text accessibilityRole="header" numberOfLines={shortWide ? 1 : 2} style={[shortWide ? musicType.title : musicType.section, { flexShrink: 1, color: c.text }]}>{selected.name}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="播放全部" disabled={busy} accessibilityState={{ disabled: busy }}
      onPress={() => { void run(false) }} style={[s.playAll, { backgroundColor: c.gold, opacity: busy ? 0.5 : 1 }]}>
      <Glyph name="play-arrow" color={c.onGold} /><Text numberOfLines={1} style={[musicType.label, { color: c.onGold }]}>播放全部</Text>
    </Pressable>
    <Action label="收藏榜单" icon="favorite-border" disabled={busy} onPress={() => { void run(true) }} />
  </>
  const choices = shortWide ? boards.filter(board => board.id !== selected?.id) : boards
  return <View style={{ flex: 1, paddingBottom: shortWide ? 0 : c.miniClearance }}>
    {!shortWide && <View style={{ paddingHorizontal: AURALIS.gutter }}><Section title="切换榜单" /></View>}
    {loading && <ActivityIndicator color={c.gold} style={{ padding: 48 }} />}
    {error && <Choice label="排行榜加载失败，点此重试" onPress={() => { void load() }} />}
    {!!boards.length && <View style={shortWide && [s.chartToolbar, { borderColor: c.border }]}>
      {shortWide && <View style={s.chartTitle}>{chartTitle}</View>}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel="切换榜单" style={{ flexGrow: shortWide ? 1 : 0, flexShrink: shortWide ? 1 : 0 }} contentContainerStyle={{ paddingHorizontal: shortWide ? 0 : AURALIS.gutter, gap: shortWide ? 6 : 10 }}>
        {choices.map(board => <Pressable key={board.id} accessibilityRole="tab" accessibilityState={{ selected: selected?.id === board.id }} onPress={() => { setSelected(board) }} style={{ minWidth: shortWide ? 72 : 158, minHeight: shortWide ? 48 : 58, maxWidth: 280, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 9, backgroundColor: selected?.id === board.id ? c.raised : 'transparent' }}>
          <Text numberOfLines={2} style={[musicType.label, { color: selected?.id === board.id ? c.gold : c.text }]}>{board.name}</Text>
        </Pressable>)}
      </ScrollView>
    </View>}
    {selected && <>
      {!shortWide && <View style={[s.detailHead, { borderColor: c.border }]}>{chartTitle}</View>}
      <MusicList key={source} ref={list} />
    </>}
  </View>
}
const s = StyleSheet.create({
  chartToolbar: { marginHorizontal: 16, paddingBottom: 4, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', gap: 8 },
  chartTitle: { maxWidth: '58%', flexDirection: 'row', alignItems: 'center', gap: 8 },
  playAll: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, borderRadius: 12, paddingHorizontal: 16 },
  detailHead: { marginHorizontal: AURALIS.gutter, marginTop: 10, paddingVertical: 10, borderTopWidth: 1, flexDirection: 'row', gap: 12, alignItems: 'center' },
})
