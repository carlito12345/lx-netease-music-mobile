import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { AURALIS, useAuralis } from '@/theme/auralis'
import { musicType } from '@/theme/musicTypography'
import { isFactoryMediaActive } from '@/plugins/oneOsMedia'
import LocalMusic from '../Views/LocalMusic'
import OneOsMedia from './OneOsMedia'

export default function VehicleMedia() {
  const c = useAuralis()
  const [source, setSource] = useState<'local' | 'factory'>(() => isFactoryMediaActive() ? 'factory' : 'local')
  return <View style={s.root}>
    <View accessibilityRole="tablist" accessibilityLabel="车载媒体内容" style={s.tabs}>
      {(['local', 'factory'] as const).map((id, index) => <Pressable key={id}
        accessibilityRole="tab" accessibilityLabel={index === 0 ? '本地 / USB' : '原车播放'}
        accessibilityState={{ selected: source === id }} onPress={() => { setSource(id) }}
        style={({ pressed }) => [s.tab, { borderRadius: c.radius, borderColor: c.border,
          backgroundColor: source === id ? c.gold : c.surface, opacity: pressed ? 0.8 : 1 }]}>
        <Text style={[musicType.label, { color: source === id ? c.onGold : c.text }]}>{index === 0 ? '本地 / USB' : '原车播放'}</Text>
      </Pressable>)}
    </View>
    {source === 'local'
      ? <View style={[s.root, { paddingBottom: c.miniClearance }]}><LocalMusic active /></View>
      : <OneOsMedia />}
  </View>
}

const s = StyleSheet.create({
  root: { flex: 1 },
  tabs: { flexDirection: 'row', gap: 12, paddingHorizontal: AURALIS.gutter, paddingBottom: 12 },
  tab: { flex: 1, minHeight: 48, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
})
