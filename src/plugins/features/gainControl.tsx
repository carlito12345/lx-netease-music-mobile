import { Pressable, StyleSheet, Text, View } from 'react-native'
import { updateSetting } from '@/core/common'
import { useSettingValue } from '@/store/setting/hook'
import { useAuralis } from '@/theme/auralis'

export function PlaybackGain({ onChange, detail = '提升响度或预留均衡余量。峰值保护在电平过高时介入。' }: {
  onChange?: () => void, detail?: string,
}) {
  const c = useAuralis()
  const extraDb = useSettingValue('player.playbackGainDb')
  return <View style={[s.gainSection, { borderColor: c.border }]}>
      <Text style={[s.label, { color: c.text }]}>播放增益</Text>
      <View style={s.gains}>
        {[-12, -6, -3, 0, 2, 4, 6].map(value => {
          const selected = extraDb === value
          const label = `${value > 0 ? '+' : ''}${value} dB`
          return <Pressable key={value} accessibilityRole="button" accessibilityLabel={`额外增益 ${label}`}
            accessibilityState={{ selected }} onPress={() => {
              onChange?.()
              updateSetting({ 'player.playbackGainDb': value })
            }}
            style={({ pressed }) => [s.tab, s.gainTab, { borderColor: selected ? c.gold : c.border, backgroundColor: selected ? c.gold : c.raised, opacity: pressed ? 0.68 : 1 }]}>
            <Text style={{ color: selected ? c.onGold : c.text, fontSize: 14, fontWeight: '600' }}>{label}</Text>
          </Pressable>
        })}
      </View>
      <Text style={[s.note, { color: c.muted }]}>{detail}</Text>
  </View>
}

const s = StyleSheet.create({
  gainSection: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, gap: 8 },
  label: { fontSize: 16, fontWeight: '600' }, gains: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tab: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1 },
  gainTab: { minWidth: 64, paddingHorizontal: 8 }, note: { fontSize: 14, lineHeight: 21 },
})
