import { useEffect, useRef, useState } from 'react'
import { FlatList, Pressable, Text, View } from 'react-native'
import { getLyricLineAtTime, useLrcPlay, useLrcSet, type Line } from '@/plugins/lyric'
import { useIsPlay, useProgress } from '@/store/player/hook'
import { useSettingValue } from '@/store/setting/hook'
import { useAuralis } from '@/theme/auralis'

export default function ImmersiveLyrics({ reduced, prominent = false }: { reduced: boolean, prominent?: boolean }) {
  const c = useAuralis()
  const lines = useLrcSet()
  const playing = useIsPlay()
  const progress = useProgress()
  const playback = useLrcPlay()
  const activeLine = playing ? playback.line : getLyricLineAtTime(progress.nowPlayTime * 1000)
  const font = useSettingValue('playDetail.vertical.style.lrcFontSize') / 10
  const list = useRef<FlatList<Line>>(null)
  const [height, setHeight] = useState(200)
  const [dragging, setDragging] = useState(false)
  const resume = useRef<ReturnType<typeof setTimeout>>()
  useEffect(() => {
    if (!dragging && activeLine >= 0 && activeLine < lines.length) list.current?.scrollToIndex({ index: activeLine, viewPosition: 0.5, animated: !reduced })
  }, [activeLine, lines, dragging, reduced, height])
  useEffect(() => () => { clearTimeout(resume.current) }, [])
  return <View style={{ flex: 1, minHeight: 0 }} onLayout={event => { setHeight(event.nativeEvent.layout.height) }}>
    <FlatList ref={list} data={lines} keyExtractor={(_, index) => String(index)} showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingVertical: Math.max(0, height / 2 - 32) }}
      onScrollBeginDrag={() => { clearTimeout(resume.current); setDragging(true) }}
      onScrollEndDrag={() => { resume.current = setTimeout(() => { setDragging(false) }, 3500) }}
      onScrollToIndexFailed={({ index, averageItemLength }) => { list.current?.scrollToOffset({ offset: Math.max(0, index * averageItemLength), animated: false }) }}
      ListEmptyComponent={<View style={{ alignItems: 'center', paddingVertical: 10 }}><Text style={{ fontSize: 20, color: c.muted }}>暂无歌词</Text><Text style={{ fontSize: 14, color: c.muted, marginTop: 8 }}>静静听，也很好</Text></View>}
      renderItem={({ item, index }) => <Pressable accessibilityRole="button" accessibilityLabel={`跳转到歌词：${item.text}`} accessibilityState={{ selected: index === activeLine }} onPress={() => { global.app_event.setProgress(item.time / 1000); setDragging(false) }} style={{ paddingHorizontal: 14, paddingVertical: prominent ? 18 : 12, minHeight: 48 }}>
        <Text style={{ color: index === activeLine ? c.gold : c.muted, textAlign: 'center', fontSize: Math.max(prominent ? 26 : 19, font), lineHeight: Math.max(prominent ? 39 : 29, font * 1.5), fontWeight: index === activeLine ? '700' : '400' }}>{item.text}</Text>
      </Pressable>} />
    {dragging && <Pressable accessibilityRole="button" onPress={() => { clearTimeout(resume.current); setDragging(false) }} style={{ position: 'absolute', bottom: 0, alignSelf: 'center', minHeight: 48, justifyContent: 'center', paddingHorizontal: 20, backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: c.radius }}><Text style={{ color: c.gold }}>回到当前歌词</Text></Pressable>}
  </View>
}
