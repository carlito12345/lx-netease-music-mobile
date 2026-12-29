import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { Image, NativeEventEmitter, NativeModules, requireNativeComponent, type StyleProp, type ViewStyle } from 'react-native'
import { useNativePalette } from './NativeGallery'

const Browse = requireNativeComponent<{ configuration: string, content: string, scrollTarget: number, style?: StyleProp<ViewStyle> }>('LXNativeBrowse')
const events = NativeModules.NativeImmersiveLyrics ? new NativeEventEmitter(NativeModules.NativeImmersiveLyrics) : null
let serial = 0
export type NativeBrowseItem = {
  key: string, title: string, detail?: string, icon?: string, image?: string | number | null, endIcon?: string,
  selected?: boolean, disabled?: boolean, loading?: boolean, secondaryLabel?: string, secondaryIcon?: string,
  secondaryDisabled?: boolean, secondaryLoading?: boolean, secondaryText?: string, secondaryAccent?: boolean, imageHeight?: number, detailLines?: number, progress?: number,
  onPress?: () => void, onSecondary?: () => void, onLongPress?: () => void,
}
export type NativeBrowseSection = {
  key: string, title?: string, detail?: string, kind?: 'rows' | 'options' | 'tiles' | 'covers' | 'shelf' | 'chips' | 'filters' | 'shortcuts' | 'wall' | 'status' | 'plugins',
  items?: NativeBrowseItem[], columns?: number, actionLabel?: string, actionText?: string, actionIcon?: string, onAction?: () => void,
  onSelect?: (index: number) => void, selected?: number, motion?: boolean, loading?: boolean,
  actionDisabled?: boolean,
}
export interface NativeBrowseHandle { scrollToStart: () => void }
type Props = { sections: readonly (NativeBrowseSection | false | null | undefined)[], scene?: string, bottom?: number, gutter?: number, style?: StyleProp<ViewStyle>, refreshing?: boolean, onRefresh?: () => void, onLoadMore?: () => void }
export const nativeImage = (image?: string | number | null) => typeof image === 'number' ? Image.resolveAssetSource(image).uri : image?.startsWith('/') ? 'file://' + image : image ?? ''

/** 既有业务给出数据和动作，Kotlin 持有布局、滚动和封面交互。 */
export default forwardRef<NativeBrowseHandle, Props>(function NativeBrowse({ sections, scene = '', bottom = 16, gutter = 22, style, refreshing, onRefresh, onLoadMore }, ref) {
  const theme = useNativePalette(), request = useRef(''), actions = useRef(new Map<string, () => void>())
  const selections = useRef(new Map<string, (index: number) => void>()), callbacks = useRef({ onRefresh, onLoadMore })
  const target = useRef(0), view = useRef<React.ElementRef<typeof Browse>>(null)
  if (!request.current) request.current = `browse-${++serial}`
  callbacks.current = { onRefresh, onLoadMore }
  const nextActions = new Map<string, () => void>(), nextSelections = new Map<string, (index: number) => void>()
  const content = JSON.stringify(sections.filter(Boolean).map(section => {
    const { onAction, onSelect, items, ...data } = section as NativeBrowseSection
    const actionKey = `${data.key}/header`
    if (onAction) nextActions.set(actionKey, onAction)
    if (onSelect) nextSelections.set(data.key, onSelect)
    return { ...data, actionKey, items: (items ?? []).map(item => {
      const { onPress, onSecondary, onLongPress, image, ...row } = item
      const key = `${data.key}/item/${row.key}`
      if (onPress) nextActions.set(key, onPress)
      if (onSecondary) nextActions.set(key + '/secondary', onSecondary)
      if (onLongPress) nextActions.set(key + '/long', onLongPress)
      return { ...row, image: nativeImage(image), actionKey: key, press: !!onPress, secondary: !!onSecondary, longPress: !!onLongPress }
    }) }
  }))
  actions.current = nextActions; selections.current = nextSelections
  useEffect(() => {
    const subscription = events?.addListener('lxNativeImmersiveAction', (event: { action: string, value: string }) => {
      if (event.action !== 'browseAction') return
      const value = JSON.parse(event.value)
      if (value.request !== request.current) return
      if (value.action === 'refresh') callbacks.current.onRefresh?.()
      else if (value.action === 'more') callbacks.current.onLoadMore?.()
      else if (value.action === 'select') selections.current.get(value.key)?.(value.index)
      else actions.current.get(value.key)?.()
    })
    return () => { subscription?.remove() }
  }, [])
  useImperativeHandle(ref, () => ({ scrollToStart: () => { view.current?.setNativeProps({ scrollTarget: ++target.current }) } }), [])
  return <Browse ref={view} content={content} configuration={JSON.stringify({ request: request.current, theme, scene, bottom, gutter, refreshing: !!refreshing, refresh: !!onRefresh, more: !!onLoadMore })}
    scrollTarget={0} style={[{ flex: 1, minHeight: 0 }, style]} />
})
