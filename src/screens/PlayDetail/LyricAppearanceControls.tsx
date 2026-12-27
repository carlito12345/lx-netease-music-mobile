import { useState } from 'react'
import { Pressable, ScrollView, Switch, Text, View } from 'react-native'
import RNFS from 'react-native-fs'
import { installedPlugin, pluginFile, usePlugins } from '@/plugins/features'
import { usePluginChoice } from '@/plugins/features/PluginSlot'
import { useSettingValue } from '@/store/setting/hook'
import { updateSetting } from '@/core/common'
import { useAuralis } from '@/theme/auralis'
import { usePlaybackAppearance } from './playbackAppearance'
import { useLyricAppearance, lyricInkColors, lyricGradientPalettes, lyricFonts, LYRIC_FONTS } from './lyricAppearance'
import LyricInk from './LyricInk'
import { VISUAL_PALETTES } from './visualEffects'
import { Choice, Sheet } from '../Home/Auralis/Primitives'

export default function LyricAppearanceControls({ onOpenFonts }: { onOpenFonts: () => void }) {
  usePlugins()
  const choose = usePluginChoice()
  const c = useAuralis(), appearance = useLyricAppearance(c), performance = usePlaybackAppearance()
  const art = useSettingValue('player.lyrics.artFont'), glow = useSettingValue('player.lyrics.glow')
  const font = useSettingValue('player.lyrics.font')
  const animation = useSettingValue('player.lyrics.animation')
  const [license, setLicense] = useState<string | null>(null)
  const fonts = lyricFonts(), selectedFont = fonts.find(item => item.id === font) ?? LYRIC_FONTS[0]
  const focus = useSettingValue('player.lyrics.focus'), alternate = useSettingValue('player.lyrics.alternate')
  const gradient = useSettingValue('playDetail.effect.lyricGradient.enabled'), preset = useSettingValue('playDetail.effect.lyricGradient.preset')
  const toggle = (label: string, detail: string, value: boolean, onChange: (value: boolean) => void) =>
    <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: value }}
      onPress={() => { onChange(!value) }} style={({ pressed }) => ({ minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 14,
        paddingVertical: 12, backgroundColor: pressed ? c.raised : 'transparent', borderBottomWidth: .5, borderColor: c.border })}>
      <View style={{ flex: 1 }}><Text style={{ color: c.text, fontSize: 17, fontWeight: '600' }}>{label}</Text>
        <Text style={{ color: c.muted, fontSize: 14, lineHeight: 21, marginTop: 4 }}>{detail}</Text></View>
      <View pointerEvents="none"><Switch accessible={false} value={value} thumbColor={value ? c.onGold : c.muted}
        trackColor={{ false: c.border, true: c.gold }} /></View>
    </Pressable>
  return <View>
    <View accessibilityLabel="歌词效果预览" style={{ paddingVertical: 16, marginVertical: 8 }}>
      <LyricInk text="这一刻，让歌声发光" font={25} lineHeight={38} color={appearance.colors[0]} selected appearance={appearance} maxLines={2} />
      <Text style={{ color: c.muted, fontSize: 13, textAlign: 'center', marginTop: 6 }}>歌词效果预览</Text>
    </View>
    {([
      ['off', '标准高亮', '使用当前歌词样式'],
      ['highlight', '逐字流光高亮', '随真实逐字时间推进，柔和发光 · 独立插件'],
      ['kinetic', '韵律弹性歌词', '逐字高亮，当前句轻盈起落 · 独立插件'],
    ] as const).map(([id, title, detail]) => <Choice key={id} label={title} detail={detail} selected={animation === id} onPress={() => {
      choose(id === 'off' ? undefined : 'visual.lyric-' + id, () => { updateSetting({ 'player.lyrics.animation': id }) })
    }} />)}
    {toggle('艺术字体', '歌词单独选择字族，关闭时跟随全局字体', art, value => {
      if (value && !installedPlugin('font.' + font)) onOpenFonts()
      else updateSetting({ 'player.lyrics.artFont': value })
    })}
    <Choice label="在线艺术字体库" detail={`${selectedFont.name} · 预览、下载与离线应用`} onPress={onOpenFonts} />
    {art && <Pressable accessibilityRole="button" accessibilityLabel="查看所选字体许可" style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 12 }}
      onPress={() => { const path = pluginFile('font.' + selectedFont.id, 'LICENSE.txt'); if (!path) { setLicense('下载字体后可查看随包提供的完整许可证。'); return }; void RNFS.readFile(path, 'utf8').then(setLicense).catch(() => { setLicense('字体许可暂未读取，请重新下载字体。') }) }}>
      <Text style={{ color: c.gold, fontSize: 14 }}>查看所选字体许可</Text>
    </Pressable>}
    <Sheet visible={license != null} title="字体许可" onClose={() => { setLicense(null) }}>
      <ScrollView style={{ maxHeight: 420 }}><Text selectable style={{ color: c.text, fontSize: 14, lineHeight: 22 }}>{license}</Text></ScrollView>
    </Sheet>
    {toggle('歌词自发光', '为正在演唱的文字增加柔和光晕', glow && !!installedPlugin('lyrics.ink-glow'), value => { choose(value ? 'lyrics.ink-glow' : undefined, () => { updateSetting({ 'player.lyrics.glow': value }) }) })}
    {toggle('渐变高亮', '渐变沿文字笔画呈现，关闭后使用主题高亮色', gradient && !!installedPlugin('lyrics.ink-gradient'), value => { choose(value ? 'lyrics.ink-gradient' : undefined, () => { updateSetting({ 'playDetail.effect.lyricGradient.enabled': value }) }) })}
    <Choice label="参考图多彩渐变" detail="蓝紫粉橙，沿整句文字连续过渡 · 独立插件" onPress={() => {
      choose('visual.lyric-prism', () => { updateSetting({ 'playDetail.effect.lyricGradient.enabled': true, 'playDetail.effect.lyricGradient.preset': 'prism-pop' }) })
    }} />
    {gradient && lyricGradientPalettes().map(item => <Choice key={item.id} label={item.name} selected={preset === item.id}
      leading={<View style={{ flexDirection: 'row', borderRadius: 6, overflow: 'hidden' }}>{item.colors.map((color, index) => <View key={index} style={{ width: 14, height: 24, backgroundColor: color }} />)}</View>}
      onPress={() => { updateSetting({ 'playDetail.effect.lyricGradient.preset': item.id }) }} />)}
    {gradient && <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingVertical: 12 }}>
      {VISUAL_PALETTES.filter(item => item.id !== 'custom').map(item => {
        const colors = lyricInkColors(c, item.id, true)
        return <Pressable key={item.id} accessibilityRole="radio" accessibilityLabel={`${item.name}歌词渐变`}
          accessibilityState={{ checked: preset === item.id }} onPress={() => { updateSetting({ 'playDetail.effect.lyricGradient.preset': item.id }) }}
          style={({ pressed }) => ({ minHeight: 48, paddingHorizontal: 12, gap: 8, flexDirection: 'row', alignItems: 'center',
            borderRadius: 12, borderWidth: 1, borderColor: preset === item.id ? c.gold : c.border, backgroundColor: c.surface, opacity: pressed ? .7 : 1 })}>
          <View style={{ flexDirection: 'row' }}><View style={{ width: 12, height: 18, backgroundColor: colors[0], borderTopLeftRadius: 5, borderBottomLeftRadius: 5 }} />
            <View style={{ width: 12, height: 18, backgroundColor: colors[1], borderTopRightRadius: 5, borderBottomRightRadius: 5 }} /></View>
          <Text style={{ color: c.text, fontSize: 14 }}>{item.name}</Text>
        </Pressable>
      })}
    </View>}
    {toggle('前后行 3D 交替', '上一句退入远景，下一句由远及近接上', alternate && !!installedPlugin('lyrics.depth-alternate'), value => { choose(value ? 'lyrics.depth-alternate' : undefined, () => { updateSetting({ 'player.lyrics.alternate': value }) }) })}
    {toggle('当前行放大聚焦', '突出正在演唱的一句，前后行保留阅读空间', focus && !!installedPlugin('lyrics.line-focus'), value => { choose(value ? 'lyrics.line-focus' : undefined, () => { updateSetting({ 'player.lyrics.focus': value }) }) })}
    {performance.low && <Text style={{ color: c.muted, fontSize: 14, lineHeight: 21, marginTop: 10 }}>低内存模式保留字体与高亮，暂缓光晕和空间动效。</Text>}
  </View>
}
