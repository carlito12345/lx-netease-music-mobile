import { useEffect, useRef, useState } from 'react'
import { Image, Modal, Pressable, ScrollView, StatusBar, Text, View, findNodeHandle, useWindowDimensions } from 'react-native'
import { useTheme } from '@/store/theme/hook'
import { useSettingValue } from '@/store/setting/hook'
import { THEME_COLLECTIONS, collectionFor, useAuralis, type ThemeCollection } from '@/theme/auralis'
import { applyCollection, type AppearanceMode } from '@/theme/appearance'
import ThemeBackdrop from '@/components/common/ThemeBackdrop'
import { setModalNavigationBarStyle } from '@/utils/nativeModules/utils'
import { Action, Glyph, GradientFill } from './Primitives'
import RecordArtwork from './RecordArtwork'

const covers = [require('@/resources/auralis/playlists.png'), require('@/resources/auralis/rankings.png'), require('@/resources/auralis/newest.png')]

function ThemePreview({ collection, dark, player = false }: { collection: ThemeCollection, dark: boolean, player?: boolean }) {
  const c = collection[dark ? 'dark' : 'light']
  const metal = collection.material === 'metal'
  const ember = collection.material === 'ember'
  const nightwave = collection.material === 'nightwave'
  const distinct = ember || nightwave
  return <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ height: 252, overflow: 'hidden', borderRadius: Math.min(18, collection.radius), borderWidth: 1, borderColor: c.border }}>
    <ThemeBackdrop palette={c} material={collection.material} player={player} />
    <View style={{ padding: 12, flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 13 }}>
        <Glyph name={player ? 'expand-more' : 'album'} color={c.gold} size={16} />
        {player ? <Text allowFontScaling={false} style={{ color: c.muted, fontSize: 10 }}>{ember ? '封面  ·  歌词' : '正在播放'}</Text>
          : distinct ? <Text allowFontScaling={false} style={{ color: c.text, fontSize: 11, fontWeight: '700' }}>发现</Text>
            : ['发现', '歌单', '我的'].map((item, index) => <Text allowFontScaling={false} key={item} style={{ color: index === 0 ? c.gold : c.muted, fontSize: 10, fontWeight: '600' }}>{item}</Text>)}
        <View style={{ flex: 1 }} /><Glyph name={player ? 'more-horiz' : 'search'} size={16} color={c.text} />
      </View>
      {player ? <View style={{ alignItems: 'center', flex: 1 }}>
        {metal ? <Image source={require('@/resources/themes/metal-disc.png')} resizeMode="contain" style={{ width: 78, height: 78 }} /> : collection.material === 'ceramic' ? <View style={{ width: 78, height: 78 }}><View style={{ position: 'absolute', left: 78 * 0.064, top: 78 * 0.144 }}><RecordArtwork size={78 * 0.70} /></View><Image source={require('@/resources/themes/ceramic-plinth.png')} resizeMode="contain" style={{ width: 78, height: 78 }} /></View> : <View style={{ borderRadius: collection.material === 'nightwave' ? 36 : collection.radius / 2, backgroundColor: c.raised }}><RecordArtwork size={72} square={collection.material !== 'nightwave'} /></View>}
        <Text allowFontScaling={false} style={{ color: c.text, fontSize: 12, marginTop: 8, fontWeight: '600' }}>音乐，正在此刻</Text>
        {ember ? <View style={{ flexDirection: 'row', gap: 5, marginTop: 7 }}>
          {['playlist-add', 'queue-music', 'graphic-eq'].map(icon => <View key={icon} style={{ borderRadius: 5, backgroundColor: c.surface, paddingHorizontal: 8, paddingVertical: 3 }}><Glyph name={icon} size={12} color={c.gold} /></View>)}
        </View> : <Text allowFontScaling={false} style={{ color: c.gold, fontSize: 10, marginTop: 7 }}>让旋律留在眼前</Text>}
        <View style={{ height: 2, width: '88%', backgroundColor: c.border, marginTop: 10 }}>
          <View style={{ width: '45%', height: 2, backgroundColor: c.gold }}>{ember && <GradientFill from={c.muted} to={c.gold} />}</View>
        </View>
        <View style={{ flexDirection: 'row', gap: distinct ? 14 : 25, alignItems: 'center', marginTop: 8 }}>
          {distinct && <Glyph name={ember ? 'shuffle' : 'repeat'} color={c.muted} size={14} />}
          <Glyph name="skip-previous" color={c.text} size={16} /><Glyph name="play-circle-filled" color={ember ? c.text : c.gold} size={25} /><Glyph name="skip-next" color={c.text} size={16} />
          {distinct && <Glyph name={ember ? 'repeat' : 'queue-music'} color={c.muted} size={14} />}
        </View>
      </View> : distinct ? <>
        {ember && <>
          <Text allowFontScaling={false} style={{ color: c.text, fontSize: 15, fontWeight: '700' }}>听你想听的</Text>
          <View style={{ height: 22, marginTop: 5, paddingHorizontal: 6, flexDirection: 'row', gap: 5, alignItems: 'center', borderRadius: 11, backgroundColor: c.surface }}>
            <Glyph name="search" size={12} color={c.muted} /><Text allowFontScaling={false} style={{ color: c.muted, fontSize: 9 }}>搜索音乐</Text>
          </View>
        </>}
        <View style={{ flexDirection: 'row', gap: 6, marginVertical: 7 }}>
          {['全部', '随心听', '新歌'].map((label, index) => <Text key={label} allowFontScaling={false} style={{ color: index === 0 ? c.onGold : c.text, backgroundColor: index === 0 ? c.gold : c.raised, borderRadius: 10, paddingHorizontal: 7, paddingVertical: 3, fontSize: 9 }}>{label}</Text>)}
        </View>
        {nightwave ? <View style={{ flexDirection: 'row', overflow: 'hidden', borderRadius: 11, backgroundColor: c.raised, height: 67 }}>
          <View style={{ flex: 1, padding: 8, gap: 5 }}><Text allowFontScaling={false} style={{ color: c.text, fontSize: 11, fontWeight: '700' }}>为你推荐</Text><Glyph name="play-circle-filled" color={c.gold} size={19} /></View>
          <Image source={covers[0]} style={{ width: '44%', height: '100%' }} />
        </View> : <View style={{ flexDirection: 'row', gap: 6 }}>
          {covers.map((image, index) => <Image key={index} source={image} style={{ flex: 1, height: 54, borderRadius: 6 }} />)}
        </View>}
        <View style={{ flex: 1 }} />
        <View style={{ flexDirection: 'row', gap: 10, justifyContent: 'center', borderRadius: 18, padding: 5, backgroundColor: c.surface }}>
          {['explore', 'library-music', 'leaderboard', 'person-outline'].map((icon, index) => <Glyph key={icon} name={icon} size={14} color={index === 0 ? c.gold : c.muted} />)}
        </View>
      </> : <>
        <View style={{ flexDirection: 'row', gap: 7 }}>{covers.map((image, index) => <View key={index} style={{ flex: 1, minWidth: 0 }}><Image source={image} style={{ width: '100%', height: 72, borderRadius: collection.radius / 2 }} /><Text allowFontScaling={false} numberOfLines={1} style={{ color: c.text, fontSize: 10, marginTop: 5 }}>{['随心听', '排行榜', '新歌速递'][index]}</Text></View>)}</View>
        <Text allowFontScaling={false} style={{ color: c.text, fontSize: 11, fontWeight: '600', marginTop: 14 }}>为你发现</Text>
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 7 }}>{[1, 2, 3].map(n => <View key={n} style={{ flex: 1, height: 22, borderRadius: collection.radius / 3, backgroundColor: c.raised, borderColor: c.border, borderWidth: 1 }} />)}</View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, paddingHorizontal: 9, paddingVertical: 5, borderRadius: collection.radius, backgroundColor: c.surface, borderColor: c.gold, borderWidth: 1 }}><Glyph name="album" color={c.gold} size={19} /><Text allowFontScaling={false} style={{ flex: 1, color: c.text, fontSize: 10 }}>LX-N Music</Text><Glyph name="play-arrow" color={c.gold} size={18} /></View>
      </>}
    </View>
  </View>
}

export default function ThemeCenter({ visible, onClose }: { visible: boolean, onClose: () => void }) {
  const c = useAuralis()
  const modal = useRef<Modal>(null)
  const updateChrome = () => { const tag = findNodeHandle(modal.current); if (tag != null) setModalNavigationBarStyle(tag, c.background, !c.isDark) }
  useEffect(() => { if (visible) updateChrome() }, [visible, c.background, c.isDark])
  const theme = useTheme()
  const automatic = useSettingValue('common.isAutoTheme')
  const { width } = useWindowDimensions()
  const [previewDark, setPreviewDark] = useState(theme.isDark)
  const [showPlayer, setShowPlayer] = useState(false)
  const [selection, setSelection] = useState<ThemeCollection | null>(null)
  const [appearance, setAppearance] = useState<AppearanceMode>(automatic ? 'system' : theme.isDark ? 'dark' : 'light')
  const current = collectionFor(theme.id)
  const columns = width >= 900 ? 3 : width >= 550 ? 2 : 1
  const cardWidth = (Math.min(width, 1120) - 44 - (columns - 1) * 20) / columns
  const chip = (label: string, selected: boolean, onPress: () => void) => <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={{ minHeight: 48, paddingHorizontal: 18, justifyContent: 'center', borderRadius: c.radius, backgroundColor: selected ? c.gold : c.surface, borderWidth: 1, borderColor: selected ? c.gold : c.border }}><Text style={{ color: selected ? c.onGold : c.text, fontSize: 16 }}>{label}</Text></Pressable>
  return <Modal ref={modal} visible={visible} onShow={() => { updateChrome(); setPreviewDark(theme.isDark); setAppearance(automatic ? 'system' : theme.isDark ? 'dark' : 'light'); setSelection(null) }} animationType="slide" onRequestClose={() => { if (selection) setSelection(null); else onClose() }}>
    <View style={{ flex: 1, backgroundColor: c.background, paddingTop: 12 }}>
      <StatusBar hidden={false} barStyle={c.isDark ? 'light-content' : 'dark-content'} backgroundColor={c.background} />
      <ThemeBackdrop />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 22, paddingVertical: 10 }}><Action label={selection ? '返回全部主题' : '关闭装扮中心'} icon="arrow-back" onPress={() => { if (selection) setSelection(null); else onClose() }} /><Text accessibilityRole="header" style={{ color: c.text, fontSize: 26, fontWeight: '700', flex: 1 }}>{selection?.name ?? '装扮中心'}</Text></View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 22, paddingBottom: 32, width: '100%', maxWidth: 1120, alignSelf: 'center' }}>
        <Text style={{ color: c.muted, fontSize: 16, lineHeight: 25, marginTop: 12 }}>{selection ? '预览后应用，首页、歌单、设置和播放器一起换肤。' : `当前：${current?.name ?? theme.name} · ${automatic ? '跟随系统' : theme.isDark ? '深色' : '浅色'}`}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 20, marginBottom: 22 }}>
          {chip('首页预览', !showPlayer, () => { setShowPlayer(false) })}{chip('播放器预览', showPlayer, () => { setShowPlayer(true) })}
          {chip(previewDark ? '预览：深色' : '预览：浅色', false, () => { setPreviewDark(!previewDark) })}
        </View>
        {selection ? <>
          <View style={{ width: '100%', maxWidth: 600, alignSelf: 'center' }}><ThemePreview collection={selection} dark={previewDark} player={showPlayer} /></View>
          <Text style={{ color: c.text, fontSize: 21, fontWeight: '600', marginTop: 24 }}>应用后的外观</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 16 }}>{([['dark', '深色'], ['light', '浅色'], ['system', '跟随系统']] as const).map(([id, label]) => chip(label, appearance === id, () => { setAppearance(id); if (id !== 'system') setPreviewDark(id === 'dark') }))}</View>
          <Pressable accessibilityRole="button" accessibilityLabel={`应用${selection.name}主题`} onPress={() => { applyCollection(selection, appearance); setSelection(null) }} style={{ alignItems: 'center', justifyContent: 'center', minHeight: 56, marginTop: 24, borderRadius: c.radius, backgroundColor: c.gold }}><Text style={{ color: c.onGold, fontWeight: '700', fontSize: 18 }}>应用全局主题</Text></Pressable>
          <Text style={{ color: c.muted, fontSize: 14, lineHeight: 23, marginTop: 16 }}>沉浸播放可在任意主题中开启，布局单独选择。</Text>
        </> : <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 20 }}>{THEME_COLLECTIONS.map(item => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`预览${item.name}全局主题`} accessibilityState={{ selected: current?.id === item.id }} onPress={() => { setSelection(item) }} style={{ width: cardWidth }}>
          <ThemePreview collection={item} dark={previewDark} player={showPlayer} />
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', marginTop: 12 }}><Text style={{ color: c.text, fontSize: 20, fontWeight: '600', flex: 1 }}>{item.name}</Text>{current?.id === item.id && <Text style={{ color: c.gold, fontSize: 14 }}>使用中</Text>}</View>
          <Text style={{ color: c.muted, fontSize: 14, lineHeight: 22, marginTop: 5 }}>{item.description}</Text>
        </Pressable>)}</View>}
      </ScrollView>
    </View>
  </Modal>
}
