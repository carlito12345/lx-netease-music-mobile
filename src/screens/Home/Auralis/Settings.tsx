import { useEffect, useState, type ReactNode } from 'react'
import { StyleSheet, Switch, Text, View } from 'react-native'
import Slider from '@react-native-community/slider'
import { useSettingValue } from '@/store/setting/hook'
import { setNavActiveId, updateSetting } from '@/core/common'
import { applyCollection } from '@/theme/appearance'
import { useTheme } from '@/store/theme/hook'
import { THEME_COLLECTIONS, useAuralis } from '@/theme/auralis'
import PluginCenter from './PluginCenter'
import LyricStylePicker from '../../PlayDetail/LyricStylePicker'
import { immersiveDelaySeconds } from '../../PlayDetail/lyricStyles'
import ImmersiveDelayControl from '../../PlayDetail/ImmersiveDelayControl'
import { Action, Choice, Sheet } from './Primitives'
import SourceImport from './SourceImport'
import Diagnostics from './Diagnostics'
import DisplayScaleControl from './DisplayScaleControl'
import InterfaceFontControl from '@/components/common/InterfaceFontControl'
import AppearanceControls from '../../PlayDetail/AppearanceControls'
import { EqualizerSheet } from '@/plugins/features/views'
import { applySavedEqualizer } from '@/plugins/player/equalizer'
import { applyLoudnessControls, loudnessSources, maxLoudnessBoost, parseSourceOffsets, type LoudnessSource } from '@/plugins/player/audioOutput'
import Source from '../Views/Setting/settings/Basic/Source'
import { getCacheSize, clearCache } from '@/plugins/player/utils'
import { hasOverlayPermission, openOverlaySettings } from '@/plugins/miniplayer'
import { getAppCacheSize, clearAppCache } from '@/utils/nativeModules/cache'
import { clearMusicUrl } from '@/utils/data'
import { confirmDialog, toast } from '@/utils/tools'
import { sizeFormate } from '@/utils'
import { type SettingScreenIds } from '../Views/Setting/Main'
import NativeSettingsList from './NativeSettingsList'
import SettingsNavigation, { type SettingsRoute } from './SettingsNavigation'
import OptionRow from './OptionRow'
import { openReleasePage } from '@/core/version'

type BooleanKey = { [K in keyof LX.AppSetting]: LX.AppSetting[K] extends boolean ? K : never }[keyof LX.AppSetting]
function Group({ title, detail, children }: { title: string, detail?: string, children: ReactNode }) {
  const c = useAuralis()
  return <View style={s.group}>
    <Text accessibilityRole="header" style={{ color: c.muted, fontSize: 14, lineHeight: 20, fontWeight: '600', paddingHorizontal: 16, marginBottom: 8 }}>{title}</Text>
    <View style={{ gap: 8 }}>{children}</View>
    {detail && <Text style={[s.detail, { color: c.muted, marginTop: 8, paddingHorizontal: 16 }]}>{detail}</Text>}
  </View>
}
function Toggle({ setting, title, detail, icon, disabled, onChange }: {
  setting: BooleanKey, title: string, detail?: string, icon?: string, disabled?: boolean, onChange?: (value: boolean) => void,
}) {
  const c = useAuralis()
  const enabled = useSettingValue(setting)
  const change = (value: boolean) => { if (onChange) onChange(value); else updateSetting({ [setting]: value }) }
  return <OptionRow label={title} detail={detail} icon={icon} checked={enabled} disabled={disabled} onPress={() => { change(!enabled) }}
    trailing={<Switch accessible={false} disabled={disabled} value={enabled} onValueChange={change}
      thumbColor={enabled && !disabled ? c.gold : c.muted} trackColor={{ false: c.border, true: c.gold }} />} />
}

const sheetTitles = {
  quality: '默认播放音质',
  appearance: '外观模式',
  cache: '最大音频缓存',
  source: '选择音源',
  margin: '全屏边距',
  immersiveDelay: '沉浸等待时间',
  playbackAppearance: '播放背景与性能',
  displayScale: '显示大小 / DPI',
  blur: '模糊度',
  boost: '最大提升',
  offsets: '分源基准偏移',
  balance: '声道平衡',
} as const

const gainLabel = (value: number) => `${value > 0 ? '+' : ''}${value} dB`
const balanceLabel = (value: number) => value === 0 ? '居中' : `偏${value < 0 ? '左' : '右'} ${Math.round(Math.abs(value) * 100)}%`
const blurRadiusDp = (value: number) => Number.isFinite(value) ? Math.min(36, Math.max(8, value)) : 20

function Adjustment({ label, value, min, max, step, format, onChange }: {
  label: string, value: number, min: number, max: number, step: number, format: (value: number) => string, onChange: (value: number) => void
}) {
  const c = useAuralis()
  const [draft, setDraft] = useState<number | null>(null)
  const apply = (next: number) => {
    onChange(Math.max(min, Math.min(max, Math.round(next * 100) / 100)))
    setDraft(null)
  }
  return <View style={s.adjustment}>
    <View style={s.adjustmentButtons}>
      <Action label={`减少${label}`} icon="remove" disabled={value <= min} onPress={() => { apply(value - step) }} />
      <Text accessibilityLiveRegion="polite" style={{ color: c.text, fontSize: 24, fontWeight: '600' }}>{format(draft ?? value)}</Text>
      <Action label={`增加${label}`} icon="add" disabled={value >= max} onPress={() => { apply(value + step) }} />
    </View>
    <Slider accessibilityLabel={label} minimumValue={min} maximumValue={max} step={step} value={value} style={{ height: 48 }}
      minimumTrackTintColor={c.gold} maximumTrackTintColor={c.border} thumbTintColor={c.gold}
      onSlidingStart={setDraft} onValueChange={setDraft} onSlidingComplete={apply} />
  </View>
}

export default function Settings({ category, onCategory }: SettingsRoute) {
  const [pluginsOpen, setPluginsOpen] = useState(false)
  const c = useAuralis()
  const theme = useTheme()
  const quality = useSettingValue('player.playQuality')
  const automatic = useSettingValue('common.isAutoTheme')
  const cacheLimit = useSettingValue('player.cacheSize')
  const fullscreenMargin = useSettingValue('ui.fullscreenMargin')
  const immersiveDelay = immersiveDelaySeconds(useSettingValue('ui.immersiveEnterDelay'))
  const screensaver = useSettingValue('ui.immersiveScreensaver')
  const equalizerEnabled = useSettingValue('player.equalizerEnabled')
  const oemEqualizer = useSettingValue('player.equalizerEngine') === 'oem'
  const equalizerMode = useSettingValue('player.equalizerMode') === 'parametric' ? '音色曲线' : '十段图示 EQ'
  const loudness = useSettingValue('player.normalizeLoudness')
  const boost = maxLoudnessBoost(useSettingValue('player.loudnessMaxBoost'))
  const offsets = parseSourceOffsets(useSettingValue('player.loudnessSourceOffsets'))
  const balance = Math.min(1, Math.max(-1, Number(useSettingValue('player.eqBalance')) || 0))
  const motion = useSettingValue('player.appearance.motion')
  const blur = useSettingValue('ui.advancedBlur')
  const radius = blurRadiusDp(useSettingValue('ui.glassBlurRadius'))
  const [equalizerOpen, setEqualizerOpen] = useState(false)
  const [sheet, setSheet] = useState<keyof typeof sheetTitles | null>(null)
  const [gainSource, setGainSource] = useState<LoudnessSource | null>(null)
  const [cache, setCache] = useState('正在计算…')
  const [cleaning, setCleaning] = useState(false)
  const [sourceImport, setSourceImport] = useState(false)
  const [diagnostics, setDiagnostics] = useState(false)
  const [lyricStyles, setLyricStyles] = useState(false)
  const advanced = (id: SettingScreenIds) => { global.lx.settingActiveId = id; setNavActiveId('nav_setting') }
  const refreshCache = () => { void Promise.all([getCacheSize(), getAppCacheSize()]).then(([a, b]) => { setCache(sizeFormate(a + b)) }).catch(() => { setCache('暂时无法读取') }) }
  useEffect(() => { if (category === 'storage') refreshCache() }, [category])
  const applyLoudness = () => { void applyLoudnessControls().catch(() => { toast('音频设置已保存，重启应用后生效') }) }
  const clean = async () => {
    if (cleaning || !await confirmDialog({ message: '清理播放和图片缓存？已下载的音乐不会删除。' })) return
    setCleaning(true)
    try { await Promise.all([clearCache(), clearAppCache(), clearMusicUrl()]); refreshCache(); toast('缓存已清理') }
    catch { toast('缓存清理失败，请稍后重试') }
    finally { setCleaning(false) }
  }
  const qualities: Array<[LX.Quality, string]> = [['128k', '标准 · 128 kbps'], ['320k', '高品质 · 320 kbps'], ['flac', '无损 · FLAC'], ['hires', '高解析 · 24 bit']]
  return <>
    <SettingsNavigation category={category} onCategory={onCategory}>
      {page => (
        <NativeSettingsList key={page} types={{ group: Group, toggle: Toggle, choice: OptionRow, font: InterfaceFontControl }}>
          {page === 'sources' && <Group title="在线音源与平台">
            <OptionRow label="导入音源" icon="download" detail="手机扫码、链接或本地音源文件" onPress={() => { setSourceImport(true) }} />
            <OptionRow label="选择音源" icon="queue-music" detail="切换内置或已导入的音源" onPress={() => { setSheet('source') }} />
            <OptionRow label="账号中心" icon="person-outline" detail="连接音乐平台和浏览账号歌单" onPress={() => { global.app_event.showAccountLogin() }} />
            <Toggle setting="player.autoSource" title="自动选源" icon="shuffle" detail="当前平台无法播放时，搜索其他平台的匹配歌曲" />
          </Group>}
          {page === 'playback' && <>
            <Group title="音频输出">
              <Toggle setting="player.floatAudioOutput" title="32-bit 高解析输出" icon="waves" detail="支持时以 32-bit 浮点输出高解析音频，该输出会绕过软件音效。重启生效。" />
              <Toggle setting="player.preferSoftwareDecoder" title="兼容播放模式" icon="settings" detail="优先使用内置 FFmpeg 解码，可能增加耗电。重启生效。" />
              <Toggle setting="player.normalizeLoudness" title="响度均衡" icon="graphic-eq" detail="按播放音频估算并记住歌曲响度，使用 PCM 软件处理。重启生效。" />
              <OptionRow label="最大提升" icon="volume-up" detail={boost === 0 ? '仅压低' : gainLabel(boost)} disabled={!loudness || oemEqualizer} onPress={() => { setSheet('boost') }} />
              <OptionRow label="分源基准偏移" icon="tune" detail={Object.keys(offsets).length ? `已调整 ${Object.keys(offsets).length} 个播放来源` : '按实际播放来源补偿'} disabled={!loudness || oemEqualizer}
                onPress={() => { setGainSource(null); setSheet('offsets') }} />
              <OptionRow label="声道平衡" icon="headset" detail={oemEqualizer ? '由原车设置控制' : balanceLabel(balance)} disabled={oemEqualizer} onPress={() => { setSheet('balance') }} />
              <OptionRow label="音效均衡器" icon="equalizer" detail={oemEqualizer ? '正在使用原车 EQ' : `${equalizerEnabled ? '已开启' : '已关闭'} · ${equalizerMode}`} onPress={() => { setEqualizerOpen(true) }} />
            </Group>
            <Group title="播放偏好">
              <Toggle setting="common.startOnBoot" title="开机自动启动" icon="power-settings-new" detail="默认关闭；开启后系统启动时打开应用" />
              <Toggle setting="player.startupAutoPlay" title="启动后自动续播" icon="history" detail="从上次停下的歌曲继续播放" />
              <OptionRow label="默认播放音质" icon="music-note" detail={qualities.find(([id]) => id === quality)?.[1] ?? quality} onPress={() => { setSheet('quality') }} />
              <Toggle setting="player.preloadNext" title="预加载下一首" icon="skip-next" detail="提前解析并检查下一首的播放地址，会使用网络流量" />
              <Toggle setting="player.isHandleAudioFocus" title="音频焦点" icon="volume-off" detail="来电或其他应用播放时暂停音乐" />
              <OptionRow label="更多播放设置" icon="settings" detail="音频卸载、通知、蓝牙歌词和繁简转换" onPress={() => { advanced('player') }} />
            </Group>
          </>}
          {page === 'display' && <Group title="外观与屏幕">
            <Toggle setting="ui.simpleMode" title="精简模式" icon="view-carousel" detail="简洁推荐、曲库与大封面播放器，随时切回" />
            <InterfaceFontControl />
            <OptionRow label="扩展中心" icon="layers" detail="主题、歌词、字体与音效，选择后直接预览和应用" onPress={() => { setPluginsOpen(true) }} />
            <OptionRow label="显示大小 / DPI" icon="format-size" detail="应用内缩放，退出并重新启动后生效" onPress={() => { setSheet('displayScale') }} />
            <OptionRow label="外观模式" icon="palette" detail={automatic ? '跟随系统' : theme.isDark ? '深色' : '亮色'} onPress={() => { setSheet('appearance') }} />
            <Toggle setting="ui.keepAwake" title="保持屏幕常亮" icon="visibility-off" />
            <Toggle setting="ui.immersive" title="沉浸式全屏" icon="fullscreen" detail="隐藏状态栏和系统导航栏" />
            <Toggle setting="ui.playerFullscreen" title="播放页自动全屏" icon="fullscreen" detail="只在打开播放器时隐藏系统栏" />
            <OptionRow label="全屏边距" icon="fullscreen-exit" detail={fullscreenMargin ? `${fullscreenMargin} dp` : '无额外边距'} onPress={() => { setSheet('margin') }} />
            <OptionRow label="歌单与列表" icon="queue-music" detail="列表显示、收藏位置与菜单操作" onPress={() => { advanced('list') }} />
          </Group>}
          {page === 'motion' && <>
            <Group title="交互动效">
              <Toggle setting="player.appearance.motion" title="动效总开关" icon="auto-awesome" detail="控制界面转场与播放器动态效果" />
              <Toggle setting="ui.continuousMotion" title="连贯反馈" icon="layers" detail="详情与上一页联动。关闭后，详情以抽屉方式展开。" disabled={!motion} />
              <Toggle setting="ui.returnPreview" title="预测性返回预览" icon="arrow-back" detail="设置详情右滑、播放器顶部下拉时，跟随手指预览上一页" disabled={!motion} />
              <Toggle setting="ui.enhancedVisuals" title="增强视觉效果" icon="star-border" detail="增强菜单弹性、弹窗和玻璃质感。省电或低内存时自动简化。" />
            </Group>
            <Group title="高级模糊">
              <Toggle setting="ui.advancedBlur" title="高级模糊效果" icon="blur-on" detail="磨砂玻璃控件采样背后内容，Android 11 使用轻量模糊" />
              <OptionRow label="模糊度" icon="tune" detail={`${radius} dp`} disabled={!blur} onPress={() => { setSheet('blur') }} />
              <OptionRow label="播放背景与性能" icon="album" detail="封面氛围、四季流彩、液态金属与歌词排版" onPress={() => { setSheet('playbackAppearance') }} />
              <Toggle setting="theme.dynamicBg" title="透明播放背景" icon="album" detail="以当前歌曲封面渲染背景" />
            </Group>
          </>}
          {page === 'lyrics' && <Group title="歌词与悬浮显示">
            <OptionRow label="桌面歌词" icon="lyrics" detail="悬浮歌词、字号、颜色和位置" onPress={() => { advanced('lyric_desktop') }} />
            <Toggle setting="ui.playbackIsland" title="应用外灵动岛" icon="radio" detail="拖动曲目信息可移动，轻点展开控制，点右侧箭头返回播放器" onChange={value => {
              updateSetting({ 'ui.playbackIsland': value })
              if (value) void hasOverlayPermission().then(granted => { if (!granted) void openOverlaySettings() })
            }} />
            <OptionRow label="沉浸效果" icon="auto-awesome" detail="歌词样式与 Mineradio 特效，一处选择" onPress={() => { setLyricStyles(true) }} />
            <Toggle setting="player.lyrics.multiPlatform" title="多平台歌词" icon="language" detail="自动优选逐字歌词、翻译和罗马音，保留本地歌词优先" />
            <Toggle setting="ui.immersiveAutoEnter" title="播放页自动进入沉浸歌词" icon="timer" detail={`播放页无操作 ${immersiveDelay} 秒后进入`} />
            <Toggle setting="ui.immersiveScreensaver" title="沉浸歌词屏保" icon="movie" detail={`播放中闲置 ${immersiveDelay} 秒显示，轻触收起`} />
            {screensaver && <OptionRow label="授权应用外显示" icon="check-circle" detail="允许悬浮显示后，屏保可自动覆盖在当前应用上方" onPress={() => { void openOverlaySettings() }} />}
            <OptionRow label="沉浸歌词等待时间" icon="history" detail={`${immersiveDelay} 秒 · 应用内外屏保和播放页自动进入共用`} onPress={() => { setSheet('immersiveDelay') }} />
          </Group>}
          {page === 'storage' && <Group title="本地存储与同步">
            <OptionRow label="下载设置" icon="download" detail="音质、目录、歌词与封面写入" onPress={() => { advanced('download') }} />
            <OptionRow label="最大音频缓存" icon="folder" detail={`${Number(cacheLimit) ? `${Number(cacheLimit)} MB` : '不限制'} · 当前缓存 ${cache}`} onPress={() => { setSheet('cache') }} />
            <OptionRow icon="delete-outline" label={cleaning ? '正在清理…' : '清理缓存'} onPress={() => { void clean() }} />
            <OptionRow label="备份与恢复" icon="cloud-upload" detail="导出或恢复歌单、设置和音源" onPress={() => { advanced('backup') }} />
            <OptionRow label="云端同步" icon="sync" detail="WebDAV 与 LX 数据同步" onPress={() => { advanced('sync') }} />
          </Group>}
          {page === 'app' && <Group title="应用管理">
            <OptionRow label="语言、字体与分享" icon="translate" onPress={() => { advanced('basic') }} />
            <OptionRow label="网络与诊断" icon="public" detail="平台连通性、响应时间和运行日志" onPress={() => { setDiagnostics(true) }} />
            <OptionRow label="权限与高级工具" icon="tune" onPress={() => { advanced('other') }} />
            <OptionRow label="在线升级" icon="refresh" detail="打开 GitHub Releases" onPress={() => { void openReleasePage() }} />
            <OptionRow label="关于应用" icon="info-outline" onPress={() => { advanced('about') }} />
          </Group>}
        </NativeSettingsList>
      )}
    </SettingsNavigation>
    <Sheet visible={sheet != null} title={sheet === 'offsets' && gainSource ? loudnessSources[gainSource] : sheet ? sheetTitles[sheet] : ''} onClose={() => { setSheet(null) }}>
      {sheet === 'displayScale' && <DisplayScaleControl />}
      {sheet === 'playbackAppearance' && <AppearanceControls />}
      {sheet === 'immersiveDelay' && <ImmersiveDelayControl />}
      {sheet === 'blur' && <Adjustment label="模糊度" value={radius} min={8} max={36} step={1} format={value => `${value} dp`}
        onChange={value => { updateSetting({ 'ui.glassBlurRadius': value }) }} />}
      {sheet === 'boost' && <Adjustment label="最大提升" value={boost} min={0} max={9} step={1} format={value => value === 0 ? '仅压低' : gainLabel(value)}
        onChange={value => { updateSetting({ 'player.loudnessMaxBoost': value }); applyLoudness() }} />}
      {sheet === 'offsets' && (gainSource ? <>
        <Adjustment key={gainSource} label="来源偏移" value={offsets[gainSource] ?? 0} min={-12} max={12} step={0.5} format={gainLabel}
          onChange={value => { updateSetting({ 'player.loudnessSourceOffsets': JSON.stringify({ ...offsets, [gainSource]: value }) }); applyLoudness() }} />
        <Choice label="返回播放来源" onPress={() => { setGainSource(null) }} />
      </> : (Object.keys(loudnessSources) as LoudnessSource[]).map(source =>
        <Choice key={source} label={loudnessSources[source]} detail={gainLabel(offsets[source] ?? 0)} onPress={() => { setGainSource(source) }} />))}
      {sheet === 'balance' && <Adjustment label="声道平衡" value={balance} min={-1} max={1} step={0.05} format={balanceLabel}
        onChange={value => { updateSetting({ 'player.eqBalance': value }); void applySavedEqualizer() }} />}
      {sheet === 'margin' && [0, 8, 16, 24, 32].map(value => <Choice key={value} label={value ? `${value} dp` : '无额外边距'} selected={fullscreenMargin === value} onPress={() => { updateSetting({ 'ui.fullscreenMargin': value }); setSheet(null) }} />)}
      {sheet === 'quality' && qualities.map(([id, label]) => <Choice key={id} label={label} selected={quality === id} onPress={() => { updateSetting({ 'player.playQuality': id }); setSheet(null) }} />)}
      {sheet === 'appearance' && ['深色', '亮色', '跟随系统'].map((label, index) => <Choice key={label} label={label} selected={automatic ? index === 2 : index === (theme.isDark ? 0 : 1)} onPress={() => {
        applyCollection(c.collection ?? THEME_COLLECTIONS[0], index === 2 ? 'system' : index === 0 ? 'dark' : 'light')
        setSheet(null)
      }} />)}
      {sheet === 'cache' && [256, 512, 1024, 2048, 4096].map(size => <Choice key={size} label={`${size >= 1024 ? `${size / 1024} GB` : `${size} MB`}`} selected={Number(cacheLimit) === size} onPress={() => { updateSetting({ 'player.cacheSize': String(size) }); setSheet(null) }} />)}
      {sheet === 'source' && <>
        <Choice label="导入音源" detail="手机扫码、链接或本地音源文件" onPress={() => { setSheet(null); setSourceImport(true) }} />
        <Source />
      </>}
    </Sheet>
    <SourceImport visible={sourceImport} onClose={() => { setSourceImport(false) }} />
    <Diagnostics visible={diagnostics} onClose={() => { setDiagnostics(false) }} />
    {equalizerOpen && <EqualizerSheet onClose={() => { setEqualizerOpen(false) }} />}
    <PluginCenter visible={pluginsOpen} onClose={() => { setPluginsOpen(false) }} />
    <LyricStylePicker visible={lyricStyles} onClose={() => { setLyricStyles(false) }} />
  </>
}

export const advancedSettingsTitles: Record<SettingScreenIds, string> = {
  basic: '语言、字体与分享',
  player: '播放、解码与歌词',
  lyric_desktop: '桌面歌词',
  list: '歌单与列表',
  download: '下载设置',
  sync: '云端同步',
  backup: '备份与恢复',
  other: '权限与高级工具',
  version: '版本更新',
  about: '关于应用',
}

const s = StyleSheet.create({
  group: { marginTop: 20 },
  detail: { fontSize: 14, marginTop: 4, lineHeight: 20 },
  adjustment: { paddingHorizontal: 18, paddingVertical: 8 },
  adjustmentButtons: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
})
