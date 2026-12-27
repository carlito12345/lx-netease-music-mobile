import { useEffect, useRef, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import Image from '@/components/common/Image'
import { LIST_IDS } from '@/config/constant'
import { setNavActiveId } from '@/core/common'
import { setTempList } from '@/core/list'
import { playList } from '@/core/player/player'
import { useAuralis } from '@/theme/auralis'
import { useWindowSize } from '@/utils/hooks'
import { musicType } from '@/theme/musicTypography'
import { getPlayHistory } from '@/utils/data'
import { toast } from '@/utils/tools'
import { Action, Glyph, GradientFill, Section } from './Primitives'

type Card = { id: string, name: string, cover?: string | null }
type Shortcut = { label: string, onPress: () => void }

function RecentTracks() {
  const c = useAuralis()
  const [tracks, setTracks] = useState<LX.Music.MusicInfo[]>([])
  const starting = useRef(false)
  useEffect(() => {
    let active = true
    const load = () => {
      void getPlayHistory().then(history => {
        if (!active) return
        const seen = new Set<string>()
        const recent: LX.Music.MusicInfo[] = []
        for (const { musicInfo } of history) {
          if (seen.has(musicInfo.id)) continue
          seen.add(musicInfo.id)
          recent.push(musicInfo)
          if (recent.length === 4) break
        }
        setTracks(recent)
      }).catch(() => {})
    }
    load()
    global.app_event.on('playHistoryUpdated', load)
    return () => { active = false; global.app_event.off('playHistoryUpdated', load) }
  }, [])
  if (!tracks.length) return null
  return <>
    <Section title="最近播放" action="查看全部" onPress={() => { setNavActiveId('nav_play_history') }} />
    {tracks.map((track, index) => <View key={track.id} style={[s.recent, { backgroundColor: c.surface, borderColor: c.border }]}>
      <Image url={track.meta.picUrl} style={{ width: 46, height: 46, borderRadius: 9, backgroundColor: c.raised }} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={[musicType.title, { color: c.text }]}>{track.name}</Text>
        <Text numberOfLines={1} style={[musicType.detail, { color: c.muted }]}>{track.singer || '未知歌手'}</Text>
      </View>
      {!!track.interval && <Text numberOfLines={1} style={[musicType.number, { color: c.muted }]}>{track.interval}</Text>}
      <Action label={`播放 ${track.name}`} icon="play-arrow" style={{ width: 48, minHeight: 48, borderRadius: 24 }} onPress={() => {
        if (starting.current) return
        starting.current = true
        void setTempList('auralis-recent', tracks).then(() => playList(LIST_IDS.TEMP, index))
          .catch(() => { toast('播放失败，请重试') }).finally(() => { starting.current = false })
      }} />
    </View>)}
  </>
}

export default function DiscoveryLead({ cards, shortcuts, onOpen, onPlay }: {
  cards: Card[], shortcuts: Shortcut[], onOpen: (id: string) => void, onPlay: (id: string) => void,
}) {
  const c = useAuralis()
  const { width } = useWindowSize()
  const warm = c.material === 'ember'
  const record = c.material === 'record'
  const satin = c.material === 'satin'
  const shelf = warm || record || satin
  const collage = c.material === 'collage'
  const cinema = c.material === 'cinema'
  const cobalt = c.material === 'cobalt'
  const wide = cinema && width >= 600
  const sleeveWidth = Math.min(210, Math.max(128, (width - 56) / (width >= 560 ? 3 : 2.2)))
  const featured = cards[0]
  return <>
    {warm && <>
      <Pressable accessibilityRole="button" accessibilityLabel="搜索歌曲、歌手或歌单" onPress={() => { setNavActiveId('nav_search') }}
        style={[s.search, { backgroundColor: c.surface, borderColor: c.border }]}>
        <Glyph name="search" color={c.muted} />
        <Text numberOfLines={1} style={[musicType.body, { color: c.muted, flex: 1 }]}>搜索歌曲、歌手或歌单</Text>
        <View style={[s.searchEnd, { backgroundColor: c.gold }]}>
          {c.isDark && <GradientFill from="#e5b1fb" to="#ff9b65" />}
          <Glyph name="arrow-forward" color={c.onGold} size={22} />
        </View>
      </Pressable>
    </>}
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
      {shortcuts.map((item, index) => <Pressable key={item.label} accessibilityRole="button" onPress={item.onPress}
        style={[s.chip, { borderRadius: c.material === 'record' || cinema ? 8 : 22, backgroundColor: index === 0 ? c.gold : c.surface, borderColor: index === 0 ? c.gold : c.border }]}>
        <Text style={[musicType.label, { color: index === 0 ? c.onGold : c.text }]}>{item.label}</Text>
      </Pressable>)}
    </ScrollView>
    {shelf && cards.length > 0 && <>
      <Section title="精选歌单" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
        {cards.map((item, index) => <View key={item.id} style={[s.poster, { width: sleeveWidth, borderRadius: record ? 7 : c.radius, backgroundColor: warm && index % 2 ? c.raised : c.surface, borderColor: c.border }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={`打开歌单：${item.name}`} style={{ flex: 1 }} onPress={() => { onOpen(item.id) }}>
            <Image url={item.cover} style={{ width: '100%', aspectRatio: warm ? 1.3 : satin ? 0.86 : 1, backgroundColor: c.raised }} />
            <Text numberOfLines={2} style={[musicType.title, { color: c.text, padding: 10 }]}>{item.name}</Text>
          </Pressable>
        </View>)}
      </ScrollView>
    </>}
    {collage && cards.length > 0 && <>
      <Section title="精选歌单" />
      <View style={s.collage}>
        {[0, 1].map(column => <View key={column} style={[s.collageColumn, column === 1 && { paddingTop: 22 }]}>
          {cards.filter((_, index) => index % 2 === column).map((item, index) => <Pressable key={item.id}
            accessibilityRole="button" accessibilityLabel={`打开歌单：${item.name}`} onPress={() => { onOpen(item.id) }}
            style={({ pressed }) => [s.collageTile, { backgroundColor: index === column ? c.raised : c.surface, borderColor: c.border, opacity: pressed ? 0.75 : 1 }]}>
            <Image url={item.cover} style={{ width: '100%', aspectRatio: index === column ? 1.35 : 2.1, backgroundColor: c.raised }} />
            <Text numberOfLines={2} style={[musicType.title, { color: c.text, padding: 12 }]}>{item.name}</Text>
          </Pressable>)}
        </View>)}
      </View>
    </>}
    {!shelf && !collage && featured && <>
      <Section title="为你推荐" />
      <View style={[s.banner, cinema && !wide && s.bannerStack, (cinema || cobalt) && { minHeight: cinema ? wide ? 250 : 188 : 195 },
        { backgroundColor: cobalt ? c.raised : c.surface, borderColor: c.border, borderRadius: c.radius }]}>
        {cinema && !wide && <Image url={featured.cover} style={s.coverStack} />}
        <View style={[s.bannerText, cinema && !wide && { width: '100%' }, wide && { width: '47%' }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={`打开歌单：${featured.name}`} onPress={() => { onOpen(featured.id) }} style={{ minHeight: 48, justifyContent: 'center' }}>
            <Text numberOfLines={3} style={[wide ? musicType.display : musicType.section, { color: c.text }]}>{featured.name}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`播放歌单：${featured.name}`} onPress={() => { onPlay(featured.id) }} style={[s.bannerPlay, { backgroundColor: c.gold }]}>
            <Text style={[musicType.label, { color: c.onGold }]}>播放歌单</Text><Glyph name="play-arrow" size={19} color={c.onGold} />
          </Pressable>
        </View>
        {(!cinema || wide) && <View style={[s.bannerCover, wide && { width: '53%' }, cobalt && { justifyContent: 'center', padding: 12 }]}>
          <Image url={featured.cover} style={{ width: '100%', height: cobalt ? undefined : '100%', aspectRatio: cobalt ? 1 : undefined,
            borderRadius: cobalt ? 180 : 0, borderColor: c.border, borderWidth: cobalt ? 2 : 0 }} />
        </View>}
      </View>
    </>}
    <RecentTracks />
  </>
}

const s = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, paddingLeft: 14, paddingRight: 4, borderWidth: 1, borderRadius: 32, marginTop: 12 },
  searchEnd: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  chips: { gap: 8, paddingTop: 16 },
  chip: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 15, borderWidth: 1, borderRadius: 24 },
  poster: { minHeight: 164, borderWidth: 1, overflow: 'hidden' },
  collage: { flexDirection: 'row', gap: 12 },
  collageColumn: { flex: 1, minWidth: 0, gap: 12 },
  collageTile: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  banner: { flexDirection: 'row', minHeight: 155, borderWidth: 1, borderRadius: 22, overflow: 'hidden' },
  bannerStack: { flexDirection: 'column' },
  coverStack: { width: '100%', aspectRatio: 2.35 },
  bannerText: { width: '59%', minWidth: 0, padding: 15, gap: 6, justifyContent: 'center' },
  bannerCover: { width: '41%', height: '100%', position: 'absolute', right: 0, top: 0 },
  bannerPlay: { alignSelf: 'flex-start', minHeight: 48, borderRadius: 24, paddingHorizontal: 11, flexDirection: 'row', gap: 4, alignItems: 'center' },
  recent: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 60, borderWidth: 1, borderRadius: 14, paddingHorizontal: 7, paddingVertical: 5, marginBottom: 7 },
})
