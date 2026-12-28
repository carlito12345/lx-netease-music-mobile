import { useEffect, useState, type ReactNode } from 'react'
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native'
import { useSettingValue } from '@/store/setting/hook'
import { setNavActiveId, updateSetting } from '@/core/common'
import { applyCollection } from '@/theme/appearance'
import { useTheme } from '@/store/theme/hook'
import { THEME_COLLECTIONS, useAuralis } from '@/theme/auralis'
import PluginCenter from './PluginCenter'
import LyricStylePicker from '../../PlayDetail/LyricStylePicker'
import { immersiveDelaySeconds } from '../../PlayDetail/lyricStyles'
import ImmersiveDelayControl from '../../PlayDetail/ImmersiveDelayControl'
import { Choice, Sheet } from './Primitives'
import SourceImport from './SourceImport'
import Diagnostics from './Diagnostics'
import DisplayScaleControl from './DisplayScaleControl'
import InterfaceFontControl from '@/components/common/InterfaceFontControl'
import AppearanceControls from '../../PlayDetail/AppearanceControls'
import { EqualizerSheet } from '@/plugins/features/views'
import Source from '../Views/Setting/settings/Basic/Source'
import { getCacheSize, clearCache } from '@/plugins/player/utils'
import { hasOverlayPermission, openOverlaySettings } from '@/plugins/miniplayer'
import { getAppCacheSize, clearAppCache } from '@/utils/nativeModules/cache'
import { clearMusicUrl } from '@/utils/data'
import { confirmDialog, toast } from '@/utils/tools'
import { sizeFormate } from '@/utils'
import { type SettingScreenIds } from '../Views/Setting/Main'
import { version } from '../../../../package.json'
import NativeSettingsList from './NativeSettingsList'
import { openReleasePage } from '@/core/version'

type BooleanKey = { [K in keyof LX.AppSetting]: LX.AppSetting[K] extends boolean ? K : never }[keyof LX.AppSetting]
function Group({ title, detail, children }: { title: string, detail: string, children: ReactNode }) {
  const c = useAuralis()
  return <View style={s.group}>
    <Text accessibilityRole="header" style={{ color: c.muted, fontSize: 14, lineHeight: 20, fontWeight: '600', paddingHorizontal: 16, marginBottom: 8 }}>{title}</Text>
    <View style={{ backgroundColor: c.surface, borderRadius: 16, paddingHorizontal: 16, overflow: 'hidden' }}>{children}</View>
    <Text style={[s.detail, { color: c.muted, marginTop: 8, paddingHorizontal: 16 }]}>{detail}</Text>
  </View>
}
function Toggle({ setting, title, detail, onChange }: { setting: BooleanKey, title: string, detail?: string, onChange?: (value: boolean) => void }) {
  const c = useAuralis()
  const enabled = useSettingValue(setting)
  const change = (value: boolean) => { if (onChange) onChange(value); else updateSetting({ [setting]: value }) }
  return <Pressable accessibilityRole="switch" accessibilityState={{ checked: enabled }} accessibilityLabel={title} onPress={() => { change(!enabled) }} style={[s.row, { borderBottomColor: c.border }]}>
    <View style={{ flex: 1 }}><Text style={[s.title, { color: c.text }]}>{title}</Text>{detail && <Text style={[s.detail, { color: c.muted }]}>{detail}</Text>}</View>
    <Switch accessible={false} value={enabled} onValueChange={change} thumbColor={enabled ? c.onGold : c.surface} trackColor={{ false: c.border, true: c.gold }} />
  </Pressable>
}

export default function Settings() {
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
  const [equalizerOpen, setEqualizerOpen] = useState(false)
  const [sheet, setSheet] = useState<'quality' | 'appearance' | 'cache' | 'source' | 'margin' | 'immersiveDelay' | 'playbackAppearance' | 'displayScale' | null>(null)
  const [cache, setCache] = useState('正在计算…')
  const [cleaning, setCleaning] = useState(false)
  const [sourceImport, setSourceImport] = useState(false)
  const [diagnostics, setDiagnostics] = useState(false)
  const [lyricStyles, setLyricStyles] = useState(false)
  const advanced = (id: SettingScreenIds) => { global.lx.settingActiveId = id; setNavActiveId('nav_setting') }
  const refreshCache = () => { void Promise.all([getCacheSize(), getAppCacheSize()]).then(([a, b]) => { setCache(sizeFormate(a + b)) }).catch(() => { setCache('暂时无法读取') }) }
  useEffect(refreshCache, [])
  const clean = async () => {
    if (cleaning || !await confirmDialog({ message: '清理播放和图片缓存？已下载的音乐不会删除。' })) return
    setCleaning(true)
    try { await Promise.all([clearCache(), clearAppCache(), clearMusicUrl()]); refreshCache(); toast('缓存已清理') }
    catch { toast('缓存清理失败，请稍后重试') }
    finally { setCleaning(false) }
  }
  const qualities: Array<[LX.Quality, string]> = [['128k', '标准 · 128 kbps'], ['320k', '高品质 · 320 kbps'], ['flac', '无损 · FLAC'], ['hires', '高解析 · 24 bit']]
  return <>
    <NativeSettingsList types={{ group: Group, toggle: Toggle, choice: Choice, font: InterfaceFontControl }}>
      <View style={[s.identity, { borderColor: c.border, backgroundColor: c.surface }]}><Text style={{ color: c.gold, fontSize: 28, fontWeight: '700' }}>LX-N Music</Text><Text style={{ color: c.gold, fontSize: 18, fontWeight: '600', marginTop: 8 }}>carlito</Text><Text style={[s.detail, { color: c.muted }]}>网易版 · {version}</Text></View>
      <Group title="音乐来源" detail="管理在线音源与个人音乐服务器">
      <Choice label="导入音源" detail="手机扫码、链接或本地音源文件" onPress={() => { setSourceImport(true) }} />
      <Choice label="选择音源" detail="切换内置或已导入的音源" onPress={() => { setSheet('source') }} />
      <Toggle setting="player.autoSource" title="自动选源" detail="当前平台无法播放时，搜索其他平台的匹配歌曲" />
      </Group>
      <Group title="播放与音质" detail="续播、默认音质与音频处理">
      <Toggle setting="common.startOnBoot" title="开机自动启动" detail="默认关闭；开启后系统启动时打开应用" />
      <Toggle setting="player.startupAutoPlay" title="启动后自动续播" detail="从上次停下的歌曲继续播放" />
      <Choice label="账号中心" detail="连接音乐平台和浏览账号歌单" onPress={() => { global.app_event.showAccountLogin() }} />
      <Choice label="默认播放音质" detail={qualities.find(([id]) => id === quality)?.[1] ?? quality} onPress={() => { setSheet('quality') }} />
      <Toggle setting="player.preloadNext" title="预加载下一首" detail="提前解析并检查下一首的播放地址，会使用网络流量" />
      <Toggle setting="player.normalizeLoudness" title="响度均衡" detail="实时估算并平滑调整歌曲音量；使用软件处理，下次启动生效" />
      <Choice label="音效均衡器" detail={oemEqualizer ? '正在使用原车 EQ' : `${equalizerEnabled ? '已开启' : '已关闭'} · ${equalizerMode}`} onPress={() => { setEqualizerOpen(true) }} />
      </Group>
      <Group title="界面与显示" detail="外观、歌词、全屏与内容边距">
      <Toggle setting="ui.simpleMode" title="精简模式" detail="简洁推荐、曲库与大封面播放器，随时切回" />
        <InterfaceFontControl />
      <Choice label="扩展中心" detail="主题、歌词、字体与音效，选择后直接预览和应用" onPress={() => { setPluginsOpen(true) }} />
      <Choice label="显示大小 / DPI" detail="应用内缩放，退出并重新启动后生效" onPress={() => { setSheet('displayScale') }} />
      <Choice label="播放背景与性能" detail="封面氛围、四季流彩、液态金属与歌词排版" onPress={() => { setSheet('playbackAppearance') }} />
      <Choice label="外观模式" detail={automatic ? '跟随系统' : theme.isDark ? '深色' : '亮色'} onPress={() => { setSheet('appearance') }} />
      <Toggle setting="ui.keepAwake" title="保持屏幕常亮" />
      <Choice label="桌面歌词" detail="悬浮歌词、字号、颜色和位置" onPress={() => { advanced('lyric_desktop') }} />
      <Toggle setting="ui.immersive" title="沉浸式全屏" detail="隐藏状态栏和系统导航栏" />
      <Toggle setting="ui.playbackIsland" title="应用外灵动岛" detail="拖动曲目信息可移动，轻点展开控制，点右侧箭头返回播放器" onChange={value => {
        updateSetting({ 'ui.playbackIsland': value })
        if (value) void hasOverlayPermission().then(granted => { if (!granted) void openOverlaySettings() })
      }} />
      <Toggle setting="ui.playerFullscreen" title="播放页自动全屏" detail="只在打开播放器时隐藏系统栏" />
      <Choice label="沉浸效果" detail="歌词样式与 Mineradio 特效，一处选择" onPress={() => { setLyricStyles(true) }} />
      <Toggle setting="player.lyrics.multiPlatform" title="多平台歌词" detail="自动优选逐字歌词、翻译和罗马音，保留本地歌词优先" />
      <Toggle setting="ui.immersiveAutoEnter" title="播放页自动进入沉浸歌词" detail={`播放页无操作 ${immersiveDelay} 秒后进入`} />
      <Toggle setting="ui.immersiveScreensaver" title="沉浸歌词屏保" detail={`播放中闲置 ${immersiveDelay} 秒显示，轻触收起`} />
      {screensaver && <Choice label="授权应用外显示" detail="允许悬浮显示后，屏保可自动覆盖在当前应用上方" onPress={() => { void openOverlaySettings() }} />}
      <Choice label="沉浸歌词等待时间" detail={`${immersiveDelay} 秒 · 应用内外屏保和播放页自动进入共用`} onPress={() => { setSheet('immersiveDelay') }} />
      <Choice label="全屏边距" detail={fullscreenMargin ? `${fullscreenMargin} dp` : '无额外边距'} onPress={() => { setSheet('margin') }} />
      <Toggle setting="theme.dynamicBg" title="透明播放背景" detail="以当前歌曲封面渲染背景" />
      <Text style={{ color: c.muted, fontSize: 14, lineHeight: 22, paddingVertical: 16 }}>新版播放器统一支持波形、频谱和点阵；在播放页打开「视效控制台」调整。</Text>
      </Group>
      <Group title="存储与备份" detail="管理缓存、云端同步与本地数据">
      <Choice label="最大音频缓存" detail={`${Number(cacheLimit) ? `${Number(cacheLimit)} MB` : '不限制'} · 当前缓存 ${cache}`} onPress={() => { setSheet('cache') }} />
      <Choice label={cleaning ? '正在清理…' : '清理缓存'} onPress={() => { void clean() }} />
      <Choice label="备份与恢复" detail="导出或恢复歌单、设置和音源" onPress={() => { advanced('backup') }} />
      <Choice label="云端同步" detail="WebDAV 与 LX 数据同步" onPress={() => { advanced('sync') }} />
      </Group>
      <Group title="更多设置" detail="下载、网络诊断与高级播放设置">
      <Toggle setting="player.isHandleAudioFocus" title="音频焦点" detail="来电或其他应用播放时暂停音乐" />
      <Choice label="播放、解码与歌词" detail="音频卸载、通知、蓝牙歌词和繁简转换" onPress={() => { advanced('player') }} />
      <Choice label="下载设置" detail="音质、目录、歌词与封面写入" onPress={() => { advanced('download') }} />
      <Choice label="歌单与列表" detail="列表显示、收藏位置与菜单操作" onPress={() => { advanced('list') }} />
      <Choice label="语言、字体与分享" onPress={() => { advanced('basic') }} />
      <Choice label="网络与诊断" detail="平台连通性、响应时间和运行日志" onPress={() => { setDiagnostics(true) }} />
      <Choice label="权限与高级工具" onPress={() => { advanced('other') }} />
      <Choice label="在线升级" detail="打开 GitHub Releases" onPress={() => { void openReleasePage() }} />
      <Choice label="关于应用" onPress={() => { advanced('about') }} />
      </Group>
    </NativeSettingsList>
    <Sheet visible={sheet != null} title={sheet === 'displayScale' ? '显示大小 / DPI' : sheet === 'playbackAppearance' ? '播放背景与性能' : sheet === 'quality' ? '默认播放音质' : sheet === 'appearance' ? '外观模式' : sheet === 'cache' ? '最大音频缓存' : sheet === 'margin' ? '全屏边距' : sheet === 'immersiveDelay' ? '沉浸等待时间 · 1–30 秒' : '选择音源'} onClose={() => { setSheet(null) }}>
      {sheet === 'displayScale' && <DisplayScaleControl />}
      {sheet === 'playbackAppearance' && <AppearanceControls />}
      {sheet === 'immersiveDelay' && <ImmersiveDelayControl />}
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
  identity: { marginTop: 12, padding: 20, borderRadius: 24, borderWidth: 1 },
  group: { marginTop: 28 },
  row: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 14 },
  title: { fontSize: 17, lineHeight: 24 }, detail: { fontSize: 14, marginTop: 4, lineHeight: 20 },
})
