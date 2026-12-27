import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { AppState, Image, Pressable, StyleSheet, Switch, Text, View } from 'react-native'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import { updateSetting } from '@/core/common'
import { ambientControl, ambientRgb, getAmbientGradient, runAmbientGradient, subscribeAmbientGradient, type AmbientHardware } from '@/plugins/ambientLight'
import { useIsPlay } from '@/store/player/hook'
import { useOneOsPlayback } from '@/plugins/oneOsMedia'
import { useSettingValue } from '@/store/setting/hook'
import { useAuralis } from '@/theme/auralis'
import NativeSeekBar from '@/screens/PlayDetail/NativeSeekBar'
import { Glyph, Sheet } from './Primitives'
import {
  ambientColors, ambientCustomKey, ambientDefaultColor, ambientGradients, ambientThemes,
  customAmbientPreset, getAmbientStops, maxAmbientStops, type AmbientPalette,
} from './ambientPalette'

type Mode = 'color' | 'theme' | 'gradient'
const modes = [{ id: 'color', label: '纯色' }, { id: 'theme', label: '原车主题' }, { id: 'gradient', label: '多色渐变' }] as const
const palettes = [{ id: 'ex', label: 'EX 64 色' }, { id: 'kx', label: 'KX 72 色' }] as const

function LightBand({ stops }: { stops: readonly string[] }) {
  return <Svg width="100%" height="100%" accessible={false}>
    <Defs><LinearGradient id="cabin-colors" x1="0%" x2="100%" y1="0%" y2="0%">
      {stops.map((color, i) => <Stop key={i} offset={i / (stops.length - 1)} stopColor={color} />)}
    </LinearGradient></Defs>
    <Rect width="100%" height="100%" fill="url(#cabin-colors)" />
  </Svg>
}

function Cabin({ colors }: { colors: readonly string[] }) {
  const c = useAuralis()
  return <View style={[s.cabin, { backgroundColor: c.raised, borderRadius: Math.min(20, c.radius) }]}
    accessible accessibilityLabel="座舱氛围灯预览">
    {colors.length > 0 && <View style={[StyleSheet.absoluteFill, { opacity: 0.75 }]}>
      {colors.length === 1 ? <View style={{ flex: 1, backgroundColor: colors[0] }} /> : <LightBand stops={colors} />}
    </View>}
    <Image source={c.isDark ? require('@/resources/auralis/ambience/cabin-dark.webp') : require('@/resources/auralis/ambience/cabin-light.webp')}
      style={[StyleSheet.absoluteFill, s.artwork]} resizeMode="cover" accessible={false} />
  </View>
}

function AmbientToggle({ label, detail, value, disabled, onChange }: {
  label: string, detail: string, value: boolean, disabled?: boolean, onChange: (value: boolean) => void,
}) {
  const c = useAuralis()
  return <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityHint={detail}
    accessibilityState={{ checked: value, disabled }} disabled={disabled} onPress={() => { onChange(!value) }}
    style={({ pressed }) => [s.switchRow, { backgroundColor: pressed ? c.raised : 'transparent', borderRadius: Math.min(14, c.radius) }]}>
    <View style={s.label}>
      <Text style={[s.control, { color: c.text }]}>{label}</Text>
      <Text accessibilityLiveRegion="polite" style={[s.detail, { color: c.muted }]}>{detail}</Text>
    </View>
    <View pointerEvents="none" importantForAccessibility="no-hide-descendants">
      <Switch accessible={false} value={value} thumbColor={value ? c.gold : c.muted} trackColor={{ false: c.border, true: c.raised }} />
    </View>
  </Pressable>
}

export default function AmbientLight({ initiallyOpen = false, hideEntry = false, onClose }: { initiallyOpen?: boolean, hideEntry?: boolean, onClose?: () => void } = {}) {
  const c = useAuralis()
  const [open, setOpen] = useState(initiallyOpen)
  const [staticMode, setStaticMode] = useState<Exclude<Mode, 'gradient'>>('color')
  const enabled = useSettingValue('ambientLight.gradientEnabled')
  const mode = enabled ? 'gradient' : staticMode
  const setMode = (next: Mode) => {
    if (next !== 'gradient') setStaticMode(next)
    updateSetting({ 'ambientLight.gradientEnabled': next === 'gradient' })
  }
  const palette = useSettingValue('ambientLight.palette') === 'kx' ? 'kx' : 'ex'
  const preset = useSettingValue('ambientLight.preset')
  const customEx = useSettingValue('ambientLight.customEx')
  const customKx = useSettingValue('ambientLight.customKx')
  const custom = palette === 'ex' ? customEx : customKx
  const [rgb, setRgb] = useState<string | null>(null)
  const [theme, setTheme] = useState(0)
  return <>
    {!hideEntry && <Pressable accessibilityRole="button" accessibilityLabel="氛围灯" onPress={() => { setOpen(true) }}
      style={({ pressed }) => [s.entry, { borderColor: c.border, borderRadius: c.radius, backgroundColor: c.surface, opacity: pressed ? 0.75 : 1 }]}>
      <View style={s.entryPreview}><Cabin colors={getAmbientStops(palette, preset, custom).map(index => ambientColors[palette][index])} /></View>
      <View style={s.label}>
        <Text style={[s.title, { color: c.text }]}>氛围灯</Text>
        <Text style={[s.detail, { color: c.muted }]}>原车主题 · 渐变 · 音乐律动</Text>
      </View>
      <Glyph name="chevron-right" color={c.muted} />
    </Pressable>}
    <Sheet visible={open} title="氛围灯" onClose={() => { setOpen(false); onClose?.() }} wide>
      {open && <Panel {...{ mode, setMode, palette, rgb, setRgb, theme, setTheme, preset, custom }} />}
    </Sheet>
  </>
}

function Panel({ mode, setMode, palette, rgb, setRgb, theme, setTheme, preset, custom }: {
  mode: Mode, setMode: (value: Mode) => void, palette: AmbientPalette,
  rgb: string | null, setRgb: (value: string | null) => void,
  theme: number, setTheme: (value: number) => void, preset: number, custom: string,
}) {
  const c = useAuralis()
  const lxPlaying = useIsPlay()
  const { playback } = useOneOsPlayback()
  const playing = playback ? !!(playback.connected && playback.playing) : lxPlaying
  const [foreground, setForeground] = useState(AppState.currentState === 'active')
  const [hardware, setHardware] = useState<AmbientHardware | null | undefined>()
  const [connectionError, setConnectionError] = useState<string>()
  const [power, setPower] = useState(true)
  const rhythm = useSettingValue('ambientLight.rhythm')
  const live = useSyncExternalStore(subscribeAmbientGradient, getAmbientGradient)
  const [current, setCurrent] = useState<string>()
  const [audioError, setAudioError] = useState(false)
  const [outputError, setOutputError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const dragging = useRef(false)
  const activePalette = useRef(palette)
  const colors = ambientColors[palette]
  const matchingColor = rgb == null ? -1 : colors.indexOf(rgb)
  const color = matchingColor === -1 ? ambientDefaultColor[palette] : matchingColor
  const stops = useMemo(() => getAmbientStops(palette, preset, custom), [palette, preset, custom])
  const canColor = hardware?.colorControl === true
  const canGradient = canColor && hardware?.dynamic === true
  const preview = mode === 'gradient' && foreground && hardware !== undefined && !canGradient
  const currentColor = canGradient ? live.color : current
  const showCabin = mode === 'gradient' ? currentColor ? [currentColor] : stops.map(index => colors[index])
    : power ? [mode === 'theme' ? ambientThemes[theme].color : colors[color]] : []

  useEffect(() => {
    const app = AppState.addEventListener('change', state => { setForeground(state === 'active') })
    return () => { app.remove() }
  }, [])

  useEffect(() => {
    if (!foreground) return
    let mounted = true
    setHardware(undefined)
    setConnectionError(undefined)
    void (ambientControl?.connect() ?? Promise.resolve(null)).then(state => {
      if (!mounted) return
      setHardware(state)
      if (!state) return
      if (state.power != null) setPower(state.power)
      if (state.rgb != null) setRgb('#' + state.rgb.toString(16).padStart(6, '0'))
      if (state.theme != null && ambientThemes[state.theme]) setTheme(state.theme)
    }).catch((error: unknown) => {
      if (!mounted) return
      setHardware(null)
      if (error instanceof Error) setConnectionError(error.message)
    })
    return () => { mounted = false }
  }, [foreground, setRgb, setTheme])

  useEffect(() => {
    setCurrent(undefined)
    setAudioError(false)
    if (preview) return runAmbientGradient(colors, stops, rhythm && playing, false, setCurrent, setAudioError)
  }, [preview, stops, rhythm, playing, colors])

  const send = (operation: number, value: number) => {
    if (!hardware || !ambientControl || (operation === 1 && !canColor) ||
      (operation === 2 && !hardware.themeControl) || (operation === 0 && hardware.power == null)) return
    setBusy(true)
    setOutputError(undefined)
    void ambientControl.command(operation, value).catch((error: unknown) => {
      setOutputError(error instanceof Error ? error.message : '原车未确认灯光操作')
    }).finally(() => { setBusy(false) })
  }
  const commitColor = (index: number) => {
    if (activePalette.current !== palette) return
    const value = Math.max(0, Math.min(colors.length - 1, Math.round(index)))
    setRgb(colors[value])
    setPower(true)
    send(1, ambientRgb(colors[value]))
  }
  const toggle = (value: boolean) => {
    setOutputError(undefined)
    setPower(value)
    if (!value) send(0, 0)
    else if (mode === 'theme') send(2, theme)
    else send(1, ambientRgb(colors[color]))
  }
  const choosePalette = (next: AmbientPalette) => {
    if (next === palette) return
    activePalette.current = next
    dragging.current = false
    setCurrent(undefined)
    setOutputError(undefined)
    updateSetting({ 'ambientLight.palette': next })
  }
  const status = outputError ?? (hardware === undefined ? '正在检查原车灯光…'
    : !hardware ? '屏幕预览 · ' + (connectionError ?? '设备未提供原车氛围灯接口')
    : mode === 'theme' && !hardware.themeControl ? '屏幕预览 · 原车未提供灯光主题控制'
    : mode !== 'theme' && !canColor ? '屏幕预览 · 原车未提供灯光颜色控制'
    : mode === 'gradient' && !canGradient ? '屏幕渐变预览 · 车机暂未提供可恢复的灯光状态'
    : mode === 'gradient' && live.status === 'factory' ? '原车音乐模式已接管灯光'
    : mode === 'gradient' ? live.error ?? (live.status === 'running' ? '渐变联动中 · 退出面板后继续' : '正在启用渐变联动…')
    : '已连接原车灯光')

  return <View style={s.panel}>
    <Cabin colors={showCabin} />
    <View style={s.row}>
      {modes.map(item => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: mode === item.id, disabled: busy }} disabled={busy}
        onPress={() => { setMode(item.id); setOutputError(undefined) }}
        style={[s.segment, { borderRadius: Math.min(14, c.radius), backgroundColor: mode === item.id ? c.gold : c.raised }]}>
        <Text style={[s.control, { color: mode === item.id ? c.onGold : c.text }]}>{item.label}</Text>
      </Pressable>)}
    </View>
    {mode !== 'theme' && <View style={s.row} accessibilityLabel="灯光色表">
      {palettes.map(item => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: palette === item.id, disabled: busy }} disabled={busy}
        onPress={() => { choosePalette(item.id) }}
        style={[s.segment, { borderRadius: Math.min(14, c.radius), backgroundColor: palette === item.id ? c.gold : c.raised }]}>
        <Text style={[s.control, { color: palette === item.id ? c.onGold : c.text }]}>{item.label}</Text>
      </Pressable>)}
    </View>}
    {mode === 'gradient'
      ? <Text accessibilityLiveRegion="polite" style={[s.detail, { color: c.muted }]}>{status}</Text>
      : <AmbientToggle label="座舱灯光" detail={status} value={power}
        disabled={busy || hardware === undefined} onChange={toggle} />}
    {mode === 'color' && <View style={s.colorRail}>
      <View style={[s.strip, { top: 8, bottom: 8 }]}><LightBand stops={colors} /></View>
      <NativeSeekBar key={palette} style={s.slider} accessibilityLabel="纯色选择" minimumValue={0} maximumValue={colors.length - 1}
        step={1} value={color} disabled={busy} thumbTintColor="#ffffff" minimumTrackTintColor="transparent" maximumTrackTintColor="transparent"
        onRNCSliderSlidingStart={() => { dragging.current = true }}
        onChange={({ nativeEvent }) => { if (nativeEvent.fromUser && activePalette.current === palette) { if (dragging.current) setRgb(colors[nativeEvent.value]); else commitColor(nativeEvent.value) } }}
        onRNCSliderSlidingComplete={({ nativeEvent }) => { dragging.current = false; commitColor(nativeEvent.value) }} />
    </View>}
    {mode === 'theme' && <View style={[s.row, { flexWrap: 'wrap' }]}>
      {ambientThemes.map((item, index) => <Pressable key={item.name} accessibilityRole="button" accessibilityLabel={item.name + '色原车主题'}
        accessibilityState={{ selected: index === theme, disabled: busy }} disabled={busy} style={s.swatch}
        onPress={() => { setTheme(index); setPower(true); send(2, index) }}>
        <View style={[s.dot, { backgroundColor: item.color, borderColor: index === theme ? c.text : c.border }]} />
        <Text style={[s.detail, { color: c.text }]}>{item.name}</Text>
      </Pressable>)}
    </View>}
    {mode === 'gradient' && <>
      <View style={[s.row, s.wrap]}>
        {[...ambientGradients.map(item => item.name), '自定义'].map((name, index) => <Pressable key={name}
          accessibilityRole="button" accessibilityLabel={name + '渐变'}
          accessibilityState={{ selected: index === preset }} onPress={() => { updateSetting({ 'ambientLight.preset': index }) }}
          style={[s.palette, { borderColor: index === preset ? c.gold : c.border, borderRadius: Math.min(14, c.radius) }]}>
          <View style={s.sample}><LightBand stops={getAmbientStops(palette, index, custom).map(stop => colors[stop])} /></View>
          <Text style={[s.control, { color: index === preset ? c.gold : c.text }]}>{name}</Text>
        </Pressable>)}
      </View>
      {preset === customAmbientPreset && <CustomGradient key={palette} palette={palette} stops={stops} />}
      <AmbientToggle label="音乐律动" value={rhythm} onChange={value => { updateSetting({ 'ambientLight.rhythm': value }) }}
        detail={rhythm && playing && (canGradient ? live.audioError : audioError) ? '频谱暂不可用，保持匀速渐变'
          : !playing ? '暂停时匀速渐变' : '低频鼓点轻推色彩过渡'} />
    </>}
  </View>
}

function CustomGradient({ palette, stops }: { palette: AmbientPalette, stops: readonly number[] }) {
  const c = useAuralis()
  const [slot, setSlot] = useState<number>()
  const colors = ambientColors[palette]
  const save = (next: readonly number[]) => {
    updateSetting({ [ambientCustomKey(palette)]: next.join(',') })
    setSlot(undefined)
  }
  return <View style={[s.custom, { borderTopColor: c.border }]}>
    <View style={[s.row, s.wrap]}>
      {stops.map((index, i) => <Pressable key={i} accessibilityRole="button" accessibilityLabel={`编辑第 ${i + 1} 色`}
        accessibilityState={{ selected: slot === i }} onPress={() => { setSlot(slot === i ? undefined : i) }}
        style={[s.stop, { borderColor: slot === i ? c.gold : c.border, backgroundColor: c.raised }]}>
        <View style={[s.smallDot, { backgroundColor: colors[index] }]} />
        <Text style={[s.detail, { color: c.text }]}>{i + 1}</Text>
      </Pressable>)}
      {stops.length < maxAmbientStops && <Pressable accessibilityRole="button" accessibilityLabel="添加渐变颜色"
        onPress={() => { setSlot(stops.length) }} style={[s.stop, { borderColor: slot === stops.length ? c.gold : c.border }]}>
        <Glyph name="add" color={c.text} />
      </Pressable>}
    </View>
    {slot != null && <>
      <Text style={[s.detail, { color: c.muted }]}>{slot === stops.length ? '从色卡添加颜色' : `从色卡替换第 ${slot + 1} 色`}</Text>
      <View style={s.colorGrid}>
        {colors.map((color, index) => <Pressable key={index} accessibilityRole="button"
          accessibilityLabel={`色卡第 ${index + 1} 色 ${color}`}
          accessibilityState={{ selected: stops[slot] === index }} onPress={() => {
            save(slot === stops.length ? [...stops, index] : stops.map((value, i) => i === slot ? index : value))
          }} style={s.colorCell}>
          <View style={[s.colorDot, { backgroundColor: color, borderColor: stops[slot] === index ? c.text : c.border }]} />
        </Pressable>)}
      </View>
      {slot < stops.length && stops.length > 2 && <Pressable accessibilityRole="button"
        onPress={() => { save(stops.filter((_, index) => index !== slot)) }} style={s.remove}>
        <Text style={[s.control, { color: c.text }]}>删除第 {slot + 1} 色</Text>
      </Pressable>}
    </>}
  </View>
}

const s = StyleSheet.create({
  entry: { flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 76, padding: 12, marginTop: 14, borderWidth: 1 },
  entryPreview: { width: 84 },
  label: { flex: 1, gap: 3 },
  title: { fontSize: 18, fontWeight: '700' },
  detail: { fontSize: 14, lineHeight: 21 },
  control: { fontSize: 16, fontWeight: '600' },
  panel: { gap: 14, paddingTop: 4 },
  cabin: { width: '100%', aspectRatio: 2.45, overflow: 'hidden' },
  artwork: { width: '100%', height: '100%' },
  row: { flexDirection: 'row', gap: 8 },
  wrap: { flexWrap: 'wrap' },
  segment: { flex: 1, minHeight: 48, padding: 5, alignItems: 'center', justifyContent: 'center' },
  switchRow: { flexDirection: 'row', minHeight: 52, alignItems: 'center', gap: 10 },
  colorRail: { height: 52, justifyContent: 'center' },
  strip: { position: 'absolute', left: 0, right: 0, borderRadius: 11, overflow: 'hidden' },
  slider: { height: 48, width: '100%' },
  swatch: { flex: 1, minWidth: 48, minHeight: 56, gap: 4, alignItems: 'center', justifyContent: 'center' },
  dot: { height: 29, width: 29, borderRadius: 15, borderWidth: 2 },
  palette: { flex: 1, minWidth: 66, minHeight: 66, borderWidth: 1, padding: 8, gap: 5, alignItems: 'center', justifyContent: 'center' },
  sample: { width: '100%', height: 15, borderRadius: 5, overflow: 'hidden' },
  custom: { gap: 8, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12 },
  stop: { flexDirection: 'row', minHeight: 48, minWidth: 48, alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 6, borderWidth: 1, borderRadius: 12 },
  smallDot: { width: 16, height: 16, borderRadius: 8 },
  colorGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  colorCell: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  colorDot: { width: 32, height: 32, borderRadius: 16, borderWidth: 2 },
  remove: { minHeight: 48, justifyContent: 'center', alignSelf: 'flex-start' },
})
