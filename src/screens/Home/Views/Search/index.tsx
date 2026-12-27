import { useRef, useEffect, useState, useCallback } from 'react'
import { type LayoutChangeEvent, View, BackHandler, Text } from 'react-native'
import HeaderBar, { type HeaderBarProps, type HeaderBarType } from './HeaderBar'
import searchState, { type SearchType } from '@/store/search/state'
import commonState from '@/store/common/state'
import searchMusicState from '@/store/search/music/state'
import searchSonglistState, { type ListInfoItem } from '@/store/search/songlist/state'
import { getSearchSetting, saveSearchSetting } from '@/utils/data'
import { createStyle } from '@/utils/tools'
import TipList, { type TipListType } from './TipList'
import List, { type ListType } from './List'
import { addHistoryWord, setSearchText as setSearchState } from '@/core/search/search'
import SonglistDetail from '../../../SonglistDetail'
import {COMPONENT_IDS} from "@/config/constant.ts"

import QishuiBrowse from '../../Auralis/QishuiBrowse'
import QingMusicSources from '../../Auralis/QingMusicSources'
import { Choice } from '../../Auralis/Primitives'
import { useSettingValue } from '@/store/setting/hook'
import { isMusicSourceEnabled } from '@/core/music/sourceAvailability'
import { useAuralis } from '@/theme/auralis'

interface SearchInfo {
  temp_source: LX.OnlineSource
  source: LX.OnlineSource | 'all'
  searchType: 'music' | 'songlist' | 'singer' | 'album'
}

export default () => {
  const theme = useAuralis()
  const disabledSources = useSettingValue('common.disabledMusicSources')
  const qishuiEnabled = isMusicSourceEnabled('qishui', disabledSources)
  const headerBarRef = useRef<HeaderBarType>(null)
  const searchTipListRef = useRef<TipListType>(null)
  const listRef = useRef<ListType>(null)
  const layoutHeightRef = useRef<number>(0)
  const searchInfo = useRef<SearchInfo>({ temp_source: 'kw', source: 'kw', searchType: 'music' })
  const timeoutRef = useRef<NodeJS.Timeout | null>(null)
  const [selectedList, setSelectedList] = useState<ListInfoItem | null>(null)
  const [qishui, setQishui] = useState(false)
  const [qingMusicOpen, setQingMusicOpen] = useState(false)
  const [hasSearchSource, setHasSearchSource] = useState(true)
  const [qishuiKeyword, setQishuiKeyword] = useState(searchState.searchText)
  const qishuiRef = useRef(false)
  const selectedListRef = useRef(selectedList)
  const hasOpenedDetailRef = useRef(false)
  selectedListRef.current = selectedList

  const [headerKey, setHeaderKey] = useState(Date.now())

  useEffect(() => {
    const onBackPress = () => {
      if (selectedListRef.current) {
        // 获取状态管理中记录的最后一个（即最顶层）屏幕信息
        const lastScreen = commonState.componentIds[commonState.componentIds.length - 1]

        // 如果最顶层的屏幕不是 Home 屏幕，则意味着有其他屏幕（如歌手详情页）被 push 到栈顶
        // 此时不应处理返回事件，应交由 react-native-navigation 默认处理（即 pop 顶层屏幕）
        if (lastScreen && lastScreen.name !== COMPONENT_IDS.home) {
          return false
        }

        // 否则，处理返回事件，关闭当前的歌单详情浮层
        setSelectedList(null)
        return true // 消费事件，防止退出应用
      }
      return false
    }

    const subscription = BackHandler.addEventListener('hardwareBackPress', onBackPress)

    return () => subscription.remove()
  }, [])

  useEffect(() => {
    if (selectedList) {
      hasOpenedDetailRef.current = true
      return
    }
    if (!hasOpenedDetailRef.current) return
    hasOpenedDetailRef.current = false
    setHeaderKey(Date.now())
  }, [selectedList])

  const handleSearch: HeaderBarProps['onSearch'] = useCallback((text) => {
    handleHideTipList()
    setSelectedList(null)
    setSearchState(text) // 更新全局状态
    if (qishuiRef.current) setQishuiKeyword(text)
    else searchTipListRef.current?.search(text, layoutHeightRef.current)
    headerBarRef.current?.setText(text)
    headerBarRef.current?.blur()
    void addHistoryWord(text)
    listRef.current?.loadList(text, searchInfo.current.source, searchInfo.current.searchType)
  }, [])

  useEffect(() => {
    let active = true
    const updateSources = (type: SearchType, preferred: SearchInfo['source']) => {
      const supported = type === 'songlist' ? searchSonglistState.sources
        : type === 'music' ? searchMusicState.sources : ['wy'] as const
      const sources = supported.filter(id => id !== 'all' && isMusicSourceEnabled(id, disabledSources))
      const selectable = sources.length && supported.some(id => id === 'all') ? [...sources, 'all' as const] : sources
      const allowQishui = qishuiEnabled && (type === 'music' || type === 'songlist')
      const choices = allowQishui ? [...selectable, 'qishui' as const] : selectable
      setHasSearchSource(choices.length > 0)
      const next = selectable.find(id => id === preferred) ?? selectable[0] ?? 'all'
      const useQishui = allowQishui && (qishuiRef.current || !selectable.length)
      searchInfo.current.source = next
      qishuiRef.current = useQishui
      setQishui(useQishui)
      if (useQishui) setQishuiKeyword(searchState.searchText)
      headerBarRef.current?.setSourceList(choices, useQishui ? 'qishui' : next)
      if (!useQishui && selectable.length) requestAnimationFrame(() => {
        if (active && !qishuiRef.current && searchInfo.current.source === next && searchInfo.current.searchType === type) {
          listRef.current?.loadList(searchState.searchText, next, type)
        }
      })
    }
    void getSearchSetting().then((info) => {
      if (!active) return
      searchInfo.current.temp_source = info.temp_source
      searchInfo.current.searchType = info.type
      headerBarRef.current?.setText(searchState.searchText)
      updateSources(info.type, info.source)
    })

    const handleTypeChange = (type: SearchType) => {
      setSelectedList(null)
      searchInfo.current.searchType = type
      void saveSearchSetting({ type })
      updateSources(type, searchInfo.current.source)
    }
    global.app_event.on('searchTypeChanged', handleTypeChange)

    return () => {
      active = false
      global.app_event.off('searchTypeChanged', handleTypeChange)
    }
  }, [headerKey, disabledSources, qishuiEnabled])

  useEffect(() => {
    const handleNavChange = (id: string) => {
      if (id === 'nav_search' && searchState.searchText) {
        headerBarRef.current?.setText(searchState.searchText)
        listRef.current?.loadList(searchState.searchText, searchInfo.current.source, searchInfo.current.searchType)
      }
    }
    global.state_event.on('navActiveIdUpdated', handleNavChange)
    return () => {
      global.state_event.off('navActiveIdUpdated', handleNavChange)
    }
  }, [])

  useEffect(() => {
    const onSearch = (text: string) => {
      if (text.trim()) handleSearch(text.trim())
    }
    global.app_event.on('triggerSearch', onSearch)
    return () => { global.app_event.off('triggerSearch', onSearch) }
  }, [handleSearch])

  const handleLayout = (e: LayoutChangeEvent) => {
    layoutHeightRef.current = e.nativeEvent.layout.height
  }
  const handleSourceChange: HeaderBarProps['onSourceChange'] = (source) => {
    setSelectedList(null)
    if (source === 'qishui') {
      qishuiRef.current = true
      setQishuiKeyword(searchState.searchText)
      setQishui(true)
      return
    }
    searchInfo.current.source = source
    void saveSearchSetting({ source })
    if (qishuiRef.current) {
      qishuiRef.current = false
      setQishui(false)
    } else if (searchState.searchText) {
      listRef.current?.loadList(searchState.searchText, source, searchInfo.current.searchType)
    }
  }

  useEffect(() => {
    if (!qishui && searchState.searchText) {
      listRef.current?.loadList(searchState.searchText, searchInfo.current.source, searchInfo.current.searchType)
    }
  }, [qishui])

  const handleTipSearch: HeaderBarProps['onTipSearch'] = (text) => {
    setTimeout(() => {
      searchTipListRef.current?.search(text, layoutHeightRef.current)
    }, 500)
  }
  const handleHideTipList = () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current)
      timeoutRef.current = null
    }
    searchTipListRef.current?.hide()
  }
  const handleShowTipList: HeaderBarProps['onShowTipList'] = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    timeoutRef.current = setTimeout(() => {
      searchTipListRef.current?.show(layoutHeightRef.current)
    }, 500)
  }

  const handleOpenDetail = useCallback((item: ListInfoItem) => {
    setSelectedList(item)
  }, [])

  return (
    <View style={styles.container}>
      { !selectedList && (
        <HeaderBar
          key={headerKey}
          ref={headerBarRef}
          onSourceChange={handleSourceChange}
          onTipSearch={handleTipSearch}
          onSearch={handleSearch}
          onHideTipList={handleHideTipList}
          onShowTipList={handleShowTipList}
        />
      )}
      {!selectedList && <Choice label="青听音源" onPress={() => { setQingMusicOpen(true) }} />}
      {qingMusicOpen && <QingMusicSources initialQuery={searchState.searchText} onClose={() => { setQingMusicOpen(false) }} />}
      <View style={styles.content} onLayout={handleLayout}>
        { selectedList
          ? <SonglistDetail
            componentId={commonState.componentIds.find(c => c.name === COMPONENT_IDS.home)?.id}
            info={selectedList} onBack={() => setSelectedList(null)}
          />
          : !hasSearchSource
            ? <Text style={{ color: theme.muted, padding: 20 }}>请在「我的 → 音乐库 → 添加音源」启用音乐平台。</Text>
            : qishui ? <QishuiBrowse keyword={qishuiKeyword} /> : (
            <>
              <TipList ref={searchTipListRef} onSearch={handleSearch} />
              <List key={disabledSources} ref={listRef} onSearch={handleSearch} onOpenDetail={handleOpenDetail} />
            </>
          )
        }
      </View>
    </View>
  )
}


const styles = createStyle({
  container: {
    width: '100%',
    flex: 1,
  },
  content: {
    flex: 1,
  },
})
