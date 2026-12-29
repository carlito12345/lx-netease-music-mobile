import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Animated, Easing, PanResponder, Platform, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native'
import { useAuralis } from '@/theme/auralis'
import { useWindowSize } from '@/utils/hooks'
import { useSettingValue } from '@/store/setting/hook'
import useInterfaceMotion from '@/components/common/useInterfaceMotion'
import NativeBrowse from '@/components/common/NativeBrowse'
import OptionRow from './OptionRow'

const pages = {
  sources: { title: '账号与音源', detail: '平台登录、导入与切换音源', icon: 'library-music' },
  playback: { title: '播放与音质', detail: '音频输出、均衡器、续播', icon: 'equalizer' },
  display: { title: '主题与显示', detail: '外观、扩展中心、屏幕', icon: 'palette' },
  motion: { title: '动效与质感', detail: '返回预览、动效、玻璃模糊', icon: 'auto-awesome' },
  lyrics: { title: '歌词与沉浸', detail: '歌词样式、全屏与屏保', icon: 'lyrics' },
  storage: { title: '下载与备份', detail: '缓存、下载目录、数据同步', icon: 'folder' },
  app: { title: '应用与关于', detail: '权限、诊断、更新', icon: 'settings' },
} as const

export type SettingsCategory = keyof typeof pages
export type SettingsRoute = {
  category: SettingsCategory | null
  onCategory: (category: SettingsCategory | null) => void
}

export const settingsTitle = (category: SettingsCategory | null) => category ? pages[category].title : '设置'

function SettingsIndex({ onCategory }: Pick<SettingsRoute, 'onCategory'>) {
  const c = useAuralis()
  const { width } = useWindowSize()
  const { fontScale } = useWindowDimensions()
  const wide = width >= 670 * Math.max(1, fontScale)
  const items = (Object.keys(pages) as SettingsCategory[]).map(key => ({
    key, ...pages[key], onPress: () => { onCategory(key) },
  }))
  if (Platform.OS === 'android') return <NativeBrowse scene="settings-index" gutter={20} bottom={c.miniClearance}
    style={s.nativeIndex} sections={[{ key: 'categories', kind: 'options', columns: wide ? 2 : 1, items }]} />
  return <ScrollView contentContainerStyle={[s.index, wide && s.columns, { paddingBottom: c.miniClearance }]}>
    {items.map(item => <OptionRow key={item.key} label={item.title} detail={item.detail} icon={item.icon}
      onPress={item.onPress} style={wide ? s.column : undefined} />)}
  </ScrollView>
}

/** Keep the category list mounted so a cancelled return gesture also keeps its scroll position. */
export default function SettingsNavigation({ category, onCategory, children }: SettingsRoute & {
  children: (category: SettingsCategory) => ReactNode
}) {
  const { width, height } = useWindowSize()
  const motion = useInterfaceMotion()
  const continuous = useSettingValue('ui.continuousMotion')
  const predictive = useSettingValue('ui.returnPreview')
  const [shown, setShown] = useState(category)
  const [slidingBack, setSlidingBack] = useState(false)
  const [pane, setPane] = useState<{ width: number, height: number } | null>(null)
  const [progress] = useState(() => new Animated.Value(category ? 1 : 0))
  const ready = useRef(!!category)

  useLayoutEffect(() => {
    progress.stopAnimation()
    ready.current = false
    if (category) {
      setShown(category)
      setSlidingBack(false)
      progress.setValue(motion ? 0 : 1)
    }
    const finish = () => {
      ready.current = !!category
      if (!category) { setShown(null); setSlidingBack(false) }
    }
    if (!motion) {
      progress.setValue(category ? 1 : 0)
      finish()
      return
    }
    const transition = Animated.timing(progress, {
      toValue: category ? 1 : 0, duration: category ? 220 : 170,
      easing: Easing.out(Easing.cubic), useNativeDriver: true,
    })
    transition.start(({ finished }) => { if (finished) finish() })
    return () => { transition.stop() }
  }, [category, motion, progress])

  const distance = Math.max(1, pane?.width ?? width)
  const canPreview = motion && predictive && !!category
  const action = useRef({ distance, canPreview, onCategory })
  action.current = { distance, canPreview, onCategory }
  const gesture = useMemo(() => {
    const cancelPreview = () => {
      Animated.spring(progress, { toValue: 1, stiffness: 340, damping: 32, mass: 0.85, useNativeDriver: true })
        .start(({ finished }) => { if (finished) setSlidingBack(false) })
    }
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, { dx, dy }) => action.current.canPreview && ready.current && dx > 20 && dx > 1.9 * Math.abs(dy),
      onPanResponderGrant: () => { progress.stopAnimation(); setSlidingBack(true) },
      onPanResponderMove: (_, { dx }) => { progress.setValue(1 - Math.min(1, Math.max(0, dx / action.current.distance))) },
      onPanResponderRelease: (_, { dx, vx }) => {
        if (dx >= Math.min(180, action.current.distance * 0.3) || (dx >= 42 && vx >= 0.55)) action.current.onCategory(null)
        else cancelPreview()
      },
      onPanResponderTerminate: cancelPreview,
    })
  }, [progress])
  const horizontal = continuous || slidingBack
  const extent = horizontal ? distance : Math.max(1, pane?.height ?? height)
  const translate = (outputRange: [number, number]) => progress.interpolate({ inputRange: [0, 1], outputRange, extrapolate: 'clamp' })
  const slide = translate([extent, 0])
  const outline = translate([0, -extent])
  // Clip the underlying rows at the moving edge. The wallpaper is drawn once behind both pages.
  const inside = translate([0, extent * (horizontal && continuous ? 0.84 : 1)])
  const retreat = translate([1, horizontal ? 1 : 0.97])
  return <View style={s.viewport} onLayout={event => {
    const { width, height } = event.nativeEvent.layout
    setPane(current => current?.width === width && current.height === height ? current : { width, height })
  }}>
    <Animated.View collapsable={false} pointerEvents={shown ? 'none' : 'auto'} importantForAccessibility={shown ? 'no-hide-descendants' : 'auto'}
      style={[StyleSheet.absoluteFill, s.viewport, { transform: horizontal ? [{ translateX: outline }] : [{ translateY: outline }] }]}>
      <Animated.View style={[StyleSheet.absoluteFill, { transform: horizontal ? [{ translateX: inside }]
        : [{ translateY: inside }, { scale: retreat }] }]}>
        <SettingsIndex onCategory={onCategory} />
      </Animated.View>
    </Animated.View>
    {shown && <Animated.View pointerEvents={category ? 'auto' : 'none'} {...(canPreview ? gesture.panHandlers : {})} style={[StyleSheet.absoluteFill, {
      transform: horizontal ? [{ translateX: slide }] : [{ translateY: slide }],
    }]}>{children(shown)}</Animated.View>}
  </View>
}

const s = StyleSheet.create({
  viewport: { flex: 1, overflow: 'hidden' },
  index: { paddingTop: 12, paddingHorizontal: 20, gap: 8, width: '100%', maxWidth: 1000, alignSelf: 'center' },
  nativeIndex: { marginTop: 12, width: '100%', maxWidth: 1000, alignSelf: 'center' },
  columns: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  column: { width: '49%' },
})
