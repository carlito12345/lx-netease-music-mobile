import { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, FlatList, Image, Keyboard, Linking, Platform, Pressable, Text, TextInput, View, useWindowDimensions } from 'react-native'
import NativeGallery from '@/components/common/NativeGallery'
import { Navigation } from 'react-native-navigation'
import { FONT_LIBRARY_SCREEN } from '@/navigation/screenNames'
import { getStatusBarStyle } from '@/navigation/utils'
import themeState from '@/store/theme/state'
import OverlayHeader from '@/components/common/OverlayHeader'
import StatusBar from '@/components/common/StatusBar'
import { useAuralis } from '@/theme/auralis'
import { useSettingValue } from '@/store/setting/hook'
import { updateSetting } from '@/core/common'
import { fontPreview, ensurePlugin, loadPluginFont, lyricFontPlugin, usePlugins, pluginSize, type CatalogPlugin } from '@/plugins/features'
import { toast } from '@/utils/tools'
import { openDecorationCenter } from './decorationNavigation'
import DownloadBoard from '@/plugins/features/DownloadBoard'
import { FONT_REPOSITORY_PAGE_URL } from '@/config/publicServices'

let fontRequest = 0

function FontCard({ item, onApplied }: { item: CatalogPlugin, onApplied: () => void }) {
  const c = useAuralis(), plugins = usePlugins(), selected = useSettingValue('player.lyrics.font'), art = useSettingValue('player.lyrics.artFont')
  const [preview, setPreview] = useState(''), [error, setError] = useState(false), [revision, setRevision] = useState(0)
  const installed = plugins.installed.some(font => font.id === item.id), active = plugins.pending.includes(item.id), progress = plugins.progressById[item.id]
  useEffect(() => {
    if (!item.preview) return
    let alive = true; setError(false)
    void fontPreview(item.id).then(path => { if (alive) setPreview('file://' + path) }).catch(() => { if (alive) setError(true) })
    return () => { alive = false }
  }, [item.id, item.version, item.preview, revision])
  const apply = async () => {
    const request = ++fontRequest
    try {
      await ensurePlugin(item.id)
      if (request !== fontRequest) return
      updateSetting({ 'player.lyrics.font': item.id.replace(/^font\./, ''), 'player.lyrics.artFont': true }); onApplied()
    } catch (cause) { toast(cause instanceof Error ? cause.message : '字体下载失败，请重试') }
  }
  return <View style={{ marginBottom: 20, gap: 12 }}>
    <View style={{ minHeight: 90, aspectRatio: 4, borderRadius: 14, overflow: 'hidden', backgroundColor: '#f8f6f2', alignItems: 'center', justifyContent: 'center' }}>
      {!item.preview ? <Text style={{ color: '#455064' }}>在扩展中心预览已下载字体</Text>
        : preview ? <Image accessibilityLabel={`${item.name}字体预览`} source={{ uri: preview }} resizeMode="contain" style={{ width: '100%', height: '100%' }} />
        : error ? <Pressable accessibilityRole="button" accessibilityLabel={`重试${item.name}预览`} onPress={() => { setRevision(n => n + 1) }} style={{ padding: 20 }}><Text style={{ color: '#455064' }}>预览暂未加载，点此重试</Text></Pressable> : <ActivityIndicator color="#455064" />}
    </View>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}><View style={{ flex: 1 }}>
      <Text style={{ color: c.text, fontSize: 18, fontWeight: '600' }}>{item.name}</Text>
      <Text style={{ color: c.muted, fontSize: 14, marginTop: 6 }}>{installed ? '已下载 · 离线可用' : pluginSize(item.bytes)} · {item.requiresAuthorization ? '原库标注需授权' : item.license ?? '原库说明'}</Text>
      {item.sourceUrl && <Pressable accessibilityRole="link" accessibilityLabel={`查看${item.name}来源与许可`} onPress={() => { void Linking.openURL(item.sourceUrl!).catch(() => { toast('暂时无法打开字体来源') }) }} style={{ minHeight: 48, justifyContent: 'center' }}><Text style={{ color: c.gold, fontSize: 14 }}>字体来源与许可</Text></Pressable>}
    </View><Pressable accessibilityRole="button" accessibilityLabel={`${installed ? '应用' : '下载并应用'}${item.name}`} disabled={active} onPress={() => { void apply() }}
      style={({ pressed }) => ({ minHeight: 48, paddingHorizontal: 16, borderRadius: 14, justifyContent: 'center', backgroundColor: c.gold, opacity: pressed || active ? .65 : 1 })}>
      <Text style={{ color: c.onGold, fontSize: 15, fontWeight: '600' }}>{active ? progress?.phase === 'queued' ? '排队等待' : `${Math.round((progress?.fraction ?? 0) * 100)}%` : installed && art && selected === item.id.replace(/^font\./, '') ? '正在使用' : installed ? '应用' : '下载并应用'}</Text>
    </Pressable></View>
  </View>
}
export const openFontLibrary = () => { openDecorationCenter('fonts') }

export default function FontLibrary({ componentId }: { componentId: string }) {
  const c = useAuralis(), plugins = usePlugins()
  const selectedFont = useSettingValue('player.lyrics.font'), artFont = useSettingValue('player.lyrics.artFont')
  const { fontScale } = useWindowDimensions()
  useEffect(() => { Navigation.mergeOptions(componentId, { statusBar: { drawBehind: true, backgroundColor: 'transparent', style: getStatusBarStyle(c.isDark) } }) }, [componentId, c.isDark])
  const onClose = () => { Keyboard.dismiss(); void Navigation.dismissModal(componentId).catch(() => {}) }
  const [query, setQuery] = useState('')
  const fonts = useMemo(() => plugins.catalog.filter(font => font.kind === 'font'), [plugins.catalog])
  const searchable = useMemo(() => fonts.map(font => ({ font, text: `${font.name} ${font.category ?? ''} ${font.sourcePath ?? ''}`.toLowerCase() })), [fonts])
  const filtered = useMemo(() => { const key = query.trim().toLowerCase(); return key ? searchable.filter(item => item.text.includes(key)).map(item => item.font) : fonts }, [fonts, searchable, query])
  if (Platform.OS === 'android') return <NativeGallery title={`艺术字体 · ${fonts.length} 个文件`} onClose={onClose}
    items={[...fonts.map(font => ({ label: font.name, plugin: font.id, preview: font.preview, selected: artFont && font.id === lyricFontPlugin(selectedFont), installed: plugins.installed.some(item => item.id === font.id),
      detail: `${font.category ?? ''} · ${pluginSize(font.bytes)} · ${font.requiresAuthorization ? '原库标注需授权' : font.license ?? '原库说明'}`, size: pluginSize(font.bytes), action: 'apply',
      secondary: font.sourceUrl ? [{ label: '字体来源与许可', action: 'license' }] : [], url: font.sourceUrl })), { label: '字体库原仓库', action: 'repository' }]}
    onSelect={async item => {
      if (item.action === 'repository') { await Linking.openURL(FONT_REPOSITORY_PAGE_URL); return }
      if (item.action === 'license' && item.url) { await Linking.openURL(item.url); return }
      const request = ++fontRequest
      await ensurePlugin(item.plugin!)
      if (request !== fontRequest) return
      await loadPluginFont(item.plugin!)
      if (request !== fontRequest) return
      updateSetting({ 'player.lyrics.font': item.plugin!.replace(/^font\./, ''), 'player.lyrics.artFont': true }); onClose()
    }} />
  return <View style={{ flex: 1, backgroundColor: c.background, paddingTop: StatusBar.currentHeight }}><StatusBar hidden={false} /><View style={{ flex: 1, width: '100%', maxWidth: 760, alignSelf: 'center', paddingHorizontal: 22 }}>
    <OverlayHeader title="在线艺术字体库" onClose={onClose} />
    <Text style={{ color: c.muted, fontSize: 15, lineHeight: 23, marginBottom: 12 }}>共 {fonts.length} 款。选中的字体从原仓库下载，下载后可离线使用。</Text>
    <TextInput accessibilityLabel="搜索字体" placeholder="搜索字体名称、字重或分类" placeholderTextColor={c.muted} defaultValue="" onChangeText={setQuery} autoCorrect={false} autoCapitalize="none" returnKeyType="search" onSubmitEditing={Keyboard.dismiss} clearButtonMode="while-editing" style={{ color: c.text, backgroundColor: c.raised, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, height: Math.ceil(32 * fontScale + 24), fontSize: 16, lineHeight: 32, includeFontPadding: false, textAlignVertical: 'center', marginBottom: 16 }} />
    <FlatList style={{ flex: 1 }} data={filtered} keyExtractor={font => font.id} initialNumToRender={3} maxToRenderPerBatch={2} windowSize={3} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" renderItem={({ item }) => <FontCard item={item} onApplied={onClose} />} ListEmptyComponent={<Text style={{ color: c.muted, paddingVertical: 24 }}>没有找到这款字体，换个名字试试。</Text>} ListFooterComponent={<Pressable accessibilityRole="link" onPress={() => { void Linking.openURL(FONT_REPOSITORY_PAGE_URL).catch(() => { toast('暂时无法打开字体库') }) }} style={{ minHeight: 52, justifyContent: 'center', alignItems: 'center' }}><Text style={{ color: c.gold, fontSize: 16 }}>字体库原仓库</Text></Pressable>} />
  </View><DownloadBoard /></View>
}
