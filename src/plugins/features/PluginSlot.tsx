import type { ReactNode } from 'react'
import { Pressable, Text, View } from 'react-native'
import { useAuralis } from '@/theme/auralis'
import { toast } from '@/utils/tools'
import { ensurePlugin, pluginReady, pluginSize, usePlugins } from './index'

export function usePluginChoice() {
  usePlugins()
  return (id: string | undefined, onReady: () => void) => {
    if (!id || pluginReady(id)) { onReady(); return }
    void ensurePlugin(id).then(onReady).catch(error => { toast(error instanceof Error ? error.message : '插件下载失败，请重试', 'long') })
  }
}
export default function PluginSlot({ id, title, detail, children }: { id: string, title: string, detail?: string, children?: ReactNode }) {
  const c = useAuralis(), state = usePlugins(), choose = usePluginChoice()
  if (pluginReady(id)) return <>{children}</>
  const item = state.catalog.find(item => item.id === id), active = state.pending.includes(id), progress = state.progressById[id]
  const phase = progress?.phase === 'queued' ? '排队等待' : progress?.phase === 'verify' ? '正在验证并安装' : '正在下载'
  return <View style={{ paddingVertical: 18, gap: 10 }}>
    <Text accessibilityRole="header" style={{ color: c.text, fontSize: 20, fontWeight: '700' }}>{title}</Text>
    <Text style={{ color: c.muted, fontSize: 15, lineHeight: 23 }}>{detail ?? '下载后即可使用，安装完成后支持离线使用。'}</Text>
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: active, busy: active }} disabled={active}
      onPress={() => { choose(id, () => {}) }} style={({ pressed }) => ({ minHeight: 52, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 18,
        borderRadius: Math.min(16, c.radius), backgroundColor: c.gold, opacity: pressed || active ? .6 : 1 })}>
      <Text style={{ color: c.onGold, fontSize: 16, fontWeight: '700' }}>{active ? `${phase} ${Math.round((progress?.fraction ?? 0) * 100)}%` : `下载${title}${item ? ` · ${pluginSize(item.bytes)}` : ''}`}</Text>
    </Pressable>
    {!!state.error && <Text accessibilityRole="alert" style={{ color: c.text, fontSize: 14, lineHeight: 22 }}>{state.error}</Text>}
  </View>
}
