import { memo, useEffect, useRef, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import Image from '@/components/common/Image'
import { useWindowSize } from '@/utils/hooks'
import { AURALIS, useAuralis } from '@/theme/auralis'
import { musicType } from '@/theme/musicTypography'
import { addListMusics, getListMusics, removeListMusics } from '@/core/list'
import { addTempPlayList } from '@/core/player/tempPlayList'
import { LIST_IDS } from '@/config/constant'
import { toast } from '@/utils/tools'
import settingState from '@/store/setting/state'
import MusicAddModal, { type MusicAddModalType } from '@/components/MusicAddModal'
import { ITEM_HEIGHT } from '@/components/OnlineList/ListItem'
import Glyph from '@/components/common/PlayerGlyph'
import { getRemoteTrackLabel, SOURCE_NAMES } from './sources'

export interface SongRowProps<T extends LX.Music.MusicInfo = LX.Music.MusicInfoOnline> {
  item: T
  index: number
  onPress: (item: T, index: number) => void
  onLongPress?: (item: T, index: number) => void
  onShowMenu?: (item: T, index: number, position: { x: number, y: number, w: number, h: number }) => void
  selectedList: T[]
  playingId?: string | null
  showQuality?: boolean
}

function SongRow<T extends LX.Music.MusicInfo>({ item, index, onPress, onLongPress, onShowMenu, selectedList, playingId }: SongRowProps<T>) {
  const c = useAuralis()
  const { width } = useWindowSize()
  const [rowWidth, setRowWidth] = useState(width)
  const [liked, setLiked] = useState(false)
  const [saving, setSaving] = useState(false)
  const add = useRef<MusicAddModalType>(null)
  const more = useRef<View>(null)
  const wide = rowWidth >= 640
  const playing = item.id === playingId
  const selected = selectedList.includes(item)
  const remoteSource = getRemoteTrackLabel(item)
  useEffect(() => {
    let active = true
    const update = () => { void getListMusics(LIST_IDS.LOVE).then(list => { if (active) setLiked(list.some(song => song.id === item.id)) }) }
    update()
    global.app_event.on('myListMusicUpdate', update)
    return () => { active = false; global.app_event.off('myListMusicUpdate', update) }
  }, [item.id])
  const toggleLike = async () => {
    if (saving) return
    setSaving(true)
    try {
      if (liked) await removeListMusics(LIST_IDS.LOVE, [item.id])
      else await addListMusics(LIST_IDS.LOVE, [item], settingState.setting['list.addMusicLocationType'])
      setLiked(!liked)
    } catch { toast('收藏失败，请重试') }
    finally { setSaving(false) }
  }
  const menu = () => { more.current?.measureInWindow((x, y, w, h) => { onShowMenu?.(item, index, { x, y, w, h }) }) }
  return <View onLayout={({ nativeEvent }) => { setRowWidth(nativeEvent.layout.width) }} style={[s.row, { height: ITEM_HEIGHT, paddingHorizontal: wide ? AURALIS.gutter : 12, backgroundColor: selected || playing && c.material === 'cobalt' ? c.raised : 'transparent' }]}>
    <Pressable accessibilityRole="button" accessibilityLabel={`播放 ${item.name}，${item.singer}`} accessibilityState={{ selected }} onPress={() => { onPress(item, index) }} onLongPress={() => { onLongPress?.(item, index) }} style={s.main}>
      {wide && <View style={s.index}>{playing ? <Glyph name="equalizer" color={c.gold} size={22} /> : <Text style={{ color: c.muted, fontSize: 16 }}>{index + 1}</Text>}</View>}
      <Image url={item.meta.picUrl} style={s.cover} />
      <View style={s.info}><Text numberOfLines={1} style={[musicType.title, { color: playing ? c.gold : c.text }]}>{item.name}</Text><Text numberOfLines={1} style={[musicType.detail, { color: c.muted, marginTop: 2 }]}>{item.singer || '未知歌手'}{!wide && remoteSource ? ` · ${remoteSource}` : ''}</Text></View>
    </Pressable>
    {wide && <Text numberOfLines={1} style={[s.source, { color: c.muted, backgroundColor: c.surface }]}>{remoteSource ?? (SOURCE_NAMES[item.source] ?? item.source).replace('音乐', '')}</Text>}
    <Pressable accessibilityRole="button" accessibilityLabel={liked ? '从我喜欢移除' : '加入我喜欢'} disabled={saving} onPress={() => { void toggleLike() }} style={s.button}><Glyph name={liked ? 'favorite' : 'favorite-border'} color={liked ? c.gold : c.muted} size={22} /></Pressable>
    {wide && <>
      <Pressable accessibilityRole="button" accessibilityLabel="收藏到歌单" onPress={() => { add.current?.show({ musicInfo: item, listId: '', isMove: false }) }} style={s.button}><Glyph name="playlist-add" color={c.muted} /></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="下一首播放" onPress={() => { addTempPlayList([{ musicInfo: item, listId: null }]); toast('已加入下一首播放') }} style={s.button}><Glyph name="queue-play-next" color={c.muted} /></Pressable>
    </>}
    {onShowMenu && <Pressable ref={more} accessibilityRole="button" accessibilityLabel={`${item.name}的更多操作`} onPress={menu} style={s.button}><Glyph name="more-vert" size={22} color={c.muted} /></Pressable>}
    <MusicAddModal ref={add} />
  </View>
}
export default memo(SongRow) as typeof SongRow
const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 }, main: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 14, height: '100%' },
  index: { width: 32, alignItems: 'center' }, cover: { width: 54, height: 54, borderRadius: 10 }, info: { flex: 1, minWidth: 0 }, source: { fontSize: 12, borderRadius: 8, paddingVertical: 8, paddingHorizontal: 10, maxWidth: 82, marginHorizontal: 8 }, button: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
})
