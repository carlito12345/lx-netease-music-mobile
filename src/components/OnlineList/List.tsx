import {useMemo, useRef, useState, forwardRef, useImperativeHandle, useEffect} from 'react'
import {FlatList, type FlatListProps, Keyboard, Platform, RefreshControl, View, Dimensions} from 'react-native'
import NativeSongList, { type NativeSongListHandle } from '@/components/common/NativeSongList'
import ListItem, { ITEM_HEIGHT } from './ListItem'
import { createStyle, getRowInfo, type RowInfoType } from '@/utils/tools'
import type { Position } from './ListMenu'
import type { SelectMode } from './MultipleModeBar'
import { useTheme } from '@/store/theme/hook'
import settingState from '@/store/setting/state'
import { MULTI_SELECT_BAR_HEIGHT } from './MultipleModeBar'
import { useI18n } from '@/lang'
import Text from '@/components/common/Text'
import { ListRowSkeleton } from '@/components/common/Skeleton'
import { handlePlay } from './listAction'
import { useSettingValue } from '@/store/setting/hook'
import { useWindowSize } from '@/utils/hooks'

const wait = async (time = 50) => new Promise((resolve) => setTimeout(resolve, time))
type FlatListType = FlatListProps<LX.Music.MusicInfoOnline>
export type { RowInfoType }

export interface ListProps {
  onShowMenu: (musicInfo: LX.Music.MusicInfoOnline, index: number, position: Position) => void
  onMuiltSelectMode: () => void
  onSelectAll: (isAll: boolean) => void
  onRefresh: () => void
  onLoadMore: () => void
  onPlayList?: (index: number) => void
  progressViewOffset?: number
  ListHeaderComponent?: FlatListType['ListEmptyComponent']
  ListFooterComponent?: FlatListType['ListFooterComponent']
  checkHomePagerIdle: boolean
  rowType?: RowInfoType
  forcePlayList?: boolean
  playingId?: string | null
  listId?: string
  onListUpdate?: (list: LX.Music.MusicInfoOnline[]) => void
  /** 自定义 item 渲染(默认用内置 ListItem) */
  renderItem?: (info: {
    item: LX.Music.MusicInfoOnline
    index: number
    onPress: (item: LX.Music.MusicInfoOnline, index: number) => void
    onLongPress: (item: LX.Music.MusicInfoOnline, index: number) => void
    onShowMenu: (item: LX.Music.MusicInfoOnline, index: number, position: Position) => void
    selectedList: LX.Music.MusicInfoOnline[]
    playingId?: string | null
  }) => React.ReactElement
}

export interface ListType {
  setList: (list: LX.Music.MusicInfoOnline[], isAppend: boolean, showSource: boolean) => void
  setIsMultiSelectMode: (isMultiSelectMode: boolean) => void
  setSelectMode: (mode: SelectMode) => void
  selectAll: (isAll: boolean) => void
  getSelectedList: () => LX.Music.MusicInfoOnline[]
  getList: () => LX.Music.MusicInfoOnline[]
  setStatus: (val: Status) => void
  scrollToInfo: (info: LX.Music.MusicInfoOnline) => void
}

export type Status = 'loading' | 'refreshing' | 'end' | 'error' | 'idle'

const List = forwardRef<ListType, ListProps>(
  (
    {
      onShowMenu,
      onMuiltSelectMode,
      onSelectAll,
      onRefresh,
      listId,
      onLoadMore,
      onPlayList,
      progressViewOffset,
      ListHeaderComponent,
      ListFooterComponent,
      checkHomePagerIdle,
      rowType,
      forcePlayList,
      playingId,
      onListUpdate,
      renderItem: customRenderItem,
    },
    ref,
  ) => {
    const theme = useTheme()
    const flatListRef = useRef<NativeSongListHandle | null>(null)
    const [currentList, setList] = useState<LX.Music.MusicInfoOnline[]>([])
    const [showSource, setShowSource] = useState(false)
    const isMultiSelectModeRef = useRef(false)
    const selectModeRef = useRef<SelectMode>('single')
    const prevSelectIndexRef = useRef(-1)
    const [selectedList, setSelectedList] = useState<LX.Music.MusicInfoOnline[]>([])
    const selectedListRef = useRef<LX.Music.MusicInfoOnline[]>([])
    const [visibleMultiSelect, setVisibleMultiSelect] = useState(false)
    const [status, setStatus] = useState<Status>('idle')
    const window = useWindowSize()
    const [listWidth, setListWidth] = useState(0)
    const availableWidth = listWidth || window.width
    const rowInfo = getRowInfo(Platform.OS === 'android' || availableWidth < 680 ? 'single' : rowType, { width: availableWidth, height: window.height })
    const isShowAlbumName = useSettingValue('list.isShowAlbumName')
    const isShowInterval = useSettingValue('list.isShowInterval')

    useImperativeHandle(ref, () => ({
      setList(list, isAppend, showSource) {
        setList(list)
        onListUpdate?.(list)
        setShowSource(showSource)
        if (!isAppend && selectedListRef.current.length)
          setSelectedList((selectedListRef.current = []))
      },
      setIsMultiSelectMode(isMultiSelectMode) {
        isMultiSelectModeRef.current = isMultiSelectMode
        if (!isMultiSelectMode) {
          prevSelectIndexRef.current = -1
          handleUpdateSelectedList([])
        }
        setVisibleMultiSelect(isMultiSelectMode)
      },
      setSelectMode(mode) {
        selectModeRef.current = mode
      },
      selectAll(isAll) {
        let list: LX.Music.MusicInfoOnline[]
        if (isAll) {
          list = [...currentList]
        } else {
          list = []
        }
        selectedListRef.current = list
        setSelectedList(list)
      },
      getSelectedList() {
        return selectedListRef.current
      },
      getList() {
        return currentList
      },
      setStatus(val) {
        setStatus(val)
      },
      scrollToInfo(info) {
        const index = currentList.findIndex(item => item.id === info.id)
        if (index > -1) {
          flatListRef.current?.scrollToIndex({
            index: Math.floor(index / (rowInfo.rowNum ?? 1)),
            viewPosition: 0.3,
            animated: true,
          })
        }
      },
    }))

    useEffect(() => {
      const handleMusicInfoUpdate = (musicInfo: LX.Music.MusicInfo) => {
        setList(currentList => {
          const index = currentList.findIndex(item => item.id === musicInfo.id)
          if (index > -1) {
            const newList = [...currentList]
            newList[index] = musicInfo as LX.Music.MusicInfoOnline
            onListUpdate?.(newList)
            return newList
          }
          return currentList
        })
      }

      global.app_event.on('musicInfoUpdate', handleMusicInfoUpdate)
      return () => {
        global.app_event.off('musicInfoUpdate', handleMusicInfoUpdate)
      }
    }, [])

    const handleUpdateSelectedList = (newList: LX.Music.MusicInfoOnline[]) => {
      if (selectedListRef.current.length && newList.length == currentList.length) onSelectAll(true)
      else if (selectedListRef.current.length == currentList.length) onSelectAll(false)
      selectedListRef.current = newList
      setSelectedList(newList)
    }

    const handleSelect = (item: LX.Music.MusicInfoOnline, pressIndex: number) => {
      let newList: LX.Music.MusicInfoOnline[]
      if (selectModeRef.current == 'single') {
        prevSelectIndexRef.current = pressIndex
        const index = selectedListRef.current.indexOf(item)
        if (index < 0) {
          newList = [...selectedListRef.current, item]
        } else {
          newList = [...selectedListRef.current]
          newList.splice(index, 1)
        }
      } else {
        if (selectedListRef.current.length) {
          const prevIndex = prevSelectIndexRef.current
          const currentIndex = pressIndex
          if (prevIndex == currentIndex) {
            newList = []
          } else if (currentIndex > prevIndex) {
            newList = currentList.slice(prevIndex, currentIndex + 1)
          } else {
            newList = currentList.slice(currentIndex, prevIndex + 1)
            newList.reverse()
          }
        } else {
          newList = [item]
          prevSelectIndexRef.current = pressIndex
        }
      }
      handleUpdateSelectedList(newList)
    }

    const handlePress = (item: LX.Music.MusicInfoOnline, index: number) => {
      requestAnimationFrame(() => {
        if (checkHomePagerIdle && !global.lx.homePagerIdle) return
        if (isMultiSelectModeRef.current) {
          handleSelect(item, index)
        } else {
          if ((forcePlayList || settingState.setting['list.isClickPlayList']) && onPlayList != null) {
            onPlayList(index)
          } else {
            handlePlay(currentList[index])
          }
        }
      })
    }

    const handleLongPress = (item: LX.Music.MusicInfoOnline, index: number) => {
      if (isMultiSelectModeRef.current) return
      // 车机友好: 长按直接弹快捷菜单(与更多按钮同菜单), 屏幕居中显示
      const { width, height } = Dimensions.get('window')
      onShowMenu(item, index, {
        x: Math.round(width / 2),
        y: Math.round(height / 2),
        w: 0,
        h: 0,
      })
    }

    const handleLoadMore = () => {
      if (status != 'idle') return
      onLoadMore()
    }

    const renderItem: FlatListType['renderItem'] = ({ item, index }) => {
      if (customRenderItem) {
        const row = customRenderItem({
          item,
          index,
          onPress: handlePress,
          onLongPress: handleLongPress,
          onShowMenu,
          selectedList,
          playingId,
        })
        return rowInfo.rowNum ? <View style={{ width: rowInfo.rowWidth }}>{row}</View> : row
      }
      return (
        <ListItem
          item={item}
          index={index}
          listId={listId}
          showSource={showSource}
          onPress={handlePress}
          onLongPress={handleLongPress}
          onShowMenu={onShowMenu}
          selectedList={selectedList}
          playingId={playingId}
          rowInfo={rowInfo}
          isShowAlbumName={isShowAlbumName}
          isShowInterval={isShowInterval}
        />
      )
    }
    const getkey: FlatListType['keyExtractor'] = (item) => (item as any).playHistoryId ?? item.id
    const getItemLayout: FlatListType['getItemLayout'] = (data, index) => {
      return { length: ITEM_HEIGHT, offset: ITEM_HEIGHT * index, index }
    }

    const refreshControl = useMemo(
      () => (
        <RefreshControl
          colors={[theme['c-primary']]}
          refreshing={status == 'refreshing'}
          onRefresh={onRefresh}
        />
      ),
      [status, onRefresh, theme],
    )

    const footerComponent = useMemo(() => {
      if (ListFooterComponent) return ListFooterComponent
      let label: FooterLabel
      switch (status) {
        case 'refreshing':
          return null
        case 'loading':
          label = 'list_loading'
          break
        case 'end':
          label = 'list_end'
          break
        case 'error':
          label = 'list_error'
          break
        case 'idle':
          label = null
          break
      }
      return (
        <View
          style={{ width: '100%', paddingBottom: visibleMultiSelect ? MULTI_SELECT_BAR_HEIGHT : 0 }}
        >
          <Footer label={label} onLoadMore={onLoadMore} />
        </View>
      )
    }, [onLoadMore, status, visibleMultiSelect, ListFooterComponent])

    const handleScrollBeginDrag = () => {
      if (listId !== 'search') Keyboard.dismiss()
    }

    if (Platform.OS === 'android' && !ListHeaderComponent && !ListFooterComponent) return <NativeSongList ref={flatListRef}
      listId={listId} items={currentList} selected={selectedList} playingId={playingId} status={status}
      showSource={showSource} showAlbum={isShowAlbumName} showDuration={isShowInterval} favoriteMode={customRenderItem ? 'local' : 'platform'}
      bottom={visibleMultiSelect ? MULTI_SELECT_BAR_HEIGHT : 12} onPress={handlePress} onLongPress={handleLongPress} onMenu={onShowMenu}
      onRefresh={onRefresh} onLoadMore={onLoadMore} onScrollBeginDrag={handleScrollBeginDrag} />

    if (status == 'loading' && currentList.length == 0) {
      return (
        <View style={{ flex: 1 }}>
          <ListRowSkeleton rows={10} />
        </View>
      )
    }

    return (
      <FlatList
        key={rowInfo.rowNum ?? 1}
        ref={view => { flatListRef.current = view }}
        onLayout={event => { setListWidth(Math.round(event.nativeEvent.layout.width)) }}
        style={styles.list}
        data={currentList}
        numColumns={rowInfo.rowNum}
        horizontal={false}
        maxToRenderPerBatch={6}
        // updateCellsBatchingPeriod={80}
        windowSize={10}
        removeClippedSubviews={true}
        initialNumToRender={12}
        renderItem={renderItem}
        keyExtractor={getkey}
        getItemLayout={getItemLayout}
        onScrollBeginDrag={handleScrollBeginDrag}
        // onRefresh={onRefresh}
        // refreshing={refreshing}
        onEndReachedThreshold={0.5}
        onEndReached={handleLoadMore}
        progressViewOffset={progressViewOffset}
        ListHeaderComponent={ListHeaderComponent}
        refreshControl={refreshControl}
        ListFooterComponent={footerComponent}
      />
    )
  },
)

type FooterLabel = 'list_loading' | 'list_end' | 'list_error' | null
const Footer = ({ label, onLoadMore }: { label: FooterLabel, onLoadMore: () => void }) => {
  const theme = useTheme()
  const t = useI18n()
  const handlePress = () => {
    if (label != 'list_error') return
    onLoadMore()
  }
  return label ? (
    <View>
      <Text onPress={handlePress} style={styles.footer} color={theme['c-font-label']}>
        {t(label)}
      </Text>
    </View>
  ) : null
}
const styles = createStyle({
  container: {
    flex: 1,
  },
  list: {
    flexGrow: 1,
    flexShrink: 1,
  },
  footer: {
    textAlign: 'center',
    padding: 10,
  },
})

export default List
