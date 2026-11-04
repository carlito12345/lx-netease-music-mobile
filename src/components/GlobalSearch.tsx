import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import BubbleSearch, { type BubbleSearchType } from '@/components/BubbleSearch'
import { createStyle } from '@/utils/tools'
import { useNavActiveId } from '@/store/common/hook'
import { useGlobalSearchSuggestions } from './GlobalSearchSuggestions'

const GlobalSearch = () => {
  const [text, setText] = useState('')
  const [focused, setFocused] = useState(false)
  const inputRef = useRef<BubbleSearchType>(null)
  const anchorRef = useRef<View>(null)
  const navId = useNavActiveId()
  const { show, hide } = useGlobalSearchSuggestions()

  const dismiss = useCallback(() => {
    setFocused(false)
    inputRef.current?.blur()
    hide()
  }, [hide])

  const handleSearch = useCallback((value: string) => {
    const searchText = value.trim()
    if (!searchText) return

    dismiss()
    setText('')
    global.app_event.triggerSearch(searchText)
  }, [dismiss])

  useEffect(() => {
    if (focused && anchorRef.current) show({ text, anchor: anchorRef.current, onSelect: handleSearch, onDismiss: dismiss })
    else hide()
    return hide
  }, [text, focused, show, hide, handleSearch, dismiss])

  useEffect(() => { dismiss() }, [navId, dismiss])

  return (
    <View ref={anchorRef} collapsable={false} style={styles.container} onLayout={() => {
      if (focused && anchorRef.current) show({ text, anchor: anchorRef.current, onSelect: handleSearch, onDismiss: dismiss })
    }}>
      <BubbleSearch
        ref={inputRef}
        placeholder="搜索..."
        value={text}
        onChangeText={setText}
        onFocus={() => setFocused(true)}
        onBlur={dismiss}
        onSubmit={handleSearch}
        height={32}
      />
    </View>
  )
}

const styles = createStyle({
  container: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingRight: 10,
    maxWidth: 220, // 限制最大宽度
  },
})

export default memo(GlobalSearch)
