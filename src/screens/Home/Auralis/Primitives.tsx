import { type ReactNode } from 'react'
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native'
import MaterialIcons from 'react-native-vector-icons/MaterialIcons'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import { useAuralis } from '@/theme/auralis'

export const Glyph = ({ name, size = 24, color }: { name: string, size?: number, color?: string }) => {
  const c = useAuralis()
  return <MaterialIcons name={name} size={size} color={color ?? c.text} accessible={false} />
}

export const GradientFill = ({ from, to }: { from: string, to: string }) => <View pointerEvents="none" style={StyleSheet.absoluteFill}>
  <Svg width="100%" height="100%">
    <Defs><LinearGradient id="accent" x1="0%" x2="100%" y1="15%" y2="85%">
      <Stop offset="0" stopColor={from} /><Stop offset="1" stopColor={to} />
    </LinearGradient></Defs>
    <Rect width="100%" height="100%" fill="url(#accent)" />
  </Svg>
</View>

export const Action = ({ label, icon, onPress, disabled, style, accent = false, iconSize = 24 }: {
  label: string, icon: string, onPress: () => void, disabled?: boolean, style?: StyleProp<ViewStyle>, accent?: boolean, iconSize?: number,
}) => {
  const c = useAuralis()
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [s.action, { borderRadius: Math.min(22, c.radius), backgroundColor: accent ? c.gold : c.surface, borderColor: c.border, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 }, style]}>
    <Glyph name={icon} size={iconSize} color={accent ? c.onGold : c.text} />
  </Pressable>
}

export const Section = ({ title, action, onPress, style }: { title: string, action?: string, onPress?: () => void, style?: StyleProp<ViewStyle> }) => {
  const c = useAuralis()
  return <View style={[s.section, style]}>
    <Text accessibilityRole="header" style={[s.heading, { color: c.text }]}>{title}</Text>
    {action && <Pressable accessibilityRole="button" onPress={onPress} style={s.sectionAction}>
      <Text style={{ color: c.muted, fontSize: 15 }}>{action}</Text><Glyph name="chevron-right" size={20} color={c.muted} />
    </Pressable>}
  </View>
}

export const Sheet = ({ visible, title, onClose, children, wide }: { visible: boolean, title: string, onClose: () => void, children: ReactNode, wide?: boolean }) => {
  const c = useAuralis()
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.scrim}>
      <Pressable accessibilityLabel="关闭弹窗" accessibilityRole="button" onPress={onClose} style={StyleSheet.absoluteFill} />
      <View accessibilityViewIsModal style={[s.sheet, wide && s.wideSheet, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius }]}>
        <View style={s.sheetHeader}><Text accessibilityRole="header" style={[s.heading, { color: c.text, flex: 1 }]}>{title}</Text><Action label="关闭" icon="close" onPress={onClose} /></View>
        <ScrollView style={{ flexShrink: 1 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ paddingBottom: 16 }}>{children}</ScrollView>
      </View>
    </KeyboardAvoidingView>
  </Modal>
}

export const Choice = ({ label, detail, selected, disabled, leading, onPress }: { label: string, detail?: string, selected?: boolean, disabled?: boolean, leading?: ReactNode, onPress: () => void }) => {
  const c = useAuralis()
  return <Pressable accessibilityRole="button" accessibilityState={{ selected, disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [s.choice, { backgroundColor: pressed ? c.raised : 'transparent', borderBottomColor: c.border, opacity: disabled ? 0.45 : 1 }]}>
    {leading && <View accessible={false} importantForAccessibility="no-hide-descendants">{leading}</View>}
    <View style={{ flex: 1 }}><Text style={{ color: selected ? c.gold : c.text, fontSize: 18 }}>{label}</Text>{detail && <Text style={{ color: c.muted, fontSize: 14, marginTop: 6 }}>{detail}</Text>}</View>
    <Glyph name={selected ? 'check' : 'chevron-right'} color={selected ? c.gold : c.muted} />
  </Pressable>
}

const s = StyleSheet.create({
  action: { width: 54, minHeight: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  section: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 22, marginBottom: 7, minHeight: 48, gap: 12 },
  heading: { fontSize: 23, fontWeight: '700', flexShrink: 1 },
  sectionAction: { minHeight: 48, flexDirection: 'row', gap: 5, alignItems: 'center' },
  scrim: { flex: 1, backgroundColor: '#000000b8', justifyContent: 'center', alignItems: 'center', padding: 22 },
  sheet: { width: '100%', maxWidth: 600, maxHeight: '88%', borderWidth: 1, borderRadius: 24, paddingHorizontal: 22 },
  wideSheet: { maxWidth: 760, maxHeight: '94%' },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', paddingVertical: 18, gap: 12 },
  choice: { minHeight: 64, paddingVertical: 16, paddingHorizontal: 4, flexDirection: 'row', alignItems: 'center', gap: 18, borderBottomWidth: StyleSheet.hairlineWidth },
})
