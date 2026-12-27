import { useState } from 'react'
import { Linking, Platform, Pressable, Text, TextInput, View } from 'react-native'
import { useAuralis } from '@/theme/auralis'
import { selectFile, temporaryDirectoryPath, unlink } from '@/utils/fs'
import { confirmDialog, toast } from '@/utils/tools'
import { PLUGIN_REPOSITORY_PAGE_URL } from '@/config/publicServices'
import { usePlugins, pluginReady, installPlugin, refreshPlugins, importPlugin, removePlugin, rollbackPlugin, pluginSize, type PluginKind } from '@/plugins/features'
import { Choice, Sheet } from './Primitives'
import { musicType } from '@/theme/musicTypography'
import ExtensionCenter from './ExtensionCenter'

const kinds: Array<[PluginKind, string]> = [['lyrics', '歌词'], ['visual', '视效'], ['font', '艺术字体'], ['equalizer', 'EQ 音效'], ['theme', '主题']]
function PortablePluginCenter({ visible, onClose }: { visible: boolean, onClose: () => void }) {
  const c = useAuralis(), state = usePlugins(), [kind, setKind] = useState<PluginKind>('lyrics')
  const [keyword, setKeyword] = useState('')
  const run = (task: () => Promise<void | false>, success: string) => { void task().then(result => { if (result !== false) toast(success) }).catch(error => { toast(error instanceof Error ? error.message : '插件操作失败，请重试', 'long') }) }
  const local = async () => {
    const file = await selectFile({ extTypes: ['lxpack'], toPath: temporaryDirectoryPath + '/lx-plugin-selected.lxpack' })
    if (!file) return false as const
    try { await importPlugin(file.data.startsWith('/') ? 'file://' + file.data : file.data) } finally { await unlink(file.data).catch(() => {}) }
  }
  const entries = [...state.catalog]
  for (const plugin of state.installed) if (!entries.some(item => item.id === plugin.id)) entries.push({ id: plugin.id, kind: plugin.kind, name: plugin.descriptor.name ?? plugin.id, version: plugin.version, sdk: 1, minHost: 72062, bytes: 0 })
  const filtered = entries.filter(item => item.kind === kind && (!keyword.trim() || item.name.toLocaleLowerCase().includes(keyword.trim().toLocaleLowerCase())))
  return <Sheet visible={visible} title="功能插件" onClose={onClose}>
    <Text style={{ color: c.muted, fontSize: 15, lineHeight: 23, marginBottom: 18 }}>EQ 与歌词随播放器提供，离线直接使用。视效、艺术字体和主题可独立下载与移除。</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }} accessibilityRole="tablist">
      {kinds.map(([id, title]) => <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: kind === id }} onPress={() => { setKind(id); setKeyword('') }}
        style={({ pressed }) => ({ minHeight: 48, justifyContent: 'center', paddingHorizontal: 14, borderRadius: Math.min(c.radius, 14), backgroundColor: kind === id ? c.gold : c.raised, opacity: pressed ? .7 : 1 })}>
        <Text style={{ color: kind === id ? c.onGold : c.text, fontSize: 15, fontWeight: kind === id ? '700' : '400' }}>{title}</Text>
      </Pressable>)}
    </View>
    <TextInput accessibilityLabel="查找此分类的功能" placeholder="查找此分类的功能" placeholderTextColor={c.muted} value={keyword} onChangeText={setKeyword}
      style={{ minHeight: 48, marginBottom: 12, paddingHorizontal: 14, color: c.text, backgroundColor: c.raised, borderRadius: Math.min(c.radius, 14), fontSize: 16 }} />
    {filtered.map(item => {
      const installed = state.installed.find(plugin => plugin.id === item.id), update = installed && !pluginReady(item.id), active = state.pending.includes(item.id), progress = state.progressById[item.id]
      const detail = active ? `${progress?.phase === 'queued' ? '排队等待' : progress?.phase === 'verify' ? '正在验证并安装' : '正在下载'} ${Math.round((progress?.fraction ?? 0) * 100)}%`
        : installed ? `${installed.bundled ? '已内置' : '已安装'} · v${installed.version}${update ? ' · 需要更新后使用' : ' · 离线可用'}` : `未下载 · ${pluginSize(item.bytes)}`
      return <View key={item.id} style={{ borderBottomWidth: .5, borderColor: c.border, paddingBottom: 8 }}>
        {installed && !update || active ? <View accessible accessibilityLabel={`${item.name}，${detail}`} style={{ minHeight: 72, paddingHorizontal: 4, paddingVertical: 16 }}>
          <Text style={[musicType.title, { color: c.text }]}>{item.name}</Text><Text style={[musicType.detail, { color: c.muted, marginTop: 4 }]}>{detail}</Text>
        </View> : <Choice label={item.name} detail={detail} disabled={active} onPress={() => { if (!active) run(() => installPlugin(item.id), update ? '插件已更新' : '插件已安装') }} />}
        {installed && <View style={{ flexDirection: 'row', gap: 12 }}>
          {installed.rollback && <Pressable accessibilityRole="button" disabled={active} onPress={() => { run(() => rollbackPlugin(item.id), '已恢复上一版插件') }} style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 12 }}><Text style={{ color: c.gold, fontSize: 14 }}>回退上一版</Text></Pressable>}
          {!installed.bundled && <Pressable accessibilityRole="button" disabled={active} onPress={() => { void confirmDialog({ message: `移除${item.name}？已保存的偏好会保留，需要时可重新下载。` }).then(yes => { if (yes) run(() => removePlugin(item.id), '插件已移除') }) }} style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 12 }}><Text style={{ color: c.muted, fontSize: 14 }}>移除插件</Text></Pressable>}
        </View>}
      </View>
    })}
    {!filtered.length && <Text style={{ color: c.muted, fontSize: 16, lineHeight: 24, paddingVertical: 24 }}>{keyword.trim() ? '没有找到匹配的功能，请修改关键词。' : '此分类暂无插件，请刷新目录或导入本地 .lxpack 文件。'}</Text>}
    {!!state.error && <Text accessibilityRole="alert" style={{ color: c.text, fontSize: 15, lineHeight: 23, paddingVertical: 16 }}>{state.error}</Text>}
    {state.catalogConfigured !== false && <Choice label={state.pending.includes('catalog') ? '正在刷新目录…' : '刷新插件目录'} detail="获取配置中的签名插件目录" onPress={() => { if (!state.pending.includes('catalog')) run(refreshPlugins, '插件目录已更新') }} />}
    <Choice label="导入本地插件" detail="选择已下载的 .lxpack 加密文件" onPress={() => { if (!state.pending.includes('import')) run(local, '插件已导入') }} />
    <Choice label="插件仓库与开源许可" detail="查看版本、来源与第三方许可" onPress={() => { void Linking.openURL(PLUGIN_REPOSITORY_PAGE_URL).catch(() => { toast('暂时无法打开浏览器') }) }} />
  </Sheet>
}

export default function PluginCenter(props: { visible: boolean, onClose: () => void }) {
  return Platform.OS === 'android' ? <ExtensionCenter {...props} /> : <PortablePluginCenter {...props} />
}
