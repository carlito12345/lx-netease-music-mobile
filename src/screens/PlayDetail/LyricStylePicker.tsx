import { useEffect, useRef } from 'react'
import { Image, Modal, Pressable, ScrollView, StatusBar, Switch, Text, View, findNodeHandle, useWindowDimensions } from 'react-native'
import { updateSetting } from '@/core/common'
import { useSettingValue } from '@/store/setting/hook'
import { useAuralis } from '@/theme/auralis'
import { setModalNavigationBarStyle } from '@/utils/nativeModules/utils'
import { Action, Glyph } from '../Home/Auralis/Primitives'
import RecordArtwork from '../Home/Auralis/RecordArtwork'
import LyricAtmosphere from './LyricAtmosphere'
import { LYRIC_STYLES, lyricPalette, resolveRippleMaterial, type LyricStyle, type RippleMaterial } from './lyricStyles'
import ImmersiveDelayControl from './ImmersiveDelayControl'

function Preview({ style, follow, material }: { style: LyricStyle, follow: boolean, material: RippleMaterial }) {
  const theme = useAuralis()
  const c = lyricPalette(theme, style, follow, material)
  const centered = style !== 'flow' && style !== 'depth'
  if (style === 'ripple') return <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ height: 248, overflow: 'hidden', borderRadius: 16 }}>
    <LyricAtmosphere palette={c} style={style} animate={false} material={material} />
    <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 10 }}><Text allowFontScaling={false} style={{ position: 'absolute', top: 96, left: 0, right: 0, fontFamily: 'serif', color: c.background, opacity: 0.3, fontSize: 32, textAlign: 'center' }}>回响</Text><Text allowFontScaling={false} style={{ color: c.gold, fontFamily: 'serif', fontSize: 15, fontWeight: '600', textAlign: 'center' }}>让这一刻慢慢回响</Text></View>
  </View>
  return <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ height: 248, overflow: 'hidden', borderRadius: 16 }}>
    <LyricAtmosphere palette={c} style={style} animate={false} />
    <View style={{ flex: 1, padding: 15 }}>
      {style === 'flow' ? <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', marginTop: 10, marginBottom: 18 }}><RecordArtwork size={26} square /><Text allowFontScaling={false} style={{ flex: 1, color: c.text, fontSize: 9 }}>音乐，正在此刻</Text><Text allowFontScaling={false} style={{ color: c.text, fontSize: 18 }}>16:16</Text></View> : style === 'sleeve' || style === 'pet' ? <View style={{ alignItems: 'center', marginTop: 3, marginBottom: 12 }}><Image source={style === 'pet' ? require('@/resources/themes/lyric-puppy.png') : require('@/resources/auralis/playlists.png')} resizeMode="contain" style={{ width: 80, height: 80, borderRadius: 8 }} /><Text allowFontScaling={false} style={{ color: c.text, fontSize: 10, marginTop: 8 }}>{style === 'pet' ? '有你陪伴的旋律' : '专辑里的时光'}</Text></View> : <View style={{ height: style === 'depth' ? 22 : 52 }} />}
      {['让旋律慢慢靠近', '这一刻，听见自己', '把时光留在歌里', '继续下一段旅程'].map((text, index) => <Text key={text} allowFontScaling={false} numberOfLines={1} style={{ color: index === 1 ? c.gold : c.text, fontSize: index === 1 ? 14 : 11, fontWeight: index === 1 ? '700' : '400', textAlign: centered ? 'center' : 'left', opacity: index === 1 ? 1 : index === 0 ? 0.28 : 0.50, marginBottom: 12 }}>{text}</Text>)}
      {style === 'depth' && <Text allowFontScaling={false} style={{ color: c.gold, fontSize: 10 }}>让这一句，留在眼前</Text>}
      {(style === 'focus' || style === 'cosmos' || style === 'depth') && <View style={{ marginTop: 'auto', flexDirection: 'row', alignItems: 'center', gap: 8 }}><RecordArtwork size={23} square /><Text allowFontScaling={false} style={{ flex: 1, color: c.text, fontSize: 9 }}>音乐，正在此刻</Text><Text allowFontScaling={false} style={{ color: c.text, fontSize: 17 }}>16:16</Text></View>}
    </View>
  </View>
}

export default function LyricStylePicker({ visible, onClose, onSelectStyle }: { visible: boolean, onClose: () => void, onSelectStyle?: () => void }) {
  const theme = useAuralis()
  const selected = useSettingValue('ui.immersiveLyricStyle')
  const material = resolveRippleMaterial(useSettingValue('ui.immersiveRippleMaterial'))
  const follow = useSettingValue('ui.immersiveFollowTheme')
  const automatic = useSettingValue('ui.immersiveAutoEnter')
  const { width } = useWindowDimensions()
  const modal = useRef<Modal>(null)
  const chrome = () => { const tag = findNodeHandle(modal.current); if (tag != null) setModalNavigationBarStyle(tag, theme.background, !theme.isDark) }
  useEffect(() => { if (visible) chrome() }, [visible, theme.background, theme.isDark])
  const columns = width >= 900 ? 4 : width >= 600 ? 3 : 2
  const cardWidth = (Math.min(1120, width) - 40 - 16 * (columns - 1)) / columns
  const toggle = (label: string, value: boolean, onChange: (value: boolean) => void, detail: string) => <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: value }} onPress={() => { onChange(!value) }} style={{ flexDirection: 'row', gap: 16, alignItems: 'center', paddingVertical: 12, minHeight: 64 }}><View style={{ flex: 1 }}><Text style={{ color: theme.text, fontSize: 16 }}>{label}</Text><Text style={{ color: theme.muted, fontSize: 13, marginTop: 4 }}>{detail}</Text></View><View pointerEvents="none"><Switch accessible={false} value={value} thumbColor={value ? theme.gold : theme.muted} trackColor={{ false: theme.border, true: theme.raised }} /></View></Pressable>
  return <Modal ref={modal} visible={visible} animationType="fade" onShow={chrome} onRequestClose={onClose}>
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <StatusBar hidden={false} barStyle={theme.isDark ? 'light-content' : 'dark-content'} backgroundColor={theme.background} />
      <View style={{ paddingHorizontal: 20, paddingVertical: 12, flexDirection: 'row', gap: 14, alignItems: 'center' }}><Action label="关闭沉浸歌词样式" icon="arrow-back" onPress={onClose} /><Text accessibilityRole="header" style={{ color: theme.text, fontSize: 24, fontWeight: '700', flex: 1 }}>沉浸歌词样式</Text></View>
      <ScrollView contentContainerStyle={{ width: '100%', maxWidth: 1120, alignSelf: 'center', paddingHorizontal: 20, paddingBottom: 32 }}>
        {toggle('跟随全局主题', follow, value => { updateSetting({ 'ui.immersiveFollowTheme': value }) }, follow ? `当前使用${theme.collection?.name ?? '当前主题'}配色` : '使用每款歌词样式自己的配色')}
        {toggle('自动进入沉浸歌词', automatic, value => { updateSetting({ 'ui.immersiveAutoEnter': value }) }, '标准播放页播放时，无操作后进入；默认关闭')}
        {automatic && <ImmersiveDelayControl />}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginTop: 10 }}>
          {LYRIC_STYLES.map(item => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`使用${item.name}沉浸歌词`} accessibilityState={{ selected: selected === item.id }} onPress={() => { updateSetting({ 'ui.immersiveLyricStyle': item.id, 'ui.immersiveExperience': 'lyrics' }); onSelectStyle?.(); onClose() }} style={{ width: cardWidth, padding: 3, borderWidth: 2, borderRadius: 20, borderColor: selected === item.id ? theme.gold : 'transparent' }}>
            <Preview style={item.id} follow={follow} material={material} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 10, paddingHorizontal: 3 }}><Text style={{ color: theme.text, fontSize: 18, fontWeight: '600', flex: 1 }}>{item.name}</Text>{selected === item.id && <Glyph name="check-circle" size={22} color={theme.gold} />}</View>
            <Text numberOfLines={3} style={{ width: cardWidth - 16, color: theme.muted, fontSize: 13, lineHeight: 19, paddingTop: 4, paddingBottom: 10, paddingHorizontal: 3 }}>{item.detail}</Text>
          </Pressable>)}
        </View>
      </ScrollView>
    </View>
  </Modal>
}
