import type { ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native'
import { useAuralis } from '@/theme/auralis'
import { optionRowColors } from '@/theme/optionRows'
import { useInterfaceFontFamily } from '@/theme/interfaceFont'
import { Glyph } from './Primitives'

export default function OptionRow({ label, detail, icon, leading, trailing, checked, disabled, onPress, style }: {
  label: string, detail?: string, icon?: string, leading?: ReactNode, trailing?: ReactNode, checked?: boolean,
  disabled?: boolean, onPress: () => void, style?: StyleProp<ViewStyle>,
}) {
  const c = useAuralis()
  const family = useInterfaceFontFamily()
  const tone = optionRowColors(c)
  return <Pressable accessibilityRole={checked == null ? 'button' : 'switch'} accessibilityLabel={label} accessibilityHint={detail}
    accessibilityState={{ checked, disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [s.row, {
      borderRadius: tone.radius, backgroundColor: pressed ? tone.pressed : tone.fill, borderColor: tone.border,
    }, style]}>
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={s.leading}>
      {leading ?? (icon && <Glyph name={icon} color={disabled ? c.muted : c.gold} />)}
    </View>
    <View style={s.copy}>
      <Text style={[s.title, { color: disabled ? c.muted : c.text, fontFamily: family }]}>{label}</Text>
      {!!detail && <Text style={[s.detail, { color: c.muted, fontFamily: family }]}>{detail}</Text>}
    </View>
    {trailing ?? <Glyph name="chevron-right" size={20} color={c.muted} />}
  </Pressable>
}

const s = StyleSheet.create({
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10, borderWidth: StyleSheet.hairlineWidth },
  leading: { width: 32, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, minWidth: 0, gap: 3 },
  title: { fontSize: 17, fontWeight: '600' },
  detail: { fontSize: 14 },
})
