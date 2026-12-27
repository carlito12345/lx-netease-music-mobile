import React, { useEffect, type ReactNode } from 'react'
import { BackHandler, Image, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { NativeAtmosphere, NativeVisualEffect, NativeRecommendationWall, NativeQueueCovers } from './NativeEffects'
import { updateSetting } from '@/core/common'
import { playNext, playPrev, togglePlay } from '@/core/player/player'
import { getLyricLineAtTime, useLrcPlay, useLrcSet } from '@/plugins/lyric'
import { useIsPlay, usePlayerMusicInfo, useProgress } from '@/store/player/hook'
import { useSettingValue } from '@/store/setting/hook'
import { useAuralis } from '@/theme/auralis'
import { toast } from '@/utils/tools'
import { type Recommendation } from '@/core/recommendations'
import { type LyricPalette, type LyricStyle, type RippleMaterial } from '@/screens/PlayDetail/lyricStyles'
import { type VisualMode } from '@/screens/PlayDetail/visualEffects'
import { type VisualSignal, type VisualTouch } from './visualSignal'
import RecordArtwork from '@/screens/Home/Auralis/RecordArtwork'
import { Choice, PlayerAction, Sheet } from '@/screens/Home/Auralis/Primitives'
import OemEqualizer from '@/screens/Home/Auralis/OemEqualizer'
import { ensurePlugin, installedPlugin, installPlugin, usePlugins } from './index'
import { runtimeError, runtimeFailed, runtimeSpec, usePluginView } from './runtime'
import { lyricPlugin, externalPlugin, visualPlugin, WALL_PLUGIN, EQ_PLUGIN } from './ids'
import { resolveExternalEffect } from '@/screens/PlayDetail/immersiveEffects'
import { usePluginChoice } from './PluginSlot'
import { useSceneEffectsReady } from '@/components/common/SceneEffects'

export function useImmersivePlugin() {
  const style = useSettingValue('ui.immersiveLyricStyle'), material = useSettingValue('ui.immersiveRippleMaterial')
  const effect = resolveExternalEffect(useSettingValue('ui.immersiveExternalEffect'))
  return effect ? externalPlugin(effect.engine, effect.mode) : lyricPlugin(style, material)
}

class FeatureBoundary extends React.Component<{ id: string, children: ReactNode, fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() { runtimeFailed(this.props.id); console.warn('[LXPlugin] component paused', this.props.id) }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}
function Feature({ id, name, props, fallback = null }: { id: string, name: string, props: Record<string, any>, fallback?: ReactNode }) {
  const ViewComponent = usePluginView(id, name), item = installedPlugin(id)
  if (!ViewComponent) return <>{fallback}</>
  return <FeatureBoundary key={`${id}:${item?.version}:${runtimeSpec(id)?.token}`} id={id} fallback={fallback}><ViewComponent {...props} /></FeatureBoundary>
}
export function OptionalLyricInk({ fallback, ...props }: { selected: boolean, fallback: ReactNode } & Record<string, any>) {
  const effect = useSettingValue('player.lyrics.animation')
  const ready = useSceneEffectsReady()
  return !ready || effect === 'off' || !props.selected ? <>{fallback}</> : <Feature id={effect === 'kinetic' ? 'visual.lyric-kinetic' : 'visual.lyric-highlight'} name="LyricWordEffect" props={props} fallback={fallback} />
}
function RuntimeNotice({ id, title }: { id: string, title: string }) {
  const c = useAuralis(), state = usePlugins(), item = installedPlugin(id), error = runtimeError(id)
  const updating = !!item && !runtimeSpec(id), busy = state.pending.includes(id), progress = state.progressById[id]
  const open = async () => {
    if (updating) await installPlugin(id)
    await ensurePlugin(id)
  }
  return <View style={{ paddingVertical: 12, gap: 8 }}>
    <Text style={{ color: c.muted, fontSize: 15, lineHeight: 23 }}>{error ?? (item ? updating ? '此插件需要更新后使用。个人设置已保留。' : '正在打开已下载的插件…' : '下载后使用此功能，安装完成后支持离线使用。')}</Text>
    {(!item || updating || !!error) && <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy}
      onPress={() => { void open().catch(reason => { toast(reason instanceof Error ? reason.message : '插件暂时无法打开', 'long') }) }}
      style={({ pressed }) => ({ minHeight: 52, justifyContent: 'center', alignItems: 'center', backgroundColor: c.gold, borderRadius: Math.min(c.radius, 16), paddingHorizontal: 16, opacity: pressed || busy ? .65 : 1 })}>
      <Text style={{ color: c.onGold, fontSize: 16, fontWeight: '700' }}>{busy ? `正在下载 ${Math.round((progress?.fraction ?? 0) * 100)}%` : `${!item ? '下载' : updating ? '更新' : '重试'}${title}`}</Text>
    </Pressable>}
  </View>
}
function BaseLyrics() {
  const c = useAuralis(), lines = useLrcSet(), line = useLrcPlay(), progress = useProgress(), playing = useIsPlay()
  const index = playing ? line.line : getLyricLineAtTime(progress.nowPlayTime * 1000)
  return <Text style={{ color: c.gold, fontSize: 28, lineHeight: 44, textAlign: 'center', paddingVertical: 24 }}>{lines[index]?.text || '让音乐陪你出发'}</Text>
}
type ImmersiveProps = { componentId: string, systemWindow?: boolean, outsideWindow?: boolean, onExit?: () => void }
function BaseImmersive({ onExit = () => { updateSetting({ 'ui.immersivePlayer': false }) } }: ImmersiveProps) {
  const id = useImmersivePlugin()
  const c = useAuralis(), music = usePlayerMusicInfo(), playing = useIsPlay()
  useEffect(() => { const back = BackHandler.addEventListener('hardwareBackPress', () => { onExit(); return true }); return () => { back.remove() } }, [onExit])
  return <View style={{ flex: 1, backgroundColor: c.background, padding: 24 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}><PlayerAction label="退出沉浸歌词" icon="arrow-back" onPress={onExit} /><Text style={{ color: c.text, fontSize: 24, fontWeight: '700' }}>歌词</Text></View>
    <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingVertical: 24 }}>
      <Text style={{ color: c.text, fontSize: 24, textAlign: 'center', fontWeight: '700' }}>{music.name || '选择歌曲'}</Text>
      <Text style={{ color: c.muted, fontSize: 16, textAlign: 'center', marginTop: 8 }}>{music.singer}</Text>
      <BaseLyrics />
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 24, marginVertical: 16 }}>
        <PlayerAction label="上一首" icon="skip-previous" onPress={() => { void playPrev() }} /><PlayerAction label={playing ? '暂停' : '播放'} icon={playing ? 'pause' : 'play-arrow'} onPress={() => { void togglePlay() }} /><PlayerAction label="下一首" icon="skip-next" onPress={() => { void playNext() }} />
      </View>
      <RuntimeNotice id={id} title="当前歌词样式" />
    </ScrollView>
  </View>
}
export function ImmersiveLyricStage(props: ImmersiveProps) { const id = useImmersivePlugin(); return <Feature id={id} name="ImmersiveLyricStage" props={props} fallback={<BaseImmersive {...props} />} /> }
export function LyricAtmosphere(props: { palette: LyricPalette, style: LyricStyle, animate: boolean, pic?: string | null, material?: RippleMaterial }) {
  if (Platform.OS === 'android') return <NativeAtmosphere {...props} />
  return <Feature id={lyricPlugin(props.style, props.material)} name="LyricAtmosphere" props={props} fallback={<View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: props.palette.background }]} />} />
}
type VisualProps = { signal: VisualSignal, mode: VisualMode, colors: [string, string], gain: number, glow: boolean, opacity: number, touch?: VisualTouch, width: number, height: number, preview?: boolean, sample?: boolean, animate?: boolean }
export function PlayerVisualEffects(props: VisualProps) { const id = visualPlugin(props.mode); return Platform.OS === 'android' ? <NativeVisualEffect {...props} /> : id ? <Feature id={id} name="PlayerVisualEffects" props={props} /> : null }
type Cover = { id: string, title: string, picture?: string | number | null }
export function CoverRing(props: { width: number, height: number, current?: Cover, preview?: boolean, reduced?: boolean }) {
  if (Platform.OS === 'android' && installedPlugin('visual.cover-ring')) return <NativeQueueCovers {...props} />
  const size = Math.max(60, Math.min(props.width, props.height) * .75), picture = props.current?.picture
  return <Feature id="visual.cover-ring" name="CoverRing" props={props} fallback={<View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>{picture ? <Image source={typeof picture === 'number' ? picture : { uri: picture }} style={{ width: size, height: size, borderRadius: 18 }} /> : <RecordArtwork size={size} square />}</View>} />
}
type ParticleProps = { width: number, height: number, picture?: string | null, title: string, singer: string, caption: string, trackId: string | null, expectedLyric: string | null, onCoverStep: (direction: 'NEXT' | 'PREVIOUS') => Promise<string | null>, transport: ReactNode, tools: ReactNode, seek: ReactNode, active: boolean }
function BaseParticle(props: ParticleProps) {
  const c = useAuralis()
  return <View style={{ width: props.width, minHeight: props.height, justifyContent: 'center', paddingHorizontal: 24 }}>
    <Text style={{ color: c.text, fontSize: 26, fontWeight: '700' }}>{props.title}</Text><Text style={{ color: c.muted, fontSize: 16, marginTop: 8 }}>{props.singer}</Text>
    <BaseLyrics />{props.seek}{props.transport}{props.tools}<RuntimeNotice id="visual.particle-lyrics" title="粒子化歌词" />
  </View>
}
export function ParticleLyricStage(props: ParticleProps) { return <Feature id="visual.particle-lyrics" name="ParticleLyricStage" props={props} fallback={<BaseParticle {...props} />} /> }
type WallProps = { items: Recommendation[], width: number, maxSize: number, motion: boolean, busy: boolean, selected: number, onSelect: (index: number) => void, onPlay: (item: Recommendation) => void }
function FlatRecommendations({ items, width, maxSize, busy, onPlay }: WallProps) {
  const c = useAuralis(), size = Math.max(88, Math.min(180, maxSize, width * .25))
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingVertical: 14 }}>
    {items.map(item => <Pressable key={item.music.id} accessibilityRole="button" accessibilityLabel={`播放推荐：${item.music.name}`} disabled={busy} onPress={() => { onPlay(item) }} style={{ width: size }}>
      {item.music.meta.picUrl ? <Image source={{ uri: item.music.meta.picUrl }} style={{ width: size, height: size, borderRadius: Math.min(c.radius, 16) }} /> : <RecordArtwork size={size} square />}
      <Text numberOfLines={1} style={{ color: c.text, fontSize: 16, marginTop: 8 }}>{item.music.name}</Text><Text numberOfLines={1} style={{ color: c.muted, fontSize: 13, marginTop: 4 }}>{item.music.singer}</Text>
    </Pressable>)}
  </ScrollView>
}
export function CircularRecommendationWall(props: WallProps) { return Platform.OS === 'android' && installedPlugin(WALL_PLUGIN) ? <NativeRecommendationWall {...props} /> : <Feature id={WALL_PLUGIN} name="CircularRecommendationWall" props={props} fallback={<FlatRecommendations {...props} />} /> }
type EqualizerProps = { onClose: () => void, quick?: boolean, original?: boolean }
function BasicEqualizer({ onClose, original }: EqualizerProps) {
  const c = useAuralis(), engine = useSettingValue('player.equalizerEngine'), enabled = useSettingValue('player.equalizerEnabled'), mode = useSettingValue('player.equalizerMode')
  const [oemOpen, setOemOpen] = React.useState(!!original)
  const [tool, setTool] = React.useState<string | null>(null), choose = usePluginChoice()
  const gains = useSettingValue('player.equalizerGains'), gainDb = useSettingValue('player.playbackGainDb')
  const tools: Array<[string, string]> = [['parametric', '参数均衡器'], ['spatial', '空间音效'], ['bass-dynamics', '低频动态'], ['gain', '播放增益'], ['presets', '自定义 EQ 预设库'], ['diagnostics', '音频诊断']]
  if (engine === 'oem' || oemOpen) return <OemEqualizer compact onClose={onClose} onUseLx={() => { setOemOpen(false) }} />
  if (tool) return <Sheet visible title={tools.find(item => item[0] === tool)?.[1] ?? '音效'} onClose={() => { setTool(null) }}>
    {tool === 'spatial' ? <ToneControls /> : tool === 'bass-dynamics' ? <BassDynamicsSwitch /> : tool === 'gain' ? <PlaybackGain />
      : tool === 'presets' ? <EqualizerPresetLibrary gains={gains} gainDb={gainDb} /> : <AudioDiagnostics enabled={enabled} />}
  </Sheet>
  return <Sheet visible title="EQ 音效" onClose={onClose}>
    <RuntimeNotice id={mode === 'parametric' ? 'equalizer.parametric' : EQ_PLUGIN} title={mode === 'parametric' ? '参数均衡器' : '图示均衡器'} />
    {mode === 'parametric' && <Choice label="图示均衡器" detail={installedPlugin(EQ_PLUGIN) ? '切换到已安装的图示均衡器' : '独立下载并打开'} onPress={() => {
      choose(EQ_PLUGIN, () => { updateSetting({ 'player.equalizerMode': 'graphic' }) })
    }} />}
    {tools.filter(([id]) => mode !== 'parametric' || id !== 'parametric').map(([id, title]) => <Choice key={id} label={title} detail={installedPlugin('equalizer.' + id) ? '已安装，可独立使用' : '独立下载此功能'} onPress={() => {
      choose('equalizer.' + id, () => { if (id === 'parametric') updateSetting({ 'player.equalizerMode': 'parametric' }); else setTool(id) })
    }} />)}
    {enabled && <Choice label="关闭 LX 音效" detail="恢复基础播放，保留调音参数" onPress={() => { updateSetting({ 'player.equalizerEnabled': false }) }} />}
    <Choice label="原车音效" detail="由原车多媒体处理" onPress={() => { setOemOpen(true) }} />
    <Text style={{ color: c.muted, fontSize: 14, lineHeight: 22 }}>插件未就绪时可继续播放，已保存的音效参数仍会保留。</Text>
  </Sheet>
}
export function EqualizerSheet(props: EqualizerProps) {
  const mode = useSettingValue('player.equalizerMode'), engine = useSettingValue('player.equalizerEngine'), enabled = useSettingValue('player.equalizerEnabled')
  const [diagnostics, setDiagnostics] = React.useState(false)
  if (diagnostics) return <Sheet visible title="音频诊断" onClose={() => { setDiagnostics(false) }}><AudioDiagnostics enabled={enabled} /></Sheet>
  if (mode === 'parametric' && engine !== 'oem' && !props.original) return <ParametricEqualizer compact={props.quick} onClose={props.onClose}
    onUseGraphic={() => { updateSetting({ 'player.equalizerMode': 'graphic' }) }} onDiagnostics={() => { setDiagnostics(true) }}
    onOriginal={() => { updateSetting({ 'player.equalizerEngine': 'oem' }) }} />
  return <Feature id={EQ_PLUGIN} name="EqualizerSheet" props={props} fallback={<BasicEqualizer {...props} />} />
}

export function ParametricEqualizer(props: Record<string, any>) { return <Feature id="equalizer.parametric" name="ParametricEqualizer" props={props} fallback={<BasicEqualizer onClose={props.onClose} />} /> }
export function AudioDiagnostics(props: { enabled: boolean }) { return <Feature id="equalizer.diagnostics" name="AudioDiagnostics" props={props} fallback={<RuntimeNotice id="equalizer.diagnostics" title="音频诊断" />} /> }
export function EqualizerPresetLibrary(props: { gains: string, gainDb: number }) { return <Feature id="equalizer.presets" name="EqualizerPresetLibrary" props={props} fallback={<RuntimeNotice id="equalizer.presets" title="自定义预设库" />} /> }
export function ToneControls() { return <Feature id="equalizer.spatial" name="ToneControls" props={{}} fallback={<RuntimeNotice id="equalizer.spatial" title="空间音效" />} /> }
export function PlaybackGain() { return <Feature id="equalizer.gain" name="PlaybackGain" props={{}} fallback={<RuntimeNotice id="equalizer.gain" title="播放增益" />} /> }
export function BassDynamicsSwitch() { return <Feature id="equalizer.bass-dynamics" name="BassDynamicsSwitch" props={{}} fallback={<RuntimeNotice id="equalizer.bass-dynamics" title="低频动态" />} /> }
