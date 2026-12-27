import { useSyncExternalStore } from 'react'
import { AppState, Text, TextInput } from 'react-native'
import settingState from '@/store/setting/state'
import { installedPlugin, installPlugin, loadPluginFont, pluginSnapshot, subscribePlugins } from '@/plugins/features'

export const INTERFACE_FONT = 'font.source-han-sans'
let family: string | undefined, loading: string | undefined, loaded: string | undefined, started = false, attempted = false
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
const snapshot = () => family
export const useInterfaceFontFamily = () => useSyncExternalStore(subscribe, snapshot, snapshot)
const publish = (next: string | undefined) => { if (next === family) return; family = next; listeners.forEach(listener => { listener() }) }

// React Native 0.73 的 Text / TextInput 共用默认字族，显式的歌词和图标字族优先。
for (const component of [Text, TextInput] as any[]) {
  const render = component.render
  if (typeof render !== 'function') continue
  component.render = function interfaceText(props: any, ref: any) {
    const active = useSyncExternalStore(subscribe, snapshot, snapshot)
    return render({ ...props, style: active ? [{ fontFamily: active }, props.style] : props.style }, ref)
  }
}
async function apply() {
  if (settingState.setting['ui.font'] !== 'source-han') { publish(undefined); return }
  const font = installedPlugin(INTERFACE_FONT)
  if (!font) {
    publish(undefined)
    if (attempted || pluginSnapshot().busy) return
    attempted = true
    try { await installPlugin(INTERFACE_FONT) } catch { return }
    return apply()
  }
  if (loaded === font.directory) { publish(String(font.descriptor.family)); return }
  if (loading === font.directory) return
  loading = font.directory
  try {
    await loadPluginFont(INTERFACE_FONT); loaded = font.directory
    if (settingState.setting['ui.font'] === 'source-han' && installedPlugin(INTERFACE_FONT)?.directory === loaded) publish(String(font.descriptor.family))
  } catch { publish(undefined) }
  finally { loading = undefined }
}
export function startInterfaceFont() {
  if (started) return
  started = true
  subscribePlugins(() => { void apply() })
  global.state_event.on('configUpdated', (keys: Array<keyof LX.AppSetting>) => { if (keys.includes('ui.font')) { attempted = false; void apply() } })
  AppState.addEventListener('change', state => { if (state === 'active') { attempted = false; void apply() } })
  void apply()
}
