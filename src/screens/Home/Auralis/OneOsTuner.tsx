import { useEffect, useRef, useState } from 'react'
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import Svg, { Line } from 'react-native-svg'
import NativeSeekBar from '@/screens/PlayDetail/NativeSeekBar'
import { useAuralis } from '@/theme/auralis'
import { musicType } from '@/theme/musicTypography'
import { type OneOsStation, type oneOsBridge } from '@/plugins/oneOsMedia'
import { Action, Choice, Section } from './Primitives'

type Station = OneOsStation
type RadioBridge = Pick<NonNullable<typeof oneOsBridge>, 'radioStations' | 'tuneRadio' | 'radioBand' | 'scanRadio' | 'saveRadioPreset' | 'playRadioPreset'>

const bands = {
  0: { min: 520, max: 1710, step: 1, unit: 'kHz', divisor: 1 },
  1: { min: 87500, max: 108000, step: 100, unit: 'MHz', divisor: 1000 },
} as const
const frequencyText = (frequency: number, band: number) => band === 1
  ? (frequency / 1000).toFixed(2).replace(/0$/, '')
  : String(frequency)

export default function OneOsTuner({ native, station, scanning, busy, perform }: {
  native: RadioBridge, station: Station, scanning: boolean, busy: boolean,
  perform: (action: () => Promise<void>) => Promise<void>,
}) {
  const c = useAuralis()
  const [presets, setPresets] = useState(true)
  const [stations, setStations] = useState<Station[]>([])
  const [saved, setSaved] = useState<Station[]>([])
  const [issue, setIssue] = useState('')
  const [input, setInput] = useState('')
  const [preview, setPreview] = useState<number>()
  const request = useRef(0)
  const dragging = useRef(false)
  const limits = station.band === 0 || station.band === 1 ? bands[station.band] : null
  const current = preview ?? station.frequency
  const isSaved = saved.some(item => item.band === station.band && item.frequency === station.frequency)
  const text = input.trim().replace(',', '.')
  const frequency = limits && /^\d+(\.\d{1,2})?$/.test(text) ? Math.round(Number(text) * limits.divisor) : 0

  const load = async () => {
    const token = ++request.current
    try {
      const favorites = await native.radioStations(true)
      const list = presets ? favorites : await native.radioStations(false)
      if (token !== request.current) return
      setSaved(favorites)
      setStations(list)
      setIssue('')
    } catch {
      if (token === request.current) setIssue('车机电台列表暂不可用，刷新后重试。')
    }
  }
  useEffect(() => {
    void load()
    const timer = scanning && !presets ? setInterval(() => { void load() }, 2400) : null
    return () => { request.current++; if (timer) clearInterval(timer) }
  }, [native, presets, scanning])
  useEffect(() => { setInput(''); setPreview(undefined); dragging.current = false }, [station.band])

  const tune = (value: number) => {
    if (!limits || busy) return
    void perform(async () => {
      try { await native.tuneRadio(station.band, value) }
      finally { setPreview(undefined) }
    })
  }
  const toggleScan = () => {
    void perform(async () => {
      await native.scanRadio(!scanning)
      if (!scanning) setPresets(false)
      if (scanning) await load()
    })
  }

  return <>
    <View style={[s.deck, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius }]}>
      <View style={s.row}>
        <View style={{ flex: 1 }} />
        {([1, 0] as const).map(band => <Pressable key={band} accessibilityRole="tab" accessibilityState={{ selected: station.band === band, disabled: busy }}
          disabled={busy} onPress={() => { if (station.band !== band) void perform(() => native.radioBand(band)) }}
          style={[s.chip, { backgroundColor: station.band === band ? c.gold : c.raised }]}>
          <Text style={[musicType.label, { color: station.band === band ? c.onGold : c.text }]}>{band === 1 ? 'FM' : 'AM'}</Text>
        </Pressable>)}
        <Action label={isSaved ? '移除当前电台预设' : '收藏当前电台为预设'} icon={isSaved ? 'star' : 'star-border'}
          disabled={busy || station.frequency <= 0} onPress={() => { void perform(async () => {
            await native.saveRadioPreset(station.band, station.frequency, isSaved)
            await load()
          }) }} />
      </View>
      <View style={s.readout}>
        <Text accessibilityRole="header" style={[musicType.readout, { color: c.text }]}>{limits ? current > 0 ? frequencyText(current, station.band) : '—' : 'DAB'}</Text>
        {(!!limits || !!station.name) && <Text numberOfLines={2} style={[musicType.body, { color: c.muted, textAlign: 'center' }]}>
          {[limits?.unit, station.name].filter(Boolean).join(' · ')}
        </Text>}
      </View>
      {!!limits && <>
        <View style={s.ruler}>
          <View pointerEvents="none" importantForAccessibility="no-hide-descendants" style={s.rulerPaint}>
            <Svg width="100%" height="100%" viewBox="0 0 300 48" preserveAspectRatio="none">
              {Array.from({ length: 61 }, (_, index) => <Line key={index} x1={index * 5} x2={index * 5}
                y1={index % 10 === 0 ? 5 : index % 5 === 0 ? 12 : 20} y2={39} stroke={c.muted} strokeWidth={index % 10 === 0 ? 1.3 : 0.65} />)}
              <Line x1={300 * Math.max(0, Math.min(1, (current - limits.min) / (limits.max - limits.min)))}
                x2={300 * Math.max(0, Math.min(1, (current - limits.min) / (limits.max - limits.min)))}
                y1={1} y2={44} stroke={c.gold} strokeWidth={3} />
            </Svg>
          </View>
          <NativeSeekBar style={StyleSheet.absoluteFill} accessibilityLabel="收音机调频刻度" accessibilityRole="adjustable"
            minimumValue={limits.min} maximumValue={limits.max} step={limits.step} value={Math.max(limits.min, Math.min(limits.max, current))}
            minimumTrackTintColor="transparent" maximumTrackTintColor="transparent" thumbTintColor="transparent" disabled={busy}
            onRNCSliderSlidingStart={() => { dragging.current = true }}
            onChange={({ nativeEvent }) => {
              if (!nativeEvent.fromUser) return
              if (dragging.current) setPreview(nativeEvent.value)
              else tune(nativeEvent.value)
            }}
            onRNCSliderSlidingComplete={({ nativeEvent }) => { dragging.current = false; tune(nativeEvent.value) }} />
        </View>
        <View accessible={false} importantForAccessibility="no-hide-descendants" style={s.tickLabels}>
          {[0, 1, 2, 3, 4].map(index => <Text key={index} style={[musicType.number, {
            flex: index === 0 || index === 4 ? 0.5 : 1, color: c.muted, textAlign: index === 0 ? 'left' : index === 4 ? 'right' : 'center',
          }]}>{frequencyText(Math.round((limits.min + (limits.max - limits.min) * index / 4) / limits.step) * limits.step, station.band)}</Text>)}
        </View>
        <View style={s.row}>
          <TextInput value={input} onChangeText={setInput} accessibilityLabel="自定义电台频率" placeholder={`输入频率（${limits.unit}）`}
            keyboardType={station.band === 1 ? 'decimal-pad' : 'number-pad'} returnKeyType="go" maxLength={7} placeholderTextColor={c.muted}
            onSubmitEditing={() => { if (frequency >= limits.min && frequency <= limits.max) tune(frequency) }}
            style={[musicType.body, s.input, { color: c.text, backgroundColor: c.raised, borderColor: c.border }]} />
          <Action label="调到输入的频率" icon="arrow-forward" accent disabled={busy || frequency < limits.min || frequency > limits.max} onPress={() => { tune(frequency) }} />
        </View>
      </>}
    </View>
    <Section title={presets ? '收藏预设' : '搜台结果'} />
    <View style={s.row}>
      {([true, false] as const).map(value => <Pressable key={String(value)} accessibilityRole="tab" accessibilityState={{ selected: value === presets }}
        onPress={() => { if (value !== presets) { setStations([]); setPresets(value) } }}
        style={[s.chip, { backgroundColor: value === presets ? c.gold : c.raised }]}>
        <Text style={[musicType.label, { color: value === presets ? c.onGold : c.text }]}>{value ? '预设' : '已搜电台'}</Text>
      </Pressable>)}
      <Action label={scanning ? '停止搜台' : '自动搜台'} icon={scanning ? 'stop' : 'sensors'} disabled={busy} onPress={toggleScan} />
      <Action label="刷新电台列表" icon="refresh" disabled={busy} onPress={() => { void load() }} />
    </View>
    {!!issue && <Text accessibilityRole="alert" style={[musicType.detail, { color: c.muted, marginTop: 12 }]}>{issue}</Text>}
    {!issue && !stations.length && <Text style={[musicType.detail, { color: c.muted, marginTop: 12 }]}>
      {presets ? '收藏当前频率后，电台会出现在这里。' : scanning ? '正在搜台…' : '暂无搜台结果。'}
    </Text>}
    {stations.map((item, index) => <Choice key={`${item.band}:${item.frequency}:${index}`}
      label={item.name || frequencyText(item.frequency, item.band)}
      detail={`${item.band === 1 ? 'FM' : item.band === 0 ? 'AM' : 'DAB'} ${frequencyText(item.frequency, item.band)}`}
      selected={item.band === station.band && item.frequency === station.frequency} disabled={busy}
      onPress={() => { void perform(() => native.playRadioPreset(presets, item.band, item.frequency, item.selector ?? null)) }} />)}
  </>
}

const s = StyleSheet.create({
  deck: { borderWidth: 1, padding: 14, gap: 10, marginTop: 12 },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  readout: { alignItems: 'center', paddingVertical: 7 },
  chip: { minHeight: 48, minWidth: 48, justifyContent: 'center', alignItems: 'center', borderRadius: 12, paddingHorizontal: 10 },
  ruler: { height: 48 },
  tickLabels: { flexDirection: 'row', paddingHorizontal: 14, marginTop: -8, marginBottom: 4 },
  rulerPaint: { position: 'absolute', left: 16, right: 16, top: 0, bottom: 0 },
  input: { flex: 1, minWidth: 125, minHeight: 48, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12 },
})
