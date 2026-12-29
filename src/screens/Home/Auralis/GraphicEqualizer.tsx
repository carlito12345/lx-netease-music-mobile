import { useRef, useState } from 'react'
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native'
import Slider from '@react-native-community/slider'
import { updateSetting } from '@/core/common'
import { equalizerFrequencies, flatEqualizer, parseEqualizer } from '@/plugins/player/equalizer'
import { useSettingValue } from '@/store/setting/hook'
import settingState from '@/store/setting/state'
import { useAuralis } from '@/theme/auralis'

const presets = [
  ['平直', flatEqualizer],
  ['人声', '-2,-2,-1,0,1,2,3,2,0,-1'],
  ['轻低频', '0.5,1.5,0.5,0,0,0,0,0,0,0'],
  ['重低音', '1.5,3,1,-0.5,0,0,0,0,0,0'],
  ['明亮', '0,0,0,-0.5,0,0,0.5,0,1,1.5'],
  ['摇滚', '0.5,2,0.5,0,-0.5,0,0.5,0.5,1,0.5'],
  ['柔和', '0,1,1,0,0,0,-1,-2,-2,-3'],
]

export default function GraphicEqualizer({ quick }: { quick?: boolean }) {
  const c = useAuralis()
  const enabled = useSettingValue('player.equalizerEnabled')
  const gains = parseEqualizer(useSettingValue('player.equalizerGains'))
  const [expanded, setExpanded] = useState(!quick)
  const [preview, setPreview] = useState<{ band: number, value: number }>()
  const dragging = useRef<number | null>(null)
  const selected = gains.join(',')

  const saveBand = (band: number, value: number) => {
    setPreview(undefined)
    if (!Number.isFinite(value)) return
    const values = parseEqualizer(settingState.setting['player.equalizerGains'])
    const previous = values.join(',')
    values[band] = Math.max(-6, Math.min(6, Math.round(value * 2) / 2))
    const next = values.join(',')
    if (next !== previous) updateSetting({
      'player.equalizerGains': next,
      'player.equalizerCustomGains': next,
      'player.equalizerEnabled': true,
    })
  }

  return <View style={styles.panel}>
    <View style={styles.titleRow}>
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={[styles.title, { color: c.text }]}>十段均衡器</Text>
        <Text style={{ color: c.muted }}>启用后应用所选预设或频段增益。</Text>
      </View>
      <Switch accessibilityLabel="启用均衡器" value={enabled} onValueChange={value => {
        updateSetting({ 'player.equalizerEnabled': value })
      }} trackColor={{ false: c.border, true: c.gold }} thumbColor={c.surface} />
    </View>
    <View style={styles.presets}>
      {presets.map(([name, values]) => <Pressable key={name} accessibilityRole="button" accessibilityState={{ selected: selected === values }}
        onPress={() => { updateSetting({ 'player.equalizerGains': values, 'player.equalizerEnabled': true }) }}
        style={({ pressed }) => [styles.preset, { backgroundColor: selected === values ? c.gold : c.raised, opacity: pressed ? 0.7 : 1 }]}>
        <Text style={{ color: selected === values ? c.onGold : c.text, fontWeight: '600' }}>{name}</Text>
      </Pressable>)}
    </View>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => { setExpanded(value => !value) }} style={styles.disclosure}>
      <Text style={{ color: c.gold, fontSize: 15, fontWeight: '600' }}>{expanded ? '收起频段调节' : '展开频段调节'}</Text>
    </Pressable>
    {expanded && gains.map((gain, band) => {
      const value = preview?.band === band ? preview.value : gain
      const frequency = equalizerFrequencies[band]
      return <View key={frequency} style={[styles.band, { borderColor: c.border }]}>
        <View style={styles.bandLabel}>
          <Text style={{ color: c.text, fontWeight: '600' }}>{frequency}</Text>
          <Text style={{ color: c.muted, fontVariant: ['tabular-nums'] }}>{value > 0 ? '+' : ''}{value} dB</Text>
        </View>
        <Slider accessibilityLabel={frequency + ' 增益'} minimumValue={-6} maximumValue={6} step={0.5} value={gain}
          minimumTrackTintColor={c.gold} maximumTrackTintColor={c.border} thumbTintColor={c.gold}
          onSlidingStart={() => { dragging.current = band }}
          onValueChange={value => {
            if (dragging.current === band) setPreview({ band, value })
            else saveBand(band, value)
          }}
          onSlidingComplete={value => { dragging.current = null; saveBand(band, value) }} style={styles.slider} />
      </View>
    })}
  </View>
}

const styles = StyleSheet.create({
  panel: { gap: 5 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 11 },
  heading: { flex: 1, gap: 4 },
  title: { fontSize: 18, fontWeight: '700' },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  preset: { minHeight: 48, justifyContent: 'center', borderRadius: 24, paddingHorizontal: 13 },
  disclosure: { minHeight: 48, justifyContent: 'center' },
  band: { flexDirection: 'row', alignItems: 'center', minHeight: 54, gap: 6, borderTopWidth: StyleSheet.hairlineWidth },
  bandLabel: { width: 76 },
  slider: { flex: 1, minWidth: 0, height: 48 },
})
