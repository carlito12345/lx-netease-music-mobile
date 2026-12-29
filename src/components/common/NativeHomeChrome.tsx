import { useEffect, useRef } from 'react'
import { NativeEventEmitter, NativeModules, requireNativeComponent, type StyleProp, type ViewStyle } from 'react-native'
import { useNativePalette } from './NativeGallery'

const events = NativeModules.NativeImmersiveLyrics ? new NativeEventEmitter(NativeModules.NativeImmersiveLyrics) : null
const Chrome = requireNativeComponent<{ configuration: string, style?: StyleProp<ViewStyle> }>('LXNativeHomeChrome')
let serial = 0
type Button = { id: string, label: string, icon: string, showLabel?: boolean, selected?: boolean, disabled?: boolean, onPress: () => void }

/** 页面沿用已有业务回调，工具栏与胶囊播放器的触摸交给 Android。 */
export default function NativeHomeChrome({ mode = 'toolbar', buttons, onPress, onLongPress, style, ...content }: {
  mode?: 'toolbar' | 'mini', buttons: Button[], title?: string, detail?: string, artwork?: string, icon?: string,
  coverSize?: number, minimal?: boolean, position?: number, duration?: number, showProgress?: boolean,
  playerPreview?: { appearance: Record<string, unknown>, details: Record<string, unknown> },
  titleSize?: number, onPress?: () => void, onLongPress?: () => void, style?: StyleProp<ViewStyle>,
}) {
  const theme = useNativePalette(), request = useRef(''), actions = useRef(new Map<string, () => void>())
  if (!request.current) request.current = `chrome-${++serial}`
  actions.current = new Map(buttons.map(button => [button.id, button.onPress]))
  if (onPress) actions.current.set('body', onPress)
  if (onLongPress) actions.current.set('long', onLongPress)
  useEffect(() => {
    const subscription = events?.addListener('lxNativeImmersiveAction', (event: { action: string, value: string }) => {
      if (event.action !== 'homeChromeAction') return
      const value = JSON.parse(event.value)
      if (value.request === request.current) actions.current.get(value.id)?.()
    })
    return () => { subscription?.remove() }
  }, [])
  const artwork = content.artwork?.startsWith('/') ? 'file://' + content.artwork : content.artwork
  return <Chrome configuration={JSON.stringify({ ...content, artwork, request: request.current, mode, theme, body: !!onPress, long: !!onLongPress,
    buttons: buttons.map(({ onPress: _, ...button }) => button) })} style={style} />
}
