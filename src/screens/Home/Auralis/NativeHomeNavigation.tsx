import { useEffect, useRef } from 'react'
import { NativeEventEmitter, NativeModules, Platform, requireNativeComponent, useWindowDimensions, type ViewProps } from 'react-native'
import { useNativePalette } from '@/components/common/NativeGallery'
import { useAuralis } from '@/theme/auralis'
import { setNavActiveId } from '@/core/common'
import type { NAV_ID_Type } from '@/config/constant'

const Navigation = Platform.OS === 'android' ? requireNativeComponent<ViewProps & { configuration: string }>('LXNativeHomeNavigation') : null
const events = NativeModules.NativeImmersiveLyrics ? new NativeEventEmitter(NativeModules.NativeImmersiveLyrics) : null
let serial = 0
export default function NativeHomeNavigation({ active, tabs, rail, short, spread, width, style }: {
  active: NAV_ID_Type, tabs: readonly { id: string, title: string, icon?: string }[], rail?: boolean, short?: boolean,
  spread?: boolean, width?: number | '100%', style?: ViewProps['style'],
}) {
  const palette = useNativePalette(), c = useAuralis(), request = useRef('')
  if (!request.current) request.current = `navigation-${++serial}`
  const { fontScale } = useWindowDimensions()
  const glassPadding = c.material === 'liquid-glass' ? 24 : c.material === 'frosted-glass' ? 12 : 0
  useEffect(() => {
    const subscription = events?.addListener('lxNativeImmersiveAction', (event: { action: string, value: string }) => {
      if (event.action !== 'homeNavigate') return
      const value = JSON.parse(event.value)
      if (value.request === request.current) setNavActiveId(value.id as NAV_ID_Type)
    })
    return () => { subscription?.remove() }
  }, [])
  const layout: ViewProps['style'] = spread ? undefined : rail
    ? { width: 104, height: '100%' }
    : { width: width ?? '100%', height: Math.max(64, Math.ceil(32 * fontScale + 16)) + glassPadding, flexShrink: 1, overflow: 'visible' }
  return Navigation ? <Navigation configuration={JSON.stringify({ request: request.current, active, tabs, rail, short, spread, theme: { ...palette, radius: c.radius } })}
    style={[layout, style]} /> : null
}
