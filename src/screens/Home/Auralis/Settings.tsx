import { useEffect, useState, type ReactNode } from 'react'
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native'
import { useSettingValue } from '@/store/setting/hook'
import { setNavActiveId, updateSetting } from '@/core/common'
import { applyCollection } from '@/theme/appearance'
import { useTheme } from '@/store/theme/hook'
import { AURALIS, THEME_COLLECTIONS, useAuralis } from '@/theme/auralis'
import ThemeCenter from './ThemeCenter'
import LyricStylePicker from '../../PlayDetail/LyricStylePicker'
import { immersiveDelaySeconds } from '../../PlayDetail/lyricStyles'
import ImmersiveDelayControl from '../../PlayDetail/ImmersiveDelayControl'
import { Choice, Section, Sheet } from './Primitives'
import SourceImport from './SourceImport'
import Diagnostics from './Diagnostics'
import Source from '../Views/Setting/settings/Basic/Source'
import { getCacheSize, clearCache } from '@/plugins/player/utils'
import { getAppCacheSize, clearAppCache } from '@/utils/nativeModules/cache'
import { clearMusicUrl } from '@/utils/data'
import { confirmDialog, toast } from '@/utils/tools'
import { sizeFormate } from '@/utils'
import { type SettingScreenIds } from '../Views/Setting/Main'
import { version } from '../../../../package.json'
import { activationEnabled } from '@/activation/client'
import { ActivationContent } from '@/activation/ActivationScreen'

type BooleanKey = { [K in keyof LX.AppSetting]: LX.AppSetting[K] extends boolean ? K : never }[keyof LX.AppSetting]
function Group({ title, detail, children }: { title: string, detail: string, children: ReactNode }) {
  const c = useAuralis()
  return <View style={[s.group, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius }]}>
    <Text accessibilityRole="header" style={{ color: c.text, fontSize: 24, fontWeight: '700' }}>{title}</Text>
    <Text style={[s.detail, { color: c.muted, marginBottom: 18 }]}>{detail}</Text>{children}
  </View>
}
function Toggle({ setting, title, detail, onChange }: { setting: BooleanKey, title: string, detail?: string, onChange?: (value: boolean) => void }) {
  const c = useAuralis()
  const enabled = useSettingValue(setting)
  const change = (value: boolean) => { if (onChange) onChange(value); else updateSetting({ [setting]: value }) }
  return <Pressable accessibilityRole="switch" accessibilityState={{ checked: enabled }} accessibilityLabel={title} onPress={() => { change(!enabled) }} style={[s.row, { borderBottomColor: c.border }]}>
    <View style={{ flex: 1 }}><Text style={[s.title, { color: c.text }]}>{title}</Text>{detail && <Text style={[s.detail, { color: c.muted }]}>{detail}</Text>}</View>
    <Switch accessible={false} value={enabled} onValueChange={change} thumbColor={enabled ? c.gold : c.muted} trackColor={{ false: c.border, true: c.raised }} />
  </Pressable>
}

export default function Settings() {
  const c = useAuralis()
  const theme = useTheme()
  const quality = useSettingValue('player.playQuality')
  const automatic = useSettingValue('common.isAutoTheme')
  const cacheLimit = useSettingValue('player.cacheSize')
  const fullscreenMargin = useSettingValue('ui.fullscreenMargin')
  const immersiveDelay = immersiveDelaySeconds(useSettingValue('ui.immersiveEnterDelay'))
  const [sheet, setSheet] = useState<'quality' | 'appearance' | 'cache' | 'source' | 'margin' | 'immersiveDelay' | null>(null)
  const [cache, setCache] = useState('正在计算…')
  const [cleaning, setCleaning] = useState(false)
  const [sourceImport, setSourceImport] = useState(false)
  const [diagnostics, setDiagnostics] = useState(false)
  const [themesOpen, setThemesOpen] = useState(false)
  const [activationOpen, setActivationOpen] = useState(false)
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
    <ScrollView contentContainerStyle={{ paddingHorizontal: AURALIS.gutter, paddingBottom: c.miniClearance }}>
      <View style={[s.identity, { borderColor: c.border, backgroundColor: c.surface }]}><Text style={{ color: c.gold, fontSize: 28, fontWeight: '700' }}>LX-N Music</Text><Text style={{ color: c.gold, fontSize: 18, fontWeight: '600', marginTop: 8 }}>carlito</Text><Text style={[s.detail, { color: c.muted }]}>网易版 · {version}</Text></View>
      {activationEnabled && <Choice label="车机授权" detail="查看体验期限与永久解锁" onPress={() => { setActivationOpen(true) }} />}
      <Group title="播放与音质" detail="续播、默认音质与音频处理">
      <Toggle setting="common.startOnBoot" title="开机自动启动" detail="默认关闭；开启后系统启动时打开应用" />
      <Toggle setting="player.startupAutoPlay" title="启动后自动续播" detail="从上次停下的歌曲继续播放" />
      <Choice label="账号登录" detail="网易云音乐、汽水音乐扫码登录" onPress={() => { global.app_event.showAccountLogin() }} />
      <Choice label="默认播放音质" detail={qualities.find(([id]) => id === quality)?.[1] ?? quality} onPress={() => { setSheet('quality') }} />
      <Toggle setting="player.preloadNext" title="预加载下一首" detail="提前解析并检查下一首的播放地址，会使用网络流量" />
      <Toggle setting="player.normalizeLoudness" title="响度均衡" detail="实时估算并平滑调整歌曲音量；使用软件处理，下次启动生效" />
      </Group>
      <Group title="界面与显示" detail="外观、歌词、全屏与内容边距">
      <Choice label="装扮中心 · 全局主题" detail={`${c.collection?.name ?? theme.name} · 首页、歌单、设置与播放器统一换肤`} onPress={() => { setThemesOpen(true) }} />
      <Choice label="外观模式" detail={automatic ? '跟随系统' : theme.isDark ? '深色' : '亮色'} onPress={() => { setSheet('appearance') }} />
      <Toggle setting="ui.keepAwake" title="保持屏幕常亮" />
      <Choice label="桌面歌词" detail="悬浮歌词、字号、颜色和位置" onPress={() => { advanced('lyric_desktop') }} />
      <Toggle setting="ui.immersive" title="沉浸式全屏" detail="隐藏状态栏和系统导航栏" />
      <Toggle setting="ui.playerFullscreen" title="播放页自动全屏" detail="只在打开播放器时隐藏系统栏" />
      <Choice label="沉浸歌词样式" detail="流光、写真、律动、星空、景深双语、萌宠陪伴、涟漪" onPress={() => { setLyricStyles(true) }} />
      <Toggle setting="ui.immersiveAutoEnter" title="自动进入沉浸歌词" detail={`播放中无操作 ${immersiveDelay} 秒后进入；适用于全部主题`} />
      <Choice label="沉浸等待时间" detail={`${immersiveDelay} 秒 · 可选 1–30 秒`} onPress={() => { setSheet('immersiveDelay') }} />
      <Choice label="全屏边距" detail={fullscreenMargin ? `${fullscreenMargin} dp` : '无额外边距'} onPress={() => { setSheet('margin') }} />
      <Toggle setting="theme.dynamicBg" title="透明播放背景" detail="以当前歌曲封面渲染背景" />
      <Text style={{ color: c.muted, fontSize: 14, lineHeight: 22, paddingVertical: 16 }}>新版播放器统一支持波形、频谱和点阵；在播放页打开「视效控制台」调整。</Text>
      </Group>
      <Group title="音乐来源" detail="管理在线音源与个人音乐服务器">
      <Toggle setting="player.autoSource" title="自动选源" detail="当前平台无法播放时，搜索其他平台的匹配歌曲" />
      <Choice label="选择音源" detail="选择已导入的播放音源" onPress={() => { setSheet('source') }} />
      <Choice label="添加音源" detail="手机扫码传送、链接或本地文件" onPress={() => { setSourceImport(true) }} />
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
      <Choice label="网络与诊断" detail="平台连通性、响应时间和运行日志" onPress={() => { setDiagnostics(true) }} />
      <Choice label="权限与高级工具" onPress={() => { advanced('other') }} />
      <Choice label="关于 LX-N Music" onPress={() => { advanced('about') }} />
      </Group>
    </ScrollView>
    <Sheet visible={sheet != null} title={sheet === 'quality' ? '默认播放音质' : sheet === 'appearance' ? '外观模式' : sheet === 'cache' ? '最大音频缓存' : sheet === 'margin' ? '全屏边距' : sheet === 'immersiveDelay' ? '沉浸等待时间 · 1–30 秒' : '选择音源'} onClose={() => { setSheet(null) }}>
      {sheet === 'immersiveDelay' && <ImmersiveDelayControl />}
      {sheet === 'margin' && [0, 8, 16, 24, 32].map(value => <Choice key={value} label={value ? `${value} dp` : '无额外边距'} selected={fullscreenMargin === value} onPress={() => { updateSetting({ 'ui.fullscreenMargin': value }); setSheet(null) }} />)}
      {sheet === 'quality' && qualities.map(([id, label]) => <Choice key={id} label={label} selected={quality === id} onPress={() => { updateSetting({ 'player.playQuality': id }); setSheet(null) }} />)}
      {sheet === 'appearance' && ['深色', '亮色', '跟随系统'].map((label, index) => <Choice key={label} label={label} selected={automatic ? index === 2 : index === (theme.isDark ? 0 : 1)} onPress={() => {
        applyCollection(c.collection ?? THEME_COLLECTIONS[0], index === 2 ? 'system' : index === 0 ? 'dark' : 'light')
        setSheet(null)
      }} />)}
      {sheet === 'cache' && [256, 512, 1024, 2048, 4096].map(size => <Choice key={size} label={`${size >= 1024 ? `${size / 1024} GB` : `${size} MB`}`} selected={Number(cacheLimit) === size} onPress={() => { updateSetting({ 'player.cacheSize': String(size) }); setSheet(null) }} />)}
      {sheet === 'source' && <Source />}
    </Sheet>
    <SourceImport visible={sourceImport} onClose={() => { setSourceImport(false) }} />
    <Diagnostics visible={diagnostics} onClose={() => { setDiagnostics(false) }} />
    <ThemeCenter visible={themesOpen} onClose={() => { setThemesOpen(false) }} />
    {activationOpen && <Sheet visible title="车机授权" onClose={() => { setActivationOpen(false) }}><ActivationContent /></Sheet>}
    <LyricStylePicker visible={lyricStyles} onClose={() => { setLyricStyles(false) }} />
  </>
}
const s = StyleSheet.create({
  identity: { marginTop: 12, padding: 20, borderRadius: 24, borderWidth: 1 },
  group: { marginTop: 22, padding: 20, borderRadius: 24, borderWidth: 1 },
  row: { minHeight: 86, flexDirection: 'row', alignItems: 'center', gap: 20, paddingVertical: 18 },
  title: { fontSize: 18 }, detail: { fontSize: 14, marginTop: 7, lineHeight: 21 },
})
