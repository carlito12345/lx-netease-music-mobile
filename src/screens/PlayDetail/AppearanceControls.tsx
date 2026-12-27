import { Text, View } from 'react-native'
import { updateSetting } from '@/core/common'
import { useSettingValue } from '@/store/setting/hook'
import { useAuralis } from '@/theme/auralis'
import { Choice } from '../Home/Auralis/Primitives'
import { BACKGROUNDS, usePlaybackAppearance } from './playbackAppearance'
import { VisualSlider } from './VisualControls'
import { usePluginChoice } from '@/plugins/features/PluginSlot'

export default function AppearanceControls({ lyrics = true }: { lyrics?: boolean }) {
  const choose = usePluginChoice()
  const c = useAuralis(), a = usePlaybackAppearance()
  const spacing = useSettingValue('player.lyrics.lineSpacing'), weight = useSettingValue('player.lyrics.weight')
  const alignment = useSettingValue('player.lyrics.alignment')
  const motion = useSettingValue('player.appearance.motion'), blur = useSettingValue('player.appearance.lyricBlur')
  const spring = useSettingValue('player.appearance.lyricSpring'), cover = useSettingValue('player.appearance.coverAnimation')
  const fps = useSettingValue('player.appearance.fps')
  const heading = (text: string) => <Text accessibilityRole="header" style={{ color: c.text, fontSize: 20, fontWeight: '700', marginTop: 26, marginBottom: 8 }}>{text}</Text>
  return <View>
    {heading('播放背景')}
    {BACKGROUNDS.map(item => <Choice key={item.id} label={item.name} detail={item.detail} selected={a.background === item.id}
      onPress={() => { choose(item.id === 'aurora' || item.id === 'metal' || item.id === 'fluid' ? 'background.' + item.id : undefined, () => { updateSetting({ 'player.appearance.background': item.id }) }) }} />)}
    {heading('性能')}
    {([
      ['standard', '标准', '动态背景最高 30 帧，按保存的偏好显示'],
      ['low-memory', '低内存', '静态背景、384 像素封面，关闭模糊与动画'],
      ['custom', '自定义', '单独选择背景、歌词和封面动画'],
    ] as const).map(([id, name, detail]) => <Choice key={id} label={name} detail={detail} selected={a.performance === id}
      onPress={() => { updateSetting({ 'player.appearance.performance': id }) }} />)}
    {a.low && <Text style={{ color: c.muted, fontSize: 15, lineHeight: 23, marginVertical: 12 }}>个人偏好已保留；切回标准或自定义后恢复。</Text>}
    {a.performance === 'custom' && <>
      <Choice label="动态背景" detail={motion ? '开启' : '静止画面'} selected={motion} onPress={() => { updateSetting({ 'player.appearance.motion': !motion }) }} />
      <Choice label="歌词景深" detail={blur ? '开启' : '关闭'} selected={blur} onPress={() => { updateSetting({ 'player.appearance.lyricBlur': !blur }) }} />
      <Choice label="歌词弹性" detail={spring ? '开启' : '关闭'} selected={spring} onPress={() => { updateSetting({ 'player.appearance.lyricSpring': !spring }) }} />
      <Choice label="封面动画" detail={cover ? '开启' : '关闭'} selected={cover} onPress={() => { updateSetting({ 'player.appearance.coverAnimation': !cover }) }} />
      <Choice label="背景帧率" detail={`${fps} 帧 / 秒`} onPress={() => { updateSetting({ 'player.appearance.fps': fps === 20 ? 30 : 20 }) }} />
    </>}
    {lyrics && <>
      {heading('歌词排版')}
      <VisualSlider label="行间距" value={spacing} min={1.1} max={2} step={0.1} text={`${spacing.toFixed(1)} 倍`} onCommit={value => { updateSetting({ 'player.lyrics.lineSpacing': value }) }} />
      <VisualSlider label="当前句字重" value={weight} min={400} max={800} step={100} text={String(weight)} onCommit={value => { updateSetting({ 'player.lyrics.weight': value as LX.AppSetting['player.lyrics.weight'] }) }} />
      {(['auto', 'left', 'center', 'right'] as const).map(id => <Choice key={id} label={{ auto: '跟随歌词样式', left: '居左', center: '居中', right: '居右' }[id]} selected={alignment === id}
        onPress={() => { updateSetting({ 'player.lyrics.alignment': id }) }} />)}
    </>}
  </View>
}
