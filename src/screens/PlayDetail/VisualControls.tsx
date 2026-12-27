import { useEffect, useMemo, useRef, useState } from 'react'
import { Linking, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native'
import { usePlaybackAppearance } from './playbackAppearance'
import { useSettingValue } from '@/store/setting/hook'
import { updateSetting } from '@/core/common'
import { setPlaybackRate, setVolume, updateMetaData } from '@/plugins/player'
import { setPlaybackRate as setLyricPlaybackRate } from '@/core/lyric'
import playerState from '@/store/player/state'
import { toast } from '@/utils/tools'
import { useAuralis } from '@/theme/auralis'
import { PlayerAction as Action, Choice, Sheet } from '../Home/Auralis/Primitives'
import Glyph from '@/components/common/PlayerGlyph'
import NativeSeekBar from './NativeSeekBar'
import LocalLyricControls from './LocalLyricControls'
import LyricAppearanceControls from './LyricAppearanceControls'
import { openFontLibrary } from './FontLibrary'
import type { useVisualRecovery } from './useVisualRecovery'
import { PlayerVisualEffects } from '@/plugins/features/views'
import { useVisualSignal, type VisualSignal } from '@/plugins/features/visualSignal'
import { CoverRing } from '@/plugins/features/views'
import { pluginReady, useInstalledPlugins, visualPlugin } from '@/plugins/features'
import { usePluginChoice } from '@/plugins/features/PluginSlot'
import { VISUAL_MODES, VISUAL_PALETTES, visualColor, visualColors, visualMode, visualNumber } from './visualEffects'

export function usePlayerVisualSettings() {
  useInstalledPlugins()
  const c = useAuralis()
  const appearance = usePlaybackAppearance()
  const savedMode = visualMode(useSettingValue('player.visual.mode'))
  const palette = useSettingValue('player.visual.palette')
  const colorA = useSettingValue('player.visual.colorA'), colorB = useSettingValue('player.visual.colorB')
  const gain = visualNumber(useSettingValue('player.visual.gain'), 1, 0.25, 2.5)
  const smoothing = visualNumber(useSettingValue('player.visual.smoothing'), 90, 0, 240)
  const opacity = visualNumber(useSettingValue('player.visual.opacity'), 0.45, 0.1, 0.7)
  const glow = useSettingValue('player.visual.glow'), touch = useSettingValue('player.visual.touch')
  const colors = useMemo(() => visualColors(palette, c.gold, colorA, colorB), [palette, c.gold, colorA, colorB])
  const mode = appearance.low || savedMode !== 'off' && !pluginReady(visualPlugin(savedMode)!) ? 'off' : savedMode
  return { mode, palette, colorA, colorB, gain, smoothing, opacity, glow: appearance.low ? false : glow, touch, colors }
}
export type PlayerVisualSettings = ReturnType<typeof usePlayerVisualSettings>

export function VisualSlider({ label, value, min, max, step, text, onCommit }: {
  label: string, value: number, min: number, max: number, step: number, text: string, onCommit: (value: number) => void,
}) {
  const c = useAuralis(), dragging = useRef(false)
  return <View style={{ paddingVertical: 12 }}>
    <View style={s.row}><Text style={[s.label, { color: c.text, flex: 1 }]}>{label}</Text><Text style={{ color: c.muted, fontSize: 15 }}>{text}</Text></View>
    <NativeSeekBar accessibilityLabel={label} accessibilityRole="adjustable" accessibilityValue={{ min, max, now: value }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={event => { onCommit(Math.max(min, Math.min(max, value + (event.nativeEvent.actionName === 'increment' ? step : -step)))) }}
      style={{ width: '100%', height: 48 }} minimumValue={min} maximumValue={max} step={step} value={value} lowerLimit={min} upperLimit={max}
      minimumTrackTintColor={c.gold} maximumTrackTintColor={c.muted} thumbTintColor={c.gold}
      onRNCSliderSlidingStart={() => { dragging.current = true }}
      onChange={event => { if (event.nativeEvent.fromUser && !dragging.current) onCommit(event.nativeEvent.value) }}
      onRNCSliderSlidingComplete={event => { dragging.current = false; onCommit(event.nativeEvent.value) }} />
  </View>
}

function Toggle({ label, detail, value, onChange }: { label: string, detail: string, value: boolean, onChange: (value: boolean) => void }) {
  const c = useAuralis()
  return <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: value }} onPress={() => { onChange(!value) }} style={({ pressed }) => [s.toggle, { backgroundColor: pressed ? c.raised : 'transparent', borderColor: c.border }]}>
    <View style={{ flex: 1 }}><Text style={[s.label, { color: c.text }]}>{label}</Text><Text style={[s.detail, { color: c.muted }]}>{detail}</Text></View>
    <View pointerEvents="none"><Switch accessible={false} value={value} trackColor={{ false: c.border, true: c.gold }} thumbColor={value ? c.onGold : c.muted} /></View>
  </Pressable>
}

type ControlsProps = {
  visible: boolean, onClose: () => void, settings: PlayerVisualSettings, signal: VisualSignal, status: string,
  onEnterLyrics?: () => void, onChooseLyrics: () => void,
  recovery: ReturnType<typeof useVisualRecovery>,
}

export default function VisualControls(props: ControlsProps) {
  return <Sheet visible={props.visible} title="视效控制台" onClose={props.onClose}>
    <VisualControlContent settings={props.settings} signal={props.signal} status={props.status} player={props} />
  </Sheet>
}

export function AppearanceVisualOptions() {
  const settings = usePlayerVisualSettings()
  const signal = useVisualSignal(false, settings.smoothing)
  return <VisualControlContent settings={settings} signal={signal} status={settings.mode === 'particle-lyrics' ? '左滑下一首、右滑上一首，粒子显示新歌歌词' : settings.mode === 'cover-ring' ? '应用到播放器封面区' : '应用到播放器背景'} />
}

function VisualControlContent({ settings: v, signal, status, player }: {
  settings: PlayerVisualSettings, signal: VisualSignal, status: string, player?: ControlsProps,
}) {
  const choose = usePluginChoice()
  const c = useAuralis()
  const visible = player?.visible ?? true
  const recovery = player?.recovery
  const [tab, setTab] = useState('visual')
  const [width, setWidth] = useState(280)
  const [a, setA] = useState(v.colorA), [b, setB] = useState(v.colorB)
  const font = useSettingValue('playDetail.vertical.style.lrcFontSize')
  const volume = useSettingValue('player.volume'), playbackRate = useSettingValue('player.playbackRate')
  useEffect(() => { if (visible) { setA(v.colorA); setB(v.colorB) } }, [visible, v.colorA, v.colorB])
  const title = (text: string) => <Text accessibilityRole="header" style={{ color: c.text, fontSize: 18, fontWeight: '600', marginTop: 22, marginBottom: 12 }}>{text}</Text>
  return <>
    <View style={[s.tabs, { backgroundColor: c.raised, borderRadius: Math.min(18, c.radius) }]} accessibilityRole="tablist">
      {(player ? [['visual', '可视化'], ['lyrics', '歌词'], ['advanced', '高级']] : [['visual', '可视化'], ['advanced', '响应设置']]).map(([id, name]) => <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: tab === id }} onPress={() => { setTab(id) }} style={[s.tab, { backgroundColor: tab === id ? c.gold : 'transparent', borderRadius: Math.min(14, c.radius) }]}><Text style={{ fontSize: 16, color: tab === id ? c.onGold : c.text, fontWeight: tab === id ? '700' : '400' }}>{name}</Text></Pressable>)}
    </View>
    {tab === 'visual' ? <>
      <View onLayout={event => { setWidth(event.nativeEvent.layout.width) }} style={{ height: 136, marginTop: 16, overflow: 'hidden', borderRadius: Math.min(18, c.radius), backgroundColor: c.background }}>
        {visible && (recovery?.allowed ?? true) && (v.mode === 'cover-ring'
          ? <CoverRing width={width} height={136} preview />
          : v.mode === 'particle-lyrics' ? <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 }}>
            <Glyph name="flare" size={30} color={c.gold} /><Text style={{ color: c.text, textAlign: 'center', fontSize: 15, lineHeight: 23, marginTop: 8 }}>左滑下一首 · 右滑上一首{`\n`}粒子飞出并聚成新歌歌词</Text>
          </View> : <PlayerVisualEffects width={width} height={136} signal={signal} mode={v.mode} colors={v.colors} gain={v.gain} glow={v.glow} opacity={1} preview sample={!player} />)}
        {recovery?.blocked && <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: c.text, fontSize: 16 }}>启动保护已暂停当前视效</Text></View>}
        {v.mode === 'off' && <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><Glyph name="music-note" color={c.muted} size={30} /><Text style={{ color: c.muted, fontSize: 15, marginTop: 8 }}>选择一种视效，开始聆听</Text></View>}
      </View>
      {recovery?.blocked
        ? <Choice label="重试当前视效" detail="重新启用已暂停的效果" onPress={() => { void recovery.retry().catch(() => toast('视效重试失败')) }} />
        : <View style={[s.row, { minHeight: 48, marginTop: 4 }]}><Text accessibilityLiveRegion="polite" style={{ color: c.muted, fontSize: 14, lineHeight: 21, flex: 1 }}>{status}</Text>{signal.error && v.mode !== 'off' && v.mode !== 'cover-ring' && v.mode !== 'particle-lyrics' && <Action label="重试音频分析" icon="refresh" onPress={signal.retry} />}</View>}
      {v.mode !== 'cover-ring' && v.mode !== 'particle-lyrics' && signal.error?.includes('权限') && <Choice label="打开权限设置" detail="在系统设置中允许音频分析，返回后自动重试" onPress={() => { void Linking.openSettings() }} />}
      <View style={s.modes}>{VISUAL_MODES.map(item => <Pressable key={item.id} accessibilityRole="radio" accessibilityLabel={`${item.name}视效`} accessibilityState={{ checked: v.mode === item.id }} onPress={() => { choose(visualPlugin(item.id), () => { updateSetting({ 'player.visual.mode': item.id }) }) }} style={({ pressed }) => [s.mode, { borderRadius: Math.min(18, c.radius), backgroundColor: v.mode === item.id ? c.raised : c.background, borderColor: v.mode === item.id ? c.gold : c.border, opacity: pressed ? 0.7 : 1 }]}>
        <View style={[s.row, { justifyContent: 'space-between' }]}><Glyph name={item.icon} color={v.mode === item.id ? c.gold : c.muted} size={28} />{v.mode === item.id && <Glyph name="check-circle" color={c.gold} size={20} />}</View>
        <Text style={{ color: c.text, fontSize: 18, fontWeight: '600', marginTop: 10 }}>{item.name}</Text><Text style={[s.detail, { color: c.muted }]}>{item.detail}</Text>
      </Pressable>)}</View>
      {title('视效配色')}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{VISUAL_PALETTES.map(item => {
        const colors = visualColors(item.id, c.gold, v.colorA, v.colorB), selected = item.id === v.palette
        return <Pressable key={item.id} accessibilityRole="radio" accessibilityLabel={`${item.name}配色`} accessibilityState={{ checked: selected }} onPress={() => { updateSetting({ 'player.visual.palette': item.id }) }} style={[s.swatch, { borderColor: selected ? c.gold : c.border, borderRadius: Math.min(14, c.radius), backgroundColor: selected ? c.raised : c.background }]}>
          <View style={{ flexDirection: 'row' }}><View style={[s.color, { backgroundColor: colors[0] }]} /><View style={[s.color, { backgroundColor: colors[1], marginLeft: -4 }]} /></View><Text style={{ color: c.text, fontSize: 14 }}>{item.name}</Text>
        </Pressable>
      })}</View>
      {v.palette === 'custom' && <View style={{ marginTop: 16, gap: 10 }}>
        <View style={s.row}>{[[a, setA, '起始颜色'], [b, setB, '结束颜色']].map(([value, set, label]) => <TextInput key={label as string} accessibilityLabel={label as string} value={value as string} onChangeText={set as (value: string) => void} autoCapitalize="none" autoCorrect={false} maxLength={7} placeholder="#52e2d0" placeholderTextColor={c.muted} selectionColor={c.gold} style={{ minHeight: 54, flex: 1, paddingHorizontal: 12, color: c.text, fontSize: 17, borderRadius: 12, borderWidth: 1, borderColor: c.border, backgroundColor: c.background }} />)}</View>
        <Text style={{ color: c.muted, fontSize: 14 }}>输入 # 加六位十六进制颜色，只改变视效配色。</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="应用自定义配色" accessibilityState={{ disabled: !visualColor(a) || !visualColor(b) }} disabled={!visualColor(a) || !visualColor(b)} onPress={() => { updateSetting({ 'player.visual.colorA': visualColor(a)!, 'player.visual.colorB': visualColor(b)! }) }} style={({ pressed }) => ({ minHeight: 54, justifyContent: 'center', alignItems: 'center', borderRadius: Math.min(16, c.radius), backgroundColor: c.gold, opacity: !visualColor(a) || !visualColor(b) ? 0.4 : pressed ? 0.7 : 1 })}><Text style={{ color: c.onGold, fontSize: 17, fontWeight: '600' }}>应用自定义配色</Text></Pressable>
      </View>}
      <Toggle label="柔光" detail="让光晕随音乐能量变化" value={v.glow} onChange={value => { updateSetting({ 'player.visual.glow': value }) }} />
      <Toggle label="触摸波纹" detail="轻触播放器产生涟漪，滑动和拖动不触发" value={v.touch} onChange={value => { updateSetting({ 'player.visual.touch': value }) }} />
    </> : tab === 'lyrics' && player ? <>
      {title('歌词与音乐，一起沉浸')}
      {player.onEnterLyrics && <Choice label="进入沉浸歌词" onPress={player.onEnterLyrics} />}
      <Choice label="选择沉浸效果" detail="歌词样式与 Mineradio 特效" onPress={player.onChooseLyrics} />
      <VisualSlider label="播放器歌词字号" value={font / 10} min={18} max={34} step={1} text={`${font / 10}`} onCommit={value => { updateSetting({ 'playDetail.vertical.style.lrcFontSize': value * 10 }) }} />
      {visible && <LyricAppearanceControls onOpenFonts={() => { player.onClose(); openFontLibrary() }} />}
      {visible && <LocalLyricControls />}
      <Text style={[s.detail, { color: c.muted }]}>沉浸歌词保留自己的样式与等待时间，视效设置不会改变全局主题。</Text>
    </> : <>
      {player && <>{title('播放控制')}
      <VisualSlider label="播放音量" value={Math.round(volume * 100)} min={0} max={100} step={1} text={`${Math.round(volume * 100)}%`} onCommit={value => { void setVolume(value / 100).then(() => { updateSetting({ 'player.volume': value / 100 }) }).catch(() => { toast('音量调整失败，请在播放后重试') }) }} />
      <VisualSlider label="播放速度" value={playbackRate} min={0.6} max={2} step={0.05} text={`${playbackRate.toFixed(2)}×`} onCommit={value => { const rate = Number(value.toFixed(2)); void setPlaybackRate(rate).then(() => { updateSetting({ 'player.playbackRate': rate }); void setLyricPlaybackRate(rate); void updateMetaData(playerState.musicInfo, playerState.isPlay, playerState.lastLyric, true) }).catch(() => { toast('速度调整失败，请在播放后重试') }) }} />
      </>}
      {title('视效响应')}
      <VisualSlider label="响应强度" value={v.gain} min={0.25} max={2.5} step={0.05} text={`${v.gain.toFixed(2)}×`} onCommit={value => { updateSetting({ 'player.visual.gain': value }) }} />
      <VisualSlider label="平滑过渡" value={v.smoothing} min={0} max={240} step={10} text={`${v.smoothing} 毫秒`} onCommit={value => { updateSetting({ 'player.visual.smoothing': value }) }} />
      <VisualSlider label="背景视效亮度" value={v.opacity} min={0.1} max={0.7} step={0.05} text={`${Math.round(v.opacity * 100)}%`} onCommit={value => { updateSetting({ 'player.visual.opacity': value }) }} />
      <Choice label="恢复视效默认设置" detail="关闭可视化、跟随主题；保留播放与歌词设置" onPress={() => { updateSetting({ 'player.visual.mode': 'off', 'player.visual.palette': 'theme', 'player.visual.colorA': '#52e2d0', 'player.visual.colorB': '#6b8fff', 'player.visual.gain': 1, 'player.visual.smoothing': 90, 'player.visual.opacity': 0.45, 'player.visual.glow': true, 'player.visual.touch': true }) }} />
      <Text style={[s.detail, { color: c.muted, paddingVertical: 16 }]}>波形和频谱随当前播放的音频变化。暂停、切到后台、权限不可用或系统减少动画时停止动态视效。</Text>
    </>}
  </>
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tabs: { flexDirection: 'row', padding: 4, gap: 8 }, tab: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  modes: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 }, mode: { width: '47%', flexGrow: 1, minHeight: 116, padding: 14, borderWidth: 1 },
  label: { fontSize: 17 }, detail: { fontSize: 14, lineHeight: 21, marginTop: 6 },
  swatch: { minHeight: 54, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1 }, color: { width: 18, height: 18, borderRadius: 9 },
  toggle: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
})
