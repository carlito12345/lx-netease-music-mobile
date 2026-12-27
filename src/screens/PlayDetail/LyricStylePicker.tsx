import { useEffect, useRef, type ReactNode } from 'react'
import { Image, Modal, NativeModules, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Switch, Text, View, findNodeHandle, useWindowDimensions } from 'react-native'
import NativeGallery from '@/components/common/NativeGallery'
import useInterfaceMotion from '@/components/common/useInterfaceMotion'
import { updateSetting } from '@/core/common'
import { useSettingValue } from '@/store/setting/hook'
import { useAuralis } from '@/theme/auralis'
import { setModalNavigationBarStyle } from '@/utils/nativeModules/utils'
import PlayerGlyph from '@/components/common/PlayerGlyph'
import { PlayerAction } from '../Home/Auralis/Primitives'
import RecordArtwork from '../Home/Auralis/RecordArtwork'
import { LyricAtmosphere } from '@/plugins/features/views'
import { LYRIC_STYLES, lyricPalette, resolveRippleMaterial, type LyricStyle, type RippleMaterial } from './lyricStyles'
import LyricAppearanceControls from './LyricAppearanceControls'
import { openFontLibrary } from './FontLibrary'
import { openDecorationCenter } from './decorationNavigation'
import { EFFECT_GROUPS, resolveExternalEffect } from './immersiveEffects'
import { EFFECT_PREVIEWS } from './immersivePreviews'
import ImmersiveDelayControl from './ImmersiveDelayControl'
import { ensurePlugin, pluginReady, pluginImage, usePlugins, lyricPlugin, externalPlugin } from '@/plugins/features'
import { toggleTranslation } from '@/core/lyric'
import { usePluginChoice } from '@/plugins/features/PluginSlot'

const MAX_WIDTH = 1120
const GUTTER = 20
const CARD_GAP = 10

function Preview({ style, follow, material }: { style: LyricStyle, follow: boolean, material: RippleMaterial }) {
  const theme = useAuralis()
  const c = lyricPalette(theme, style, follow, material)
  const centered = style !== 'flow' && style !== 'depth'
  const serif = style === 'ripple' ? 'serif' : undefined
  return <View style={[s.stylePreview, { alignItems: centered ? 'center' : 'flex-start' }]}
    accessible={false} importantForAccessibility="no-hide-descendants">
    <LyricAtmosphere palette={c} style={style} animate={false} material={material} />
    {style === 'ripple' && <Text allowFontScaling={false} style={[s.rippleShadow, { color: c.background }]}>回响</Text>}
    {style === 'flow' && <View style={s.previewIdentity}>
      <RecordArtwork size={16} square />
      <Text allowFontScaling={false} style={{ color: c.text, fontSize: 10 }}>16:16</Text>
    </View>}
    {(style === 'sleeve' || style === 'pet') && <Image
      source={style === 'pet' ? pluginImage('lyrics.pet', 'lyric-puppy.webp') : require('@/resources/auralis/playlists.webp')}
      resizeMode="contain" style={s.artwork} />}
    <Text allowFontScaling={false} numberOfLines={1}
      style={{ color: c.gold, fontFamily: serif, fontWeight: '700', fontSize: 11 }}>这一刻，听见自己</Text>
    <Text allowFontScaling={false} numberOfLines={1}
      style={{ color: c.text, fontFamily: serif, opacity: 0.68, fontSize: 9 }}>
      {style === 'depth' ? 'Hear yourself in this moment' : '让旋律慢慢靠近'}
    </Text>
  </View>
}

export default function LyricStylePicker({ visible, onClose }: { visible: boolean, onClose: () => void }) {
  const theme = useAuralis()
  const motion = useInterfaceMotion()
  const modal = useRef<Modal>(null)
  const chrome = () => {
    const tag = findNodeHandle(modal.current)
    if (tag != null) setModalNavigationBarStyle(tag, theme.background, !theme.isDark)
  }
  useEffect(() => { if (visible) chrome() }, [visible, theme.background, theme.isDark])
  if (Platform.OS === 'android') return <NativeLyricGallery visible={visible} onClose={onClose} />
  return <Modal ref={modal} visible={visible} animationType={motion ? 'fade' : 'none'} onShow={chrome} onRequestClose={onClose}>
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <StatusBar hidden={false} barStyle={theme.isDark ? 'light-content' : 'dark-content'} backgroundColor={theme.background} />
      <View style={[s.pageWidth, s.header]}>
        <PlayerAction label="关闭沉浸效果" icon="arrow-back" onPress={onClose} />
        <Text accessibilityRole="header" style={{ color: theme.text, fontSize: 24, fontWeight: '700' }}>沉浸效果</Text>
      </View>
      <ScrollView contentContainerStyle={[s.pageWidth, { paddingBottom: 28 }]}>
        {visible && <LyricStyleOptions onSelect={onClose} />}
      </ScrollView>
    </View>
  </Modal>
}

function NativeLyricGallery({ visible, onClose }: { visible: boolean, onClose: () => void }) {
  useEffect(() => { if (visible) { onClose(); openDecorationCenter('lyrics') } }, [visible])
  return null
}

export function LyricStyleOptions({ onSelect, onOpenFonts = () => { onSelect?.(); openFontLibrary() } }: { onSelect?: () => void, onOpenFonts?: () => void }) {
  const plugins = usePlugins(), choose = usePluginChoice()
  const theme = useAuralis()
  const selected = useSettingValue('ui.immersiveLyricStyle')
  const material = resolveRippleMaterial(useSettingValue('ui.immersiveRippleMaterial'))
  const follow = useSettingValue('ui.immersiveFollowTheme')
  const automatic = useSettingValue('ui.immersiveAutoEnter')
  const effect = resolveExternalEffect(useSettingValue('ui.immersiveExternalEffect'))
  const activeEffect = effect ? `${effect.engine}:${effect.mode}` : null
  const currentStyle = LYRIC_STYLES.find(item => item.id === selected)
  const { width, fontScale } = useWindowDimensions()
  const galleryWidth = Math.min(MAX_WIDTH, width) - 2 * GUTTER
  const columns = galleryWidth >= 880 ? 6 : galleryWidth >= 620 ? 5 : galleryWidth >= 460 ? 4 : galleryWidth >= 300 ? 3 : 2
  const cardWidth = Math.floor((galleryWidth - CARD_GAP * (columns - 1)) / columns)
  const previewHeight = Math.max(62, Math.min(96, Math.round(cardWidth * 0.66)))
  const captionHeight = Math.max(42, Math.ceil(34 * fontScale + 8))

  const toggle = (label: string, value: boolean, onChange: (value: boolean) => void, detail: string) =>
    <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)} style={[s.toggle, galleryWidth >= 620 && s.toggleWide,
        { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: theme.text, fontSize: 15, fontWeight: '600' }}>{label}</Text>
        <Text style={{ color: theme.muted, fontSize: 12, marginTop: 4 }}>{detail}</Text>
      </View>
      <View pointerEvents="none">
        <Switch accessible={false} value={value} thumbColor={value ? theme.gold : theme.muted}
          trackColor={{ false: theme.border, true: theme.raised }} />
      </View>
    </Pressable>

  const heading = (title: string, detail: string) => <View style={s.sectionHeading}>
    <Text accessibilityRole="header" style={{ color: theme.text, fontSize: 18, fontWeight: '700' }}>{title}</Text>
    <Text style={{ color: theme.muted, fontSize: 13 }}>{detail}</Text>
  </View>

  const card = ({ id, name, preview, label, detail, active, onPress }: {
    id: string, name: string, preview: ReactNode, label: string, detail?: string, active: boolean, onPress: () => void,
  }) => <Pressable key={id} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={detail}
    accessibilityState={{ selected: active }} onPress={onPress}
    style={({ pressed }) => [s.card, {
      width: cardWidth, backgroundColor: theme.surface, borderColor: active ? theme.gold : theme.border,
      opacity: pressed ? 0.75 : 1,
    }]}>
    <View style={[s.preview, { height: previewHeight, backgroundColor: theme.background }]}>{preview}</View>
    <View style={[s.caption, { height: captionHeight }]}>
      <Text numberOfLines={2} style={{ color: active ? theme.gold : theme.text, fontSize: 14, fontWeight: '600', textAlign: 'center' }}>{name}</Text>
    </View>
    {active && <View style={[s.selectedMark, { backgroundColor: theme.gold }]}>
      <PlayerGlyph name="check" size={14} color={theme.onGold} />
    </View>}
  </Pressable>

  return <>
        <Text style={{ color: theme.muted, fontSize: 14, marginBottom: 14 }}>
          使用中 · {effect?.label ?? currentStyle?.name ?? LYRIC_STYLES[0].name}
        </Text>
        <View style={[s.settings, galleryWidth >= 620 && s.settingsWide]}>
          {toggle('跟随全局主题', follow, value => { updateSetting({ 'ui.immersiveFollowTheme': value }) },
            follow ? `当前使用${theme.collection?.name ?? '当前主题'}配色` : '使用每款歌词样式自己的配色')}
          {toggle('自动进入沉浸歌词', automatic, value => { updateSetting({ 'ui.immersiveAutoEnter': value }) },
            '播放中无操作后进入')}
        </View>
        {automatic && <ImmersiveDelayControl />}
        {heading('歌词文字', '播放器与沉浸歌词共用')}
        <LyricAppearanceControls onOpenFonts={onOpenFonts} />
        {heading('沉浸歌词样式', `${LYRIC_STYLES.length} 款 · 每款独立下载，安装后离线可用`)}
        {!!plugins.busy && <Text accessibilityLiveRegion="polite" style={{ color: theme.gold, fontSize: 14, lineHeight: 22 }}>正在下载并安装… {Math.round((plugins.progress?.fraction ?? 0) * 100)}%</Text>}
        <View style={s.gallery}>
          {LYRIC_STYLES.map(item => card({
            id: item.id, name: item.name, detail: item.detail, label: `使用${item.name}沉浸歌词`,
            active: !activeEffect && selected === item.id,
            preview: <Preview style={item.id} follow={follow} material={material} />,
            onPress: () => {
              choose(lyricPlugin(item.id, material), () => {
                updateSetting({ 'ui.immersiveLyricStyle': item.id, 'ui.immersiveExternalEffect': 'native', 'ui.immersiveExperience': 'lyrics' })
                onSelect?.()
              })
            },
          }))}
        </View>
        {EFFECT_GROUPS.map(group => <View key={group.engine}>
          {heading(group.title, `${group.modes.length} 款 · 每款独立下载`)}
          <View style={s.gallery}>
            {group.modes.map(([id, name]) => {
              const key = `${group.engine}:${id}`
              return card({
                id: key, name, label: `使用${name}沉浸特效`, active: activeEffect === key,
                preview: <Image source={EFFECT_PREVIEWS[key] ?? EFFECT_PREVIEWS['mineradio:vinyl']}
                  accessible={false} resizeMode="cover" style={s.previewImage} />,
                onPress: () => {
                  choose(externalPlugin(group.engine, id), () => { updateSetting({ 'ui.immersiveExternalEffect': key }); onSelect?.() })
                },
              })
            })}
          </View>
        </View>)}
  </>
}

const s = StyleSheet.create({
  pageWidth: { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', paddingHorizontal: GUTTER },
  header: { paddingVertical: 10, flexDirection: 'row', gap: 14, alignItems: 'center' },
  settings: { gap: 8 },
  settingsWide: { flexDirection: 'row' },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 58, padding: 10, borderRadius: 12, borderWidth: 1 },
  toggleWide: { flex: 1, minWidth: 0 },
  sectionHeading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 10, marginTop: 22, marginBottom: 8 },
  gallery: { flexDirection: 'row', flexWrap: 'wrap', gap: CARD_GAP },
  card: { borderRadius: 12, borderWidth: 1, overflow: 'hidden' },
  preview: { overflow: 'hidden', alignItems: 'center' },
  previewImage: { width: '116%', height: '100%' },
  stylePreview: { width: '100%', height: '100%', justifyContent: 'center', paddingHorizontal: 6, gap: 3, overflow: 'hidden' },
  previewIdentity: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  artwork: { width: 28, height: 28, borderRadius: 4 },
  rippleShadow: { position: 'absolute', left: 0, right: 0, textAlign: 'center', fontFamily: 'serif', opacity: 0.4, fontSize: 24 },
  caption: { justifyContent: 'center', paddingHorizontal: 5 },
  selectedMark: { position: 'absolute', top: 4, right: 4, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
})
