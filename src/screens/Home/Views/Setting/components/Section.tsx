import { Children, createContext, useContext, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Text from '@/components/common/Text'
import { useAuralis } from '@/theme/auralis'
import { optionRowColors } from '@/theme/optionRows'

export const SettingSectionTitles = createContext(true)

export default function Section({ title, children }: {
  title: string
  children: ReactNode
  bgColor?: string
}) {
  const c = useAuralis()
  const surface = optionRowColors(c)
  const showTitle = useContext(SettingSectionTitles)
  const rows = Children.toArray(children)

  return <View style={s.section}>
    {showTitle && <Text accessibilityRole="header" color={c.muted} size={14} style={s.title}>{title}</Text>}
    <View style={[s.card, { backgroundColor: surface.fill, borderColor: surface.border, borderRadius: surface.radius }]}>
      {rows.map((row, index) => <View key={index}>
        {row}
        {index < rows.length - 1 && <View style={[s.separator, { backgroundColor: c.border }]} />}
      </View>)}
    </View>
  </View>
}

const s = StyleSheet.create({
  section: { marginBottom: 28 },
  title: { marginHorizontal: 16, marginBottom: 8, fontWeight: '600' },
  card: { paddingVertical: 8, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  separator: { height: StyleSheet.hairlineWidth, marginHorizontal: 14 },
})
