import { useEffect, useMemo, useRef, useState } from 'react'
import { Image, Linking, processColor } from 'react-native'
import NativeGallery, { type GalleryItem } from '@/components/common/NativeGallery'
import { FONT_REPOSITORY_PAGE_URL, PLUGIN_REPOSITORY_PAGE_URL } from '@/config/publicServices'
import { useSetting } from '@/store/setting/hook'
import { updateSetting } from '@/core/common'
import { setTheme } from '@/core/theme'
import { useAuralis, playerComposition, type ThemeCollection } from '@/theme/auralis'
import { BUNDLED_THEME_COLLECTIONS } from '@/theme/pluginThemes'
import liquidGlass from '@/theme/liquidGlass.json'
import themePreviews from '@/theme/themePreviewData.json'
import { applyCollection, type AppearanceMode } from '@/theme/appearance'
import { ensurePlugin, installPlugin, installedPlugin, pluginReady, pluginData, pluginFile, loadPluginFont, usePlugins, pluginSize, lyricPlugin, lyricFontPlugin, externalPlugin, refreshPlugins, importPlugin, removePlugin, rollbackPlugin } from '@/plugins/features'
import { selectFile, temporaryDirectoryPath, unlink } from '@/utils/fs'
import { confirmDialog } from '@/utils/tools'
import { LYRIC_STYLES, RIPPLE_MATERIALS, lyricPalette } from './lyricStyles'
import { EFFECT_GROUPS, FOLIA_BACKGROUNDS, foliaEmbedUrl } from './immersiveEffects'
import { VISUAL_MODES, VISUAL_PALETTES, visualColors } from './visualEffects'
import { BACKGROUNDS, appearancePolicy, backgroundScrim } from './playbackAppearance'
import { backgroundShader } from './auralisBackgroundShaders'
import { lyricGradientStops, lyricGradientPalettes } from './lyricAppearance'
import { INTERFACE_FONT } from '@/theme/interfaceFont'
import { closeDecorationCenter, useDecorationNavigation, type DecorationPage } from './decorationNavigation'
import { toggleTranslation } from '@/core/lyric'
import { saveData } from '@/plugins/storage'
import { storageDataPrefix } from '@/config/constant'
import settingState from '@/store/setting/state'
import { extensionCategory, extensionEntries } from '@/plugins/features/center'
import { EqualizerSheet } from '@/plugins/features/views'
import { toast } from '@/utils/tools'
import { versionCode } from '../../../package.json'
import { openCoverWorld } from './coverWorld'

type ThemeChoice = { plugin: string, name: string, collection?: ThemeCollection, themeId?: string, isDark?: boolean, palette?: Record<string, string> }
const themes: ThemeChoice[] = [
  ...BUNDLED_THEME_COLLECTIONS.map(collection => ({ plugin: '', name: collection.name, collection })),
  { plugin: 'theme.liquid', name: liquidGlass.name, collection: liquidGlass },
  ...themePreviews as ThemeChoice[],
]
const themeChoiceId = (row: ThemeChoice) => row.plugin || 'theme.' + row.collection?.id
const pages = [
  { id: 'themes', label: '主题', detail: '全局配色与界面风格', icon: 'palette' },
  { id: 'visuals', label: '播放器', detail: '播放器界面的背景、封面和音乐律动', icon: 'auto-awesome' },
  { id: 'lyrics', label: '沉浸歌词', detail: '独立全屏歌词，可选择经典排版或原版场景', icon: 'lyrics' },
  { id: 'fonts', label: '字体', detail: '选择字体，在歌词中预览效果', icon: 'format-size' },
  { id: 'functions', label: '功能', detail: 'EQ 与播放扩展，点选后直接使用', icon: 'tune' },
]
const colorRoles = ['background', 'surface', 'raised', 'border', 'text', 'muted', 'gold', 'onGold'] as const
const nativeColors = (colors: Record<typeof colorRoles[number], string> & { accentEnd?: string }) => ({ ...Object.fromEntries(colorRoles.map(key => [key, processColor(colors[key] as any)])), accentEnd: processColor(colors.accentEnd ?? colors.gold) })

/** 复用现有插件下载、字体注册和播放配置；预览草稿仅在点击应用后保存。 */
export default function DecorationCenter({ appearance }: { appearance: Record<string, any> }) {
  const navigation = useDecorationNavigation()
  return navigation.visible ? <DecorationPanel key={navigation.serial} appearance={appearance} navigation={navigation} /> : null
}
function DecorationPanel({ appearance, navigation }: { appearance: Record<string, any>, navigation: ReturnType<typeof useDecorationNavigation> }) {
  const settings = useSetting(), plugins = usePlugins(), current = useAuralis()
  const catalogConfigured = plugins.catalogConfigured !== false
  const [page, setPage] = useState<DecorationPage>(navigation.page), [draft, setDraft] = useState<Partial<LX.AppSetting>>(() => navigation.plugin.startsWith('lyrics.ripple.') ? { 'ui.immersiveRippleMaterial': navigation.plugin.slice('lyrics.ripple.'.length) as LX.AppSetting['ui.immersiveRippleMaterial'] } : {})
  const focused = useRef(false)
  const [theme, setThemeChoice] = useState<ThemeChoice>(), [dark, setDark] = useState(current.isDark)
  const [mode, setMode] = useState<AppearanceMode>(settings['common.isAutoTheme'] ? 'system' : current.isDark ? 'dark' : 'light'), [selection, setSelection] = useState<Record<string, string>>({})
  const [actionError, setError] = useState(''), [fontRevision, setFontRevision] = useState(0), [applied, setApplied] = useState(false)
  const [fontRestoreError, setFontRestoreError] = useState('')
  const [fontLoad, setFontLoad] = useState<{ directory: string, revision: number, error?: string }>()
  const [themePreview, setThemePreview] = useState<'home' | 'player'>('home')
  const [equalizer, setEqualizer] = useState(false)
  const value = { ...settings, ...draft }
  const activeTheme = themes.find(row => row.collection ? row.collection.id === current.collection?.id : row.themeId === settings['theme.id']) ?? themes[0]
  const previewTheme = theme ?? activeTheme
  const palette = previewTheme.collection?.[dark ? 'dark' : 'light'] ?? previewTheme.palette ?? current
  const lyricColors = lyricPalette({ ...current, ...palette, isDark: previewTheme.isDark ?? dark, collection: previewTheme.collection } as ReturnType<typeof useAuralis>, value['ui.immersiveLyricStyle'], value['ui.immersiveFollowTheme'], value['ui.immersiveRippleMaterial'])
  const lyricData = pluginData<{ shaders?: Record<string, string> }>(lyricPlugin(value['ui.immersiveLyricStyle'], value['ui.immersiveRippleMaterial']))
  const ownShader = value['ui.immersiveLyricStyle'] === 'ripple' && lyricData?.shaders?.ripple ? `#define MATERIAL_${value['ui.immersiveRippleMaterial'].toUpperCase()}\n${lyricData.shaders.ripple}` : lyricData?.shaders?.[value['ui.immersiveLyricStyle']] ?? ''
  const policy = appearancePolicy(value['player.appearance.performance'], value['player.appearance.motion'], value['player.appearance.lyricBlur'], value['player.appearance.lyricSpring'], value['player.appearance.coverAnimation'], value['player.appearance.fps'])
  const requestedFont = value['player.lyrics.artFont'] ? lyricFontPlugin(value['player.lyrics.font']) : ''
  const installedFont = requestedFont ? installedPlugin(requestedFont) : undefined
  const activeFontLoad = fontLoad?.directory === installedFont?.directory && fontLoad?.revision === fontRevision ? fontLoad : undefined
  const font = activeFontLoad && !activeFontLoad.error ? installedFont : undefined
  const interfaceFont = settings['ui.font'] === 'source-han' ? installedPlugin(INTERFACE_FONT) : undefined
  const chosenFont = font?.descriptor.family ?? appearance.interfaceFamily ?? 'sans-serif'
  const fontEntry = plugins.catalog.find(row => row.id === requestedFont && row.kind === 'font')
  const recoverableFont = fontEntry?.localRecovery === true || (requestedFont === 'font.wenkai' && !!activeFontLoad?.error)
  const downloadableFont = !!fontEntry?.directFont && !fontEntry.localOnly && fontEntry.minHost <= versionCode
  const fontRequired = page === 'fonts' && (!!installedFont || downloadableFont)
  const error = actionError || (fontRequired ? activeFontLoad?.error ?? '' : '')
  const restoreSavedFont = (page === 'lyrics' || page === 'fonts') && fontEntry?.localRecovery === true && !installedFont &&
    settings['player.lyrics.artFont'] && requestedFont === lyricFontPlugin(settings['player.lyrics.font'])
  useEffect(() => {
    if (!restoreSavedFont) return
    let active = true
    setFontRestoreError('')
    void ensurePlugin(requestedFont).catch(cause => {
      if (active) setFontRestoreError(cause instanceof Error ? cause.message : '内置字体恢复失败')
    })
    return () => { active = false }
  }, [restoreSavedFont, requestedFont])
  useEffect(() => {
    if (!installedFont) return
    const { id, directory } = installedFont
    let active = true
    void loadPluginFont(id).then(() => {
      if (active) setFontLoad({ directory, revision: fontRevision })
    }).catch(cause => {
      if (active) setFontLoad({ directory, revision: fontRevision, error: cause instanceof Error ? cause.message : '字体加载失败，请重试下载' })
    })
    return () => { active = false }
  }, [installedFont?.id, installedFont?.directory, fontRevision])
  const effect = value['ui.immersiveExternalEffect'], external = effect !== 'native' ? effect.split(':') : null
  const previewAppearance = {
    ...appearance, ...nativeColors(lyricColors), style: value['ui.immersiveLyricStyle'], material: value['ui.immersiveRippleMaterial'],
    effect, effectPlugin: external ? externalPlugin(external[0], external[1]) : '',
    backgroundMode: value['ui.immersiveBackground'], shader: value['ui.immersiveBackground'] === 'theme' ? ownShader : backgroundShader(value['ui.immersiveBackground']) ?? '',
    scrim: backgroundScrim(lyricColors), shaderPalette: [lyricColors.raised, lyricColors.surface, lyricColors.text].map(color => processColor(color)),
    shaderAmplitude: value['ui.immersiveLyricStyle'] === 'ripple' ? lyricColors.isDark ? 1 : .48 : .06,
    petArtwork: pluginFile('lyrics.pet', 'lyric-puppy.webp') ? 'file://' + pluginFile('lyrics.pet', 'lyric-puppy.webp') : '',
    selectedInstalled: external ? pluginReady(externalPlugin(external[0], external[1])) : pluginReady(lyricPlugin(value['ui.immersiveLyricStyle'], value['ui.immersiveRippleMaterial'])),
    isDark: lyricColors.isDark, externalPalette: [lyricColors.gold, lyricColors.background, lyricColors.muted, lyricColors.text],
    foliaBackground: value['ui.immersiveFoliaBackground'], foliaBackgroundUrl: foliaEmbedUrl(value['ui.immersiveFoliaBackgroundUrl']),
    fontRatio: value['playDetail.vertical.style.lrcFontSize'] / 200, alignment: value['player.lyrics.alignment'], translation: value['player.isShowLyricTranslation'],
    ...policy, fontRevision, intensity: value['ui.immersiveRippleIntensity'], effectsAllowed: true, effectsBlocked: false,
    lyric: { ...appearance.lyric, family: chosenFont, fontPlugin: font?.id ?? (interfaceFont && interfaceFont.descriptor.family === chosenFont ? interfaceFont.id : ''), art: !!font,
      weight: value['player.lyrics.weight'], spacing: value['player.lyrics.lineSpacing'], text: lyricColors.text, muted: lyricColors.muted,
      colors: lyricGradientStops(lyricColors, value['playDetail.effect.lyricGradient.preset'], value['playDetail.effect.lyricGradient.enabled']),
      glow: value['player.lyrics.glow'], focus: value['player.lyrics.focus'], alternate: value['player.lyrics.alternate'], animation: value['player.lyrics.animation'] },
  }
  const player = { ...previewAppearance, ...nativeColors(palette as any), uiMaterial: previewTheme.collection?.material ?? 'classic', isDark: previewTheme.isDark ?? dark, simple: settings['ui.simpleMode'], systemTop: 0, composition: playerComposition(previewTheme.collection?.material ?? 'classic'),
    coverStyle: value['playDetail.cover.style'], lyricsPage: false, radius: 16, spin: value['playDetail.isCoverSpin'] && policy.coverAnimation && policy.motion,
    backgroundMode: settings['ui.simpleMode'] && value['player.appearance.background'] === 'theme' ? 'cover' : value['player.appearance.background'], shader: backgroundShader(value['player.appearance.background']) ?? '',
    visual: { mode: value['player.visual.mode'], gain: value['player.visual.gain'], opacity: value['player.visual.opacity'], glow: value['player.visual.glow'], colors: visualColors(value['player.visual.palette'], palette.gold, value['player.visual.colorA'], value['player.visual.colorB']), profile: pluginData('visual.' + value['player.visual.mode'])?.native },
    immersive: previewAppearance,
  }
  const items = useMemo<GalleryItem[]>(() => {
    switch (page) {
      case 'themes': return themes.map(row => ({ label: row.name, detail: row.collection?.description ?? '全局配色', id: themeChoiceId(row), plugin: row.plugin,
        installed: !row.plugin || pluginReady(row.plugin), selected: themeChoiceId(previewTheme) === themeChoiceId(row), category: row.collection ? '主题风格' : '基础配色' }))
      case 'lyrics': return [
        ...LYRIC_STYLES.map(row => ({ id: 'lyric.' + row.id, label: row.name, style: row.id, effect: 'native', plugin: lyricPlugin(row.id, value['ui.immersiveRippleMaterial']), installed: pluginReady(lyricPlugin(row.id, value['ui.immersiveRippleMaterial'])), selected: effect === 'native' && value['ui.immersiveLyricStyle'] === row.id, detail: row.detail, category: '经典排版' })),
        ...EFFECT_GROUPS.flatMap(group => group.modes.map(([id, label]) => ({ id: externalPlugin(group.engine, id), label, detail: `${group.title} 原版沉浸场景`, effect: `${group.engine}:${id}`, plugin: externalPlugin(group.engine, id), installed: pluginReady(externalPlugin(group.engine, id)), selected: effect === `${group.engine}:${id}`, category: group.title }))),
      ]
      case 'fonts': return plugins.catalog.filter(row => row.kind === 'font').map(row => ({ id: row.id, label: row.name, plugin: row.id, font: true, preview: row.preview, selected: row.id === requestedFont, installed: pluginReady(row.id), category: row.localRecovery ? '离线恢复' : row.directFont ? '在线字库' : '本机字体',
        detail: `${pluginSize(row.bytes)} · ${row.requiresAuthorization ? '原库标注需授权' : row.license ?? '原库说明'}`, url: row.sourceUrl }))
      case 'visuals': return [
        ...BACKGROUNDS.map(row => ({ id: 'background.' + row.id, label: row.name, detail: row.detail, key: 'player.appearance.background', value: row.id, plugin: ['aurora', 'metal', 'fluid'].includes(row.id) ? 'background.' + row.id : '', installed: !['aurora', 'metal', 'fluid'].includes(row.id) || pluginReady('background.' + row.id), selected: value['player.appearance.background'] === row.id, category: '播放器背景' })),
        ...VISUAL_MODES.map(row => ({ id: 'visual.' + row.id, label: row.name, detail: row.detail, key: 'player.visual.mode', value: row.id, plugin: row.id === 'off' ? '' : 'visual.' + row.id, installed: row.id === 'off' || pluginReady('visual.' + row.id), selected: value['player.visual.mode'] === row.id, category: '音乐律动' })),
      ]
      case 'functions': return [{
        id: 'equalizer.graphic', label: '图示均衡器', installed: true, equalizer: true, category: 'EQ 音效', detail: '内置十段调音 · 点按打开',
      }, ...extensionEntries(plugins.catalog, plugins.installed).filter(row =>
        row.id !== 'equalizer.graphic' && ['equalizer', 'function'].includes(extensionCategory(row)),
      ).map(row => ({
        id: row.id, label: row.name, plugin: row.id, installed: pluginReady(row.id), category: row.kind === 'equalizer' ? 'EQ 音效' : '播放扩展',
        equalizer: row.kind === 'equalizer', detail: pluginReady(row.id) ? '已安装 · 点按打开' : pluginSize(row.bytes), minHost: row.minHost,
      }))]
    }
  }, [page, plugins.catalog, plugins.installed, theme, current.collection, settings['theme.id'], effect, requestedFont, JSON.stringify(draft)])
  const selected = items.find(row => row.id === selection[page]) ?? (page === 'lyrics' && external ? items.find(row => row.effect === effect) : undefined) ?? items.find(row => row.selected)
  const classicLyric = page === 'lyrics' && selected?.effect === 'native' && !!selected.style
  const optionalLyricPlugin = classicLyric && selected?.plugin && !pluginReady(selected.plugin) ? selected.plugin : ''
  const selectedEntry = plugins.catalog.find(row => row.id === selected?.plugin)
  const downloadsAvailable = page === 'fonts' ? downloadableFont || !!installedFont && !!activeFontLoad?.error : catalogConfigured
  const selectedStatus = optionalLyricPlugin ? '经典排版可用 · 附加效果未下载' : selected?.plugin
    ? pluginReady(selected.plugin) ? '已下载'
      : selectedEntry?.localRecovery ? '可离线恢复'
        : selectedEntry && downloadsAvailable ? `待下载 · ${pluginSize(selectedEntry.bytes)}`
        : catalogConfigured ? '待更新目录' : '在线目录未配置'
    : '内置可用'
  const previewKind = page === 'themes' ? themePreview : page === 'lyrics' || page === 'fonts' ? 'immersive' : 'player'
  const previewUsesLyrics = previewKind !== 'home' && page !== 'functions'
  const fontNeedsAttention = previewUsesLyrics && !!requestedFont && (!installedFont || !!activeFontLoad?.error)
  const fontHelp = page !== 'fonts' && fontNeedsAttention
  const fontHint = !previewUsesLyrics || !requestedFont || font ? ''
    : recoverableFont ? fontRestoreError ? '所选文楷恢复失败，可在字体页重试' : '所选文楷可离线恢复'
      : activeFontLoad?.error ? '艺术字体加载失败，可在字体页重试'
      : installedFont ? '正在加载艺术字体'
        : downloadableFont ? '所选艺术字体尚未下载，可在字体页下载'
          : '所选艺术字体未安装，可在字体页选择或导入'
  const originalInPreview = previewKind === 'immersive' && !!external
  const previewBackground = previewKind === 'immersive' ? value['ui.immersiveBackground'] : value['player.appearance.background']
  const usesSavedLyricBackground = previewKind === 'immersive' && !draft['ui.immersiveBackground']
  const previewIds = page === 'functions' ? [] : [
    ...(page === 'themes' && theme?.plugin ? [theme.plugin] : []),
    ...(fontRequired && !restoreSavedFont ? [requestedFont] : []),
    ...(previewKind === 'immersive' && external ? [externalPlugin(external[0], external[1])] : previewKind === 'player' && value['player.visual.mode'] !== 'off' ? ['visual.' + value['player.visual.mode']] : []),
    ...(previewKind !== 'home' && !originalInPreview && !usesSavedLyricBackground && ['aurora', 'metal', 'fluid'].includes(previewBackground) ? ['background.' + previewBackground] : []),
  ]
  useEffect(() => {
    let current = true
    void Promise.all(previewIds.map(ensurePlugin))
      .catch(cause => { if (current) setError(cause instanceof Error ? cause.message : '预览尚未准备完成，请重试下载') })
    return () => { current = false }
  }, [previewIds.join('|')])
  const toggle = (label: string, key: keyof LX.AppSetting, plugin = '') => ({ label, key, type: 'toggle', value: value[key], plugin })
  const range = (label: string, key: keyof LX.AppSetting, min: number, max: number, step: number) => ({ label, key, type: 'range', value: value[key], min, max, step })
  const select = (label: string, key: keyof LX.AppSetting, choices: Array<{ label: string, value: any, plugin?: string }>) => ({ label, key, value: value[key], choices })
  const shared: GalleryItem[] = (appearance.settings as GalleryItem[] ?? []).filter(row => row.key && !['player.lyrics.font', 'player.lyrics.artFont', 'playDetail.effect.lyricGradient.preset'].includes(row.key)).map(row => ({ ...row, value: value[row.key as keyof LX.AppSetting] }))
  const originalControls = [range('当前句字重', 'player.lyrics.weight', 400, 800, 100), range('音乐响应强度', 'ui.immersiveRippleIntensity', 0, 2, .05),
    ...(external?.[0] === 'folia' ? [range('歌词字号', 'playDetail.vertical.style.lrcFontSize', 140, 340, 10), select('Folia 背景', 'ui.immersiveFoliaBackground', FOLIA_BACKGROUNDS.map(([id, label]) => ({ label, value: id }))), ...(value['ui.immersiveFoliaBackground'] === 'url' ? [{ label: '背景网页', key: 'ui.immersiveFoliaBackgroundUrl', type: 'text', value: value['ui.immersiveFoliaBackgroundUrl'], placeholder: 'https://…' }] : [])] : []),
    ...shared.filter(row => ['player.appearance.performance', 'player.appearance.motion'].includes(row.key))]
  const controls = page === 'themes' ? previewTheme.collection ? [
    { label: '外观模式', key: '$mode', value: mode, choices: [{ label: '跟随系统', value: 'system' }, { label: '亮色', value: 'light' }, { label: '深色', value: 'dark' }] },
  ] : [] : page === 'lyrics' ? originalInPreview ? originalControls : [...shared.filter(row => ['歌词排版', '歌词高亮', '音乐律动'].includes(row.group)),
    ...(value['playDetail.effect.lyricGradient.enabled'] ? [select('渐变配色', 'playDetail.effect.lyricGradient.preset', lyricGradientPalettes().map(row => ({ label: row.name, value: row.id, plugin: 'visual.lyric-prism' })))] : []),
    ...(value['ui.immersiveLyricStyle'] === 'ripple' ? [select('涟漪材质', 'ui.immersiveRippleMaterial', RIPPLE_MATERIALS.map(row => ({ label: row.name, value: row.id, plugin: 'lyrics.ripple.' + row.id })))] : []),
    select('歌词背景', 'ui.immersiveBackground', BACKGROUNDS.map(row => ({ label: row.name, value: row.id, plugin: ['aurora', 'metal', 'fluid'].includes(row.id) ? 'background.' + row.id : '' }))), toggle('跟随全局主题', 'ui.immersiveFollowTheme'), select('歌词净化', 'player.lyrics.cleanup', [{ label: '关闭', value: 'off' }, { label: '标准', value: 'standard', plugin: 'visual.lyric-cleanup' }, { label: '深度', value: 'deep', plugin: 'visual.lyric-cleanup' }])]
    : page === 'fonts' ? [toggle('使用艺术字体', 'player.lyrics.artFont'), ...(!external || external[0] === 'folia' ? [range('歌词字号', 'playDetail.vertical.style.lrcFontSize', 140, 340, 10)] : []), ...(!external ? [range('行间距', 'player.lyrics.lineSpacing', 1.1, 2, .1)] : []), range('当前句字重', 'player.lyrics.weight', 400, 800, 100)]
      : page === 'functions' ? []
        : [select('封面样式', 'playDetail.cover.style', [{ label: '方形封面', value: 'rounded' }, { label: '黑胶唱片', value: 'vinyl' }]), toggle('唱片旋转', 'playDetail.isCoverSpin'), select('视效配色', 'player.visual.palette', VISUAL_PALETTES.map(row => ({ label: row.name, value: row.id }))), range('律动强度', 'player.visual.gain', .25, 2.5, .05), range('视效透明度', 'player.visual.opacity', .1, .7, .05), toggle('柔光', 'player.visual.glow'), ...shared.filter(row => row.group === '外观与动态效果' && !['player.appearance.background', 'ui.immersiveBackground', 'ui.immersiveFollowTheme'].includes(row.key))]
  const dirty = !!theme || Object.keys(draft).length > 0
  const pendingId = previewIds.find(id => plugins.pending.includes(id)) ?? (selected?.plugin && plugins.pending.includes(selected.plugin) ? selected.plugin : '')
  const pending = !!pendingId
  const optionalLyricDownloadPending = pending && pendingId === optionalLyricPlugin
  const progress = pendingId ? plugins.progressById[pendingId] : undefined
  const prepare = async (item: GalleryItem) => {
    if (!item.plugin) return
    try { await ensurePlugin(item.plugin) }
    catch (cause) { setError(cause instanceof Error ? cause.message : '下载未完成，请重试'); throw cause }
  }
  const onSelect = async (item: GalleryItem) => {
    setError('')
    if (item.action === 'page') { setPage(item.value); return }
    if (item.action === 'fontHelp') { setPage('fonts'); return }
    if (item.action === 'previewPage') { setThemePreview(item.value); return }
    if (item.action === 'previewMode') { setMode(item.value); setDark(item.value === 'dark'); setThemeChoice(previewTheme); setApplied(false); return }
    if (item.action === 'refresh') { await refreshPlugins(); return }
    if (item.action === 'updateAll') {
      const updates = plugins.catalog.filter(row => installedPlugin(row.id) && !pluginReady(row.id) && row.minHost <= versionCode)
      await Promise.all(updates.map(row => installPlugin(row.id))); toast('插件已更新'); return
    }
    if (item.action === 'repository') { await Linking.openURL(PLUGIN_REPOSITORY_PAGE_URL); return }
    if (item.action === 'fontRepository') { await Linking.openURL(FONT_REPOSITORY_PAGE_URL); return }
    if (item.action === 'import') {
      const file = await selectFile({ extTypes: ['lxpack'], toPath: temporaryDirectoryPath + '/lx-plugin-selected.lxpack' })
      if (file) try { await importPlugin(file.data.startsWith('/') ? 'file://' + file.data : file.data) } finally { await unlink(file.data).catch(() => {}) }
      return
    }
    if (item.action === 'remove' && selected?.plugin) {
      if (item.confirmed || await confirmDialog({ message: `移除${selected.label}？已保存的偏好会保留。` })) { await removePlugin(selected.plugin); setApplied(false) }
      return
    }
    if (item.action === 'rollback' && selected?.plugin) { await rollbackPlugin(selected.plugin); setApplied(false); return }
    if (item.action === 'license' && selected?.url) { await Linking.openURL(selected.url); return }
    if (item.action === 'download') {
      if (page === 'fonts' && installedFont && activeFontLoad?.error) {
        if (downloadableFont || recoverableFont) await installPlugin(requestedFont)
        setFontRevision(n => n + 1)
        return
      }
      const ids = previewIds.filter(id => !pluginReady(id))
      if (!ids.length && selected?.plugin) ids.push(selected.plugin)
      for (const id of ids) await installPlugin(id)
      setFontRevision(n => n + 1); return
    }
    if (page === 'functions' && item.action === 'preview') {
      setSelection(prior => ({ ...prior, [page]: item.id }))
      if (item.minHost > versionCode) throw new Error('请先更新播放器，再使用这款插件')
      await prepare(item)
      if (item.id === 'visual.cover-world' || item.id === 'visual.cover-flow') { closeDecorationCenter(); await openCoverWorld(item.id === 'visual.cover-flow' ? 'flow' : 'mosaic', { ...appearance, ...nativeColors(current) }); return }
      if (item.id === 'visual.lyric-cleanup') { setPage('lyrics'); setDraft(prior => ({ ...prior, 'player.lyrics.cleanup': value['player.lyrics.cleanup'] === 'off' ? 'standard' : value['player.lyrics.cleanup'] })); setApplied(false); return }
      if (item.equalizer) {
        if (item.id === 'equalizer.parametric' || item.id === 'equalizer.graphic') {
          updateSetting({ 'player.equalizerMode': item.id === 'equalizer.graphic' ? 'graphic' : 'parametric' })
        }
        setEqualizer(true)
      }
      else if (item.id === 'visual.lyric-prism') { setPage('lyrics'); setDraft(prior => ({ ...prior, 'playDetail.effect.lyricGradient.enabled': true })) }
      else if (item.id.startsWith('lyrics.')) {
        const keys: Record<string, keyof LX.AppSetting> = { 'lyrics.ink-glow': 'player.lyrics.glow', 'lyrics.ink-gradient': 'playDetail.effect.lyricGradient.enabled', 'lyrics.line-focus': 'player.lyrics.focus', 'lyrics.depth-alternate': 'player.lyrics.alternate' }
        if (keys[item.id]) { setDraft(prior => ({ ...prior, [keys[item.id]]: true })); setPage('lyrics'); setApplied(false) }
      } else toast(item.id === 'visual.recommendation-wall' ? '封面墙已就绪，在首页推荐中拖动封面即可使用' : '插件已就绪，可在对应功能中使用')
      return
    }
    if (item.action === 'apply') {
      const changes = { ...draft, ...item.settings } as Partial<LX.AppSetting>
      const next = { ...settings, ...changes }
      if (next['ui.immersiveFoliaBackground'] === 'url' && !foliaEmbedUrl(next['ui.immersiveFoliaBackgroundUrl'])) throw new Error('请输入完整的 https:// 背景网页地址')
      const ids = new Set<string>()
      previewIds.forEach(id => ids.add(id))
      const nextFontId = lyricFontPlugin(next['player.lyrics.font'])
      const fontChanged = !settings['player.lyrics.artFont'] || nextFontId !== lyricFontPlugin(settings['player.lyrics.font'])
      const nextFont = fontChanged && next['player.lyrics.artFont'] ? nextFontId : ''
      if (nextFont) ids.add(nextFont)
      if (changes['ui.immersiveExternalEffect'] && external) ids.add(externalPlugin(external[0], external[1]))
      if (changes['ui.immersiveRippleMaterial'] && next['ui.immersiveExternalEffect'] === 'native' && next['ui.immersiveLyricStyle'] === 'ripple') {
        ids.add(lyricPlugin('ripple', next['ui.immersiveRippleMaterial']))
      }
      if (changes['player.visual.mode'] && next['player.visual.mode'] !== 'off') ids.add('visual.' + next['player.visual.mode'])
      if (changes['player.appearance.background'] && ['aurora', 'metal', 'fluid'].includes(next['player.appearance.background'])) ids.add('background.' + next['player.appearance.background'])
      if (changes['ui.immersiveBackground'] && ['aurora', 'metal', 'fluid'].includes(next['ui.immersiveBackground'])) ids.add('background.' + next['ui.immersiveBackground'])
      if (changes['player.lyrics.cleanup'] && changes['player.lyrics.cleanup'] !== 'off') ids.add('visual.lyric-cleanup')
      for (const [key, id] of [['player.lyrics.glow', 'lyrics.ink-glow'], ['playDetail.effect.lyricGradient.enabled', 'lyrics.ink-gradient'], ['player.lyrics.focus', 'lyrics.line-focus'], ['player.lyrics.alternate', 'lyrics.depth-alternate']] as const) if (draft[key]) ids.add(id)
      for (const id of ids) await ensurePlugin(id)
      if (nextFont) await loadPluginFont(nextFont)
      if (theme?.plugin) await ensurePlugin(theme.plugin)
      if (theme?.collection) applyCollection(theme.collection, mode)
      else if (theme?.themeId) { updateSetting({ 'common.isAutoTheme': false }); setTheme(theme.themeId) }
      updateSetting(changes)
      if (changes['player.isShowLyricTranslation'] !== undefined) await toggleTranslation(changes['player.isShowLyricTranslation'])
      await saveData(storageDataPrefix.setting, settingState.setting)
      setDraft(changes)
      setApplied(true); return
    }
    if (item.action === 'setting') {
      if (item.key === '$mode') { setMode(item.value); setDark(item.value === 'system' ? current.isDark : item.value === 'dark'); setThemeChoice(previewTheme); setApplied(false); return }
      setDraft(prior => ({ ...prior, [item.key]: item.value })); setApplied(false)
      if (item.plugin && item.value !== false) await prepare(item)
      return
    }
    setSelection(prior => ({ ...prior, [page]: item.id })); setApplied(false)
    if (page === 'themes') { const row = themes.find(row => themeChoiceId(row) === item.id); setThemeChoice(row); await prepare(item); return }
    if (item.font) {
      setDraft(prior => ({ ...prior, 'player.lyrics.font': item.plugin!.replace(/^font\./, ''), 'player.lyrics.artFont': true }))
      return
    }
    if (item.effect) {
      setDraft(prior => ({ ...prior, 'ui.immersiveExternalEffect': item.effect, ...(item.style ? { 'ui.immersiveLyricStyle': item.style } : {}) }))
      if (item.effect === 'native' && item.style) return
    }
    else if (item.key) setDraft(prior => ({ ...prior, [item.key]: item.value }))
    await prepare(item)
  }
  useEffect(() => {
    if (focused.current || !navigation.plugin) return
    const item = items.find(row => row.plugin === navigation.plugin)
    if (!item) return
    focused.current = true
    void onSelect(item).catch(cause => { setError(cause instanceof Error ? cause.message : '预览尚未准备完成') })
  }, [navigation.plugin, items])
  return <><NativeGallery visible={navigation.visible && !equalizer} title="扩展中心" presentation="decorations" onClose={closeDecorationCenter} items={items} onSelect={onSelect}
    content={{ page, pages, controls, selectedId: selected?.id ?? '', selected, previewAppearance, player, previewKind,
      homeTheme: { ...nativeColors(palette as any), isDark: previewTheme.isDark ?? dark, material: previewTheme.collection?.material ?? 'classic', radius: previewTheme.collection?.radius ?? 22 },
      previewCovers: [require('@/resources/auralis/playlists.webp'), require('@/resources/auralis/rankings.webp'), require('@/resources/auralis/newest.webp')].map(image => Image.resolveAssetSource(image).uri),
      previewActions: page === 'themes' ? [{ label: '首页', description: '首页预览', action: 'previewPage', value: 'home', selected: themePreview === 'home' }, { label: '播放器', description: '播放器预览', action: 'previewPage', value: 'player', selected: themePreview === 'player' },
        ...(previewTheme.collection ? [{ label: '深色', action: 'previewMode', value: 'dark', selected: dark }, { label: '浅色', action: 'previewMode', value: 'light', selected: !dark }] : [])] : [],
      groupFilter: true, catalogConfigured, downloadsAvailable, updates: plugins.catalog.filter(row => installedPlugin(row.id) && !pluginReady(row.id) && row.minHost <= versionCode).length,
      selectedStatus,
      dirty, applied, error, pending, progress: progress?.fraction ?? 0,
      ready: previewIds.every(pluginReady) && (!fontRequired || !!font) && (classicLyric || page === 'themes' || page === 'fonts' || !selected?.plugin || pluginReady(selected.plugin)),
      optionalLyricDownload: !!optionalLyricPlugin, optionalLyricDownloadPending, fontHelp, recoverableFont,
      retryFontLoad: page === 'fonts' && !!installedFont && !!activeFontLoad?.error,
      canRemove: !!selected?.plugin && !!installedPlugin(selected.plugin) && !installedPlugin(selected.plugin)?.bundled,
      canRollback: !!selected?.plugin && !!installedPlugin(selected.plugin)?.rollback,
      hint: pending ? `${optionalLyricDownloadPending ? '正在下载附加效果' : '正在准备预览'} · ${Math.round((progress?.fraction ?? 0) * 100)}%` : error || fontHint || '点击应用保存当前搭配', fontRevision }} />
    {equalizer && <EqualizerSheet onClose={() => { setEqualizer(false) }} />}</>
}
