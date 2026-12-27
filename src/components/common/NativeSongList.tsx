import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { NativeEventEmitter, NativeModules, requireNativeComponent, type StyleProp, type ViewStyle } from 'react-native'
import { useNativePalette } from './NativeGallery'
import { getListMusics, addListMusics, removeListMusics } from '@/core/list'
import { LIST_IDS } from '@/config/constant'
import settingState from '@/store/setting/state'
import userState from '@/store/user/state'
import { handleLikeMusic } from '@/components/OnlineList/listAction'
import { getRemoteTrackLabel, SOURCE_NAMES } from '@/screens/Home/Auralis/sources'
import { toast } from '@/utils/tools'

const List = requireNativeComponent<{ rows: string, configuration: string, scrollTarget: string, style?: StyleProp<ViewStyle> }>('LXNativeSongList')
const native = NativeModules.NativeImmersiveLyrics
const events = native ? new NativeEventEmitter(native) : null
let serial = 0
export interface NativeSongListHandle {
  scrollToIndex: (value: { index: number, animated?: boolean, viewPosition?: number, viewOffset?: number }) => void
  scrollToOffset: (value: { offset: number, animated?: boolean }) => void
}
type Position = { x: number, y: number, w: number, h: number }
export interface NativeSongListProps<T extends LX.Music.MusicInfo> {
  items: T[], listId?: string, playingId?: string | null, selected?: T[], showCover?: boolean, showSource?: boolean, showAlbum?: boolean, showDuration?: boolean,
  favoriteMode?: 'local' | 'platform' | 'none', status?: 'loading' | 'refreshing' | 'idle' | 'error' | 'end', bottom?: number, style?: StyleProp<ViewStyle>,
  onPress: (item: T, index: number) => void, onLongPress?: (item: T, index: number) => void, onMenu?: (item: T, index: number, position: Position) => void,
  onRefresh?: () => void, onLoadMore?: () => void, onScrollBeginDrag?: () => void, onScrollEnd?: (offset: number) => void,
  heading?: string, onPlayAll?: () => void, query?: string, searchLabel?: string, onQuery?: (value: string) => void,
  qualityLabels?: Record<string, string>,
  emptyText?: string,
}

/** 数据与动作沿用现有业务，滚动、复用、按压和菜单定位由 Kotlin 持有。 */
function NativeSongList<T extends LX.Music.MusicInfo>(props: NativeSongListProps<T>, ref: React.ForwardedRef<NativeSongListHandle>) {
  const theme = useNativePalette(), request = useRef('')
  if (!request.current) request.current = `songs-${++serial}`
  const callbacks = useRef(props); callbacks.current = props
  const [localLikes, setLocalLikes] = useState(new Set<string>()), [, revisePlatformLikes] = useState(0)
  const [busy, setBusy] = useState<string[]>([]), [scrollTarget, setScrollTarget] = useState('')
  const target = useRef(0), saving = useRef(new Set<string>()), alive = useRef(true)
  useImperativeHandle(ref, () => ({
    scrollToIndex: value => { setScrollTarget(JSON.stringify({ ...value, listId: callbacks.current.listId, serial: ++target.current })) },
    scrollToOffset: value => { setScrollTarget(JSON.stringify({ ...value, listId: callbacks.current.listId, serial: ++target.current })) },
  }), [])
  useEffect(() => {
    alive.current = true
    let revision = 0
    const refresh = () => {
      if (callbacks.current.favoriteMode !== 'local') return
      const token = ++revision
      void getListMusics(LIST_IDS.LOVE).then(items => { if (alive.current && token === revision) setLocalLikes(new Set(items.map(item => item.id))) }).catch(() => {})
    }
    const platform = () => { revisePlatformLikes(value => value + 1) }
    if (props.favoriteMode === 'local') { refresh(); global.app_event.on('myListMusicUpdate', refresh) }
    if (props.favoriteMode === 'platform') global.state_event.on('wyLikedListChanged', platform)
    return () => {
      alive.current = false; revision++
      if (props.favoriteMode === 'local') global.app_event.off('myListMusicUpdate', refresh)
      if (props.favoriteMode === 'platform') global.state_event.off('wyLikedListChanged', platform)
    }
  }, [props.favoriteMode])
  const favorite = async (item: T) => {
    if (saving.current.has(item.id)) return
    saving.current.add(item.id); setBusy([...saving.current])
    try {
      if (callbacks.current.favoriteMode === 'platform' && item.source === 'wy') await handleLikeMusic(item as LX.Music.MusicInfoOnline)
      else {
        const liked = (await getListMusics(LIST_IDS.LOVE)).some(song => song.id === item.id)
        if (liked) await removeListMusics(LIST_IDS.LOVE, [item.id])
        else await addListMusics(LIST_IDS.LOVE, [item], settingState.setting['list.addMusicLocationType'])
      }
    } catch { toast('收藏失败，请重试') }
    finally { saving.current.delete(item.id); if (alive.current) setBusy([...saving.current]) }
  }
  const favoriteRef = useRef(favorite); favoriteRef.current = favorite
  useEffect(() => {
    const listener = events?.addListener('lxNativeImmersiveAction', (event: { action: string, value: string }) => {
      if (event.action !== 'songListAction') return
      const value = JSON.parse(event.value)
      if (value.request !== request.current) return
      const current = callbacks.current
      if (value.action === 'refresh') { current.onRefresh?.(); return }
      if (value.action === 'more') { current.onLoadMore?.(); return }
      if (value.action === 'drag') { current.onScrollBeginDrag?.(); return }
      if (value.action === 'scroll') { current.onScrollEnd?.(value.offset); return }
      if (value.action === 'query') { current.onQuery?.(value.query); return }
      if (value.action === 'playAll') { current.onPlayAll?.(); return }
      let index = value.index as number
      if (current.items[index]?.id !== value.id) index = current.items.findIndex(item => item.id === value.id)
      const item = current.items[index]
      if (!item) return
      if (value.action === 'play') current.onPress(item, index)
      else if (value.action === 'long') current.onLongPress?.(item, index)
      else if (value.action === 'menu') current.onMenu?.(item, index, value.position)
      else if (value.action === 'favorite') void favoriteRef.current(item)
    })
    return () => { listener?.remove() }
  }, [])
  const rows = useMemo(() => JSON.stringify(props.items.map(item => {
    const quality = item.source === 'local' ? undefined : item.meta._qualitys
    const pic = item.meta.picUrl
    const remote = getRemoteTrackLabel(item)
    return { id: item.id, title: item.name, cover: pic?.startsWith('/') ? 'file://' + pic : pic,
      detail: [item.singer || '未知歌手', props.showAlbum && item.meta.albumName,
        remote ?? (props.showSource && SOURCE_NAMES[item.source]), props.showDuration && item.interval].filter(Boolean).join(' · '),
      quality: props.qualityLabels?.[item.id] ?? (quality?.hires ? 'Hi-Res' : quality?.flac ? 'SQ' : quality?.['320k'] ? 'HQ' : ''),
      favorite: props.favoriteMode === 'local' || props.favoriteMode === 'platform' && item.source === 'wy' }
  })), [props.items, props.showAlbum, props.showSource, props.showDuration, props.favoriteMode, props.qualityLabels])
  const liked = props.items.filter(item => props.favoriteMode === 'local' ? localLikes.has(item.id) : props.favoriteMode === 'platform' && item.source === 'wy' && userState.wy_liked_song_ids.has(String(item.meta.songId))).map(item => item.id)
  return <List rows={rows} configuration={JSON.stringify({ request: request.current, theme, listId: props.listId,
    playing: props.playingId, selected: props.selected?.map(item => item.id) ?? [], liked, busy, status: props.status ?? 'idle',
    heading: props.heading, playAll: !!props.onPlayAll, search: !!props.onQuery, query: props.query, searchLabel: props.searchLabel,
    emptyText: props.emptyText,
    refresh: !!props.onRefresh, more: !!props.onLoadMore, showCover: props.showCover !== false, bottom: props.bottom ?? 12 })}
    scrollTarget={scrollTarget} style={[{ flex: 1, minHeight: 0 }, props.style]} />
}
export default forwardRef(NativeSongList) as <T extends LX.Music.MusicInfo>(props: NativeSongListProps<T> & { ref?: React.ForwardedRef<NativeSongListHandle> }) => React.ReactElement
