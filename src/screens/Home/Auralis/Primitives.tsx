import { useEffect, type ReactNode } from 'react'
import { KeyboardAvoidingView, PanResponder, Platform, ScrollView, StyleSheet, Text, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native'
import Animated, { cancelAnimation, runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated'
import Pressable from '@/components/common/MotionPressable'
import MotionModal from '@/components/common/MotionModal'
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg'
import { useAuralis, usesGlassSurface } from '@/theme/auralis'
import { musicType } from '@/theme/musicTypography'
import PlayerGlyph from '@/components/common/PlayerGlyph'
import OverlayHeader, { overlayScrim } from '@/components/common/OverlayHeader'
import DownloadBoard from '@/plugins/features/DownloadBoard'
import useInterfaceMotion from '@/components/common/useInterfaceMotion'
import LiquidSurface from '@/components/common/LiquidSurface'

export const Glyph = ({ name, size = 24, color }: { name: string, size?: number, color?: string }) => {
  const c = useAuralis()
  return <PlayerGlyph name={name} size={size} color={color ?? c.text} />
}

export const GradientFill = ({ from, to, radial }: { from: string, to: string, radial?: boolean }) => <View pointerEvents="none" style={StyleSheet.absoluteFill}>
  <Svg width="100%" height="100%">
    <Defs>{radial
      ? <RadialGradient id="accent" cx="50%" cy="50%" rx="50%" ry="50%">
        <Stop offset="0" stopColor={from} />
        <Stop offset="0.55" stopColor={from} stopOpacity={0.48} />
        <Stop offset="1" stopColor={to} />
      </RadialGradient>
      : <LinearGradient id="accent" x1="0%" x2="100%" y1="15%" y2="85%">
        <Stop offset="0" stopColor={from} /><Stop offset="1" stopColor={to} />
      </LinearGradient>}
    </Defs>
    <Rect width="100%" height="100%" fill="url(#accent)" />
  </Svg>
</View>

type ActionProps = {
  label: string, icon: string, onPress: () => void, disabled?: boolean, style?: StyleProp<ViewStyle>, accent?: boolean, iconSize?: number,
}

export const Action = ({ label, icon, onPress, disabled, style, accent = false, iconSize = 24, glyph: Icon = Glyph }: ActionProps & { glyph?: typeof PlayerGlyph }) => {
  const c = useAuralis()
  return <Pressable feedback="opacity" pointerEvents="box-only" hitSlop={8} pressRetentionOffset={24} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={[s.action, { borderRadius: 26, backgroundColor: accent ? c.gold : 'transparent', borderColor: 'transparent', opacity: disabled ? 0.35 : 1 }, style]}>
    <Icon name={icon} size={iconSize} color={accent ? c.onGold : c.text} />
  </Pressable>
}

export const PlayerAction = (props: ActionProps) => <Action {...props} glyph={PlayerGlyph} />

export const Section = ({ title, action, onPress, style }: { title: string, action?: string, onPress?: () => void, style?: StyleProp<ViewStyle> }) => {
  const c = useAuralis()
  return <View style={[s.section, style]}>
    <Text accessibilityRole="header" style={[musicType.section, { flexShrink: 1, color: c.text }]}>{title}</Text>
    {action && <Pressable accessibilityRole="button" onPress={onPress} style={s.sectionAction}>
      <Text style={[musicType.label, { color: c.muted }]}>{action}</Text><Glyph name="chevron-right" size={20} color={c.muted} />
    </Pressable>}
  </View>
}

type SheetProps = {
  visible: boolean, title: string, onClose: () => void, children: ReactNode, wide?: boolean, listHeight?: number, closeLabel?: string, bottom?: boolean,
}
export const Sheet = (props: SheetProps) => Platform.OS === 'android' && !props.visible ? null : <SheetSurface {...props} />
const SheetSurface = ({ visible, title, onClose, children, wide, listHeight, closeLabel, bottom }: SheetProps) => {
  const c = useAuralis(), window = useWindowDimensions(), motion = useInterfaceMotion()
  const compact = window.width < 700, fromBottom = bottom || compact
  const offset = useSharedValue(0), start = useSharedValue(0)
  useEffect(() => { if (visible) { cancelAnimation(offset); offset.value = 0 } }, [visible, offset])
  const gesture = PanResponder.create({
    onMoveShouldSetPanResponder: (_, event) => fromBottom && Math.abs(event.dy) > 4 && Math.abs(event.dy) > Math.abs(event.dx),
    onPanResponderGrant: () => { cancelAnimation(offset); start.value = offset.value },
    onPanResponderMove: (_, event) => {
      const position = start.value + event.dy
      offset.value = position < 0 ? -Math.min(12, Math.sqrt(-position) * 1.5) : position
    },
    onPanResponderRelease: (_, event) => {
      if (offset.value > Math.min(160, window.height * .18) || event.vy > .85) offset.value = withTiming(window.height, { duration: motion ? 180 : 0 }, done => { if (done) runOnJS(onClose)() })
      else offset.value = motion ? withSpring(0, { stiffness: 300, damping: 31, velocity: event.vy * 1000, overshootClamping: true }) : 0
    },
    onPanResponderTerminate: () => { offset.value = motion ? withSpring(0, { stiffness: 300, damping: 31 }) : 0 },
  })
  const dragStyle = useAnimatedStyle(() => ({ transform: [{ translateY: offset.value }] }))
  return <MotionModal visible={visible} origin={fromBottom ? 'bottom' : 'center'} scrimColor={overlayScrim} onRequestClose={onClose}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[s.scrim, fromBottom && s.bottomScrim]}>
      <Pressable accessibilityLabel="关闭弹窗" accessibilityRole="button" onPress={onClose} style={StyleSheet.absoluteFill} />
      <Animated.View accessibilityViewIsModal style={[s.sheet, wide && s.wideSheet, listHeight != null && { height: listHeight, maxHeight: '88%', paddingBottom: 12 }, { backgroundColor: Platform.OS === 'android' && usesGlassSurface(c.material) ? 'transparent' : c.surface, borderColor: c.border, borderRadius: 28, overflow: 'hidden' }, fromBottom && s.bottomSheet, dragStyle]}>
        <LiquidSurface palette={c} />
        {fromBottom && <View collapsable={false} {...gesture.panHandlers} style={{ height: 28, alignItems: 'center', justifyContent: 'center' }}>
          <View accessible={false} style={{ width: 36, height: 5, borderRadius: 3, backgroundColor: c.muted, opacity: .35 }} />
        </View>}
        <OverlayHeader title={title} onClose={onClose} closeLabel={closeLabel} />
        {listHeight == null
          ? <ScrollView style={{ flexShrink: 1 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ paddingBottom: 16 }}>{children}</ScrollView>
          : children}
      </Animated.View>
      <DownloadBoard />
    </KeyboardAvoidingView>
  </MotionModal>
}

export const Choice = ({ label, detail, selected, disabled, leading, trailing, onPress }: { label: string, detail?: string, selected?: boolean, disabled?: boolean, leading?: ReactNode, trailing?: ReactNode, onPress: () => void }) => {
  const c = useAuralis()
  return <Pressable accessibilityRole="button" accessibilityState={{ selected, disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [s.choice, { backgroundColor: pressed ? c.raised : 'transparent', borderBottomColor: c.border, opacity: disabled ? 0.45 : 1 }]}>
    {leading && <View accessible={false} importantForAccessibility="no-hide-descendants">{leading}</View>}
    <View style={{ flex: 1, minWidth: 0 }}><Text style={[musicType.body, { color: c.text, fontWeight: selected ? '600' : '400' }]}>{label}</Text>{detail && <Text style={[musicType.detail, { color: c.muted, marginTop: 3 }]}>{detail}</Text>}</View>
    {trailing ?? <Glyph name={selected ? 'check' : 'chevron-right'} color={selected ? c.gold : c.muted} />}
  </Pressable>
}

const s = StyleSheet.create({
  action: { width: 52, minHeight: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  section: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 28, marginBottom: 10, minHeight: 48, gap: 12 },
  sectionAction: { minHeight: 48, flexDirection: 'row', gap: 5, alignItems: 'center' },
  scrim: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  bottomScrim: { justifyContent: 'flex-end', padding: 0 },
  sheet: { width: '100%', maxWidth: 620, maxHeight: '90%', paddingHorizontal: 24, paddingBottom: 12 },
  wideSheet: { maxWidth: 760, maxHeight: '94%' },
  bottomSheet: { maxWidth: 860, maxHeight: '94%', paddingHorizontal: 20, paddingBottom: 24, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  choice: { minHeight: 60, paddingVertical: 14, paddingHorizontal: 0, flexDirection: 'row', alignItems: 'center', gap: 16, borderBottomWidth: StyleSheet.hairlineWidth },
})
