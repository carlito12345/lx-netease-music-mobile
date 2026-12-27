import { useEffect, useRef, useState } from 'react'
import { NativeModules, Pressable, StyleSheet, Switch, Text, View } from 'react-native'
import { updateSetting } from '@/core/common'
import { applySavedEqualizer } from '@/plugins/player/equalizer'
import NativeSeekBar from '@/screens/PlayDetail/NativeSeekBar'
import { useSettingValue } from '@/store/setting/hook'
import { useAuralis } from '@/theme/auralis'
import { musicType } from '@/theme/musicTypography'
import { Choice, Glyph, Sheet } from './Primitives'
import { PlaybackGain } from '@/plugins/features/gainControl'

interface OemState {
  backend: 'graphic' | 'harman'
  bands: Array<{ frequency: number, level: number }>
  minimum: number
  maximum: number
  presets: Array<string | null>
  preset: number
  bass?: boolean
}

interface OemEqualizerModule {
  snapshot: () => Promise<OemState>
  setBand: (band: number, level: number) => Promise<OemState>
  usePreset: (preset: number) => Promise<OemState>
  setBass: (enabled: boolean) => Promise<OemState>
  restore: () => Promise<void>
}

const native = NativeModules.OemEqualizer as OemEqualizerModule | undefined
const presetLabels: Record<string, string> = {
  FLAT: '标准', POP: '流行', ROCK: '摇滚', JAZZ: '爵士', CLASSIC: '古典', VOCAL: '人声', VOICE: '人声',
}
const frequencyLabel = (frequency: number, index: number) => frequency <= 0 ? `频段 ${index + 1}`
  : frequency >= 1000 ? `${frequency / 1000} kHz` : `${frequency} Hz`
const toneLabels = ['低音', '中音', '高音']
const gainLabel = (value: number, useDecibels: boolean) => `${value > 0 ? '+' : ''}${value}${useDecibels ? ' dB' : ''}`

export default function OemEqualizer({ onClose, onUseLx, compact }: {
  onClose: () => void, onUseLx: () => void, compact: boolean,
}) {
  const c = useAuralis()
  const selected = useSettingValue('player.equalizerEngine') === 'oem'
  const [state, setState] = useState<OemState>()
  const [message, setMessage] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState<{ band: number, level: number }>()
  const toneControls = state?.backend === 'harman'
  const bandLabel = (frequency: number, index: number) => (toneControls && toneLabels[index]) || frequencyLabel(frequency, index)
  const pending = useRef(false)
  const dragging = useRef(false)

  const run = async (action: () => Promise<void>) => {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setMessage(undefined)
    try {
      await action()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '原车音效操作失败')
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  const refresh = () => run(async () => {
    setState(undefined)
    if (!native) throw new Error('此安装包缺少原车音效模块')
    setState(await native.snapshot())
  })
  useEffect(() => { void refresh() }, [])

  const switchEngine = (oem: boolean) => run(async () => {
    if (!oem) await native?.restore()
    if (!await applySavedEqualizer(oem)) throw new Error('LX 未能切换音效，请重试')
    updateSetting({ 'player.equalizerEngine': oem ? 'oem' : 'lx' })
    if (!oem) onUseLx()
  })

  const commitBand = (band: number, level: number) => {
    void run(async () => {
      try {
        if (native && state?.bands[band]?.level !== level) setState(await native.setBand(band, level))
      } finally {
        setPreview(undefined)
      }
    })
  }

  return <Sheet visible title="原车音效" bottom={compact} wide={!compact} onClose={onClose} closeLabel="关闭原车音效">
    <View style={[s.deck, { backgroundColor: c.background, borderColor: c.border, borderRadius: c.radius }]}>
      <View style={s.bandLabel}>
        <Glyph name="graphic-eq" size={26} color={c.gold} />
        <Text style={[musicType.section, { color: c.text, flex: 1 }]}>{selected ? '原车 EQ 已启用' : '原车均衡器'}</Text>
      </View>
      <Text style={[musicType.detail, { color: c.muted }]}>
        {selected ? '调整作用于车机音源，切回 LX 时恢复原车设置。'
          : state ? toneControls ? '车机支持低音、中音、高音调节。' : `车机提供 ${state.bands.length} 个可调频段。` : '读取车机支持的频段和预设。'}
      </Text>
      {!!message && <Text accessibilityLiveRegion="polite" style={[musicType.detail, { color: c.text }]}>{message}</Text>}
      {!state && <Choice label={busy ? '正在读取原车音效…' : '重新检测'} disabled={busy} onPress={() => { void refresh() }} />}
      {selected ? <Choice label="切回 LX 均衡器" disabled={busy} onPress={() => { void switchEngine(false) }} />
        : state && <Choice label="使用原车 EQ" disabled={busy} onPress={() => { void switchEngine(true) }} />}
    </View>
    {native && state && selected && <>
      {!!state.bands.length && <View accessible={false} importantForAccessibility="no-hide-descendants"
        style={[s.deck, { marginTop: 12, backgroundColor: c.background, borderColor: c.border, borderRadius: c.radius }]}>
        <View style={s.graph}>
          <View style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: StyleSheet.hairlineWidth, backgroundColor: c.muted }} />
          {state.bands.map((band, index) => {
            const level = preview?.band === index ? preview.level : band.level
            const magnitude = Math.min(1, Math.abs(level / (level < 0 ? state.minimum || -1 : state.maximum || 1)))
            return <View key={index} style={s.graphBand}>
              <View style={[s.bar, { height: Math.max(2, magnitude * 39), top: level <= 0 ? 44 : 44 - magnitude * 39,
                backgroundColor: level < 0 ? c.muted : c.gold }]} />
            </View>
          })}
        </View>
        <View style={{ flexDirection: 'row', gap: 3 }}>{state.bands.map((band, index) => <Text key={index} numberOfLines={1}
          style={{ flex: 1, textAlign: 'center', color: c.muted, fontSize: 11 }}>
          {toneControls ? bandLabel(band.frequency, index) : band.frequency >= 1000 ? `${band.frequency / 1000}k` : band.frequency || index + 1}
        </Text>)}</View>
      </View>}
      {state.presets.length > 0 && <>
        <Text accessibilityRole="header" style={[musicType.section, s.heading, { color: c.text }]}>原车预设</Text>
        <View style={s.presets}>
          {state.presets.map((name, index) => {
            const active = state.preset === index
            const label = (name && (presetLabels[name.toUpperCase()] ?? name)) || `预设 ${index + 1}`
            return <Pressable key={index} accessibilityRole="button" accessibilityState={{ selected: active, disabled: busy }}
              disabled={busy} onPress={() => { void run(async () => { setState(await native.usePreset(index)) }) }}
              style={[s.preset, { backgroundColor: active ? c.gold : c.raised, borderColor: active ? c.gold : c.border }]}>
              <Text style={[musicType.label, { color: active ? c.onGold : c.text }]}>{label}</Text>
            </Pressable>
          })}
        </View>
      </>}
      <Text accessibilityRole="header" style={[musicType.section, s.heading, { color: c.text }]}>{toneControls ? '原车三段调节' : '频段增益'}</Text>
      {state.bands.map((band, index) => {
        const label = bandLabel(band.frequency, index)
        const level = preview?.band === index ? preview.level : band.level
        return <View key={index} style={[s.band, { borderBottomColor: c.border }]}>
          <View style={s.bandLabel}>
            <Text style={[musicType.body, { color: c.text }]}>{label}</Text>
            <Text style={[musicType.number, { color: c.muted }]}>{gainLabel(level, !toneControls)}</Text>
          </View>
          <NativeSeekBar accessibilityLabel={`${label} 增益`} style={s.slider}
            minimumValue={state.minimum} maximumValue={state.maximum} step={1} value={level}
            thumbTintColor={c.gold} minimumTrackTintColor={c.gold} maximumTrackTintColor={c.border} disabled={busy}
            onRNCSliderSlidingStart={() => { dragging.current = true }}
            onChange={({ nativeEvent }) => {
              if (!nativeEvent.fromUser) return
              if (dragging.current) setPreview({ band: index, level: nativeEvent.value })
              else commitBand(index, nativeEvent.value)
            }}
            onRNCSliderSlidingComplete={({ nativeEvent }) => {
              dragging.current = false
              commitBand(index, nativeEvent.value)
            }} />
        </View>
      })}
      {state.bass != null && <View style={s.bass}>
        <Text style={{ color: c.text, fontSize: 18, flex: 1 }}>原车重低音</Text>
        <Switch accessibilityLabel="原车重低音" value={state.bass} disabled={busy}
          thumbColor={state.bass ? c.gold : c.muted} trackColor={{ false: c.border, true: c.raised }}
          onValueChange={enabled => { void run(async () => { setState(await native.setBass(enabled)) }) }} />
      </View>}
    </>}
    {selected && <PlaybackGain detail="增益与峰值保护作用于 LX 播放的音频，在原车 EQ 之前处理。" />}
  </Sheet>
}

const s = StyleSheet.create({
  deck: { borderWidth: 1, padding: 14, gap: 8 },
  graph: { height: 88, flexDirection: 'row', gap: 3 },
  graphBand: { flex: 1, alignItems: 'center' },
  bar: { position: 'absolute', width: '38%', maxWidth: 30, borderRadius: 4 },
  heading: { marginTop: 18, marginBottom: 8 },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  preset: { minWidth: 82, minHeight: 48, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 12 },
  band: { paddingTop: 9, borderBottomWidth: StyleSheet.hairlineWidth },
  bandLabel: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  slider: { width: '100%', height: 48 },
  bass: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
})
