import { Children, Fragment, isValidElement, useEffect, useRef, useState, type ReactNode } from 'react'
import { NativeEventEmitter, NativeModules, Platform, ScrollView, requireNativeComponent, type ViewProps } from 'react-native'
import { useSetting } from '@/store/setting/hook'
import { updateSetting } from '@/core/common'
import { useAuralis } from '@/theme/auralis'
import { useNativePalette } from '@/components/common/NativeGallery'
import InterfaceFontControl from '@/components/common/InterfaceFontControl'

const native = NativeModules.NativeImmersiveLyrics
const events = native ? new NativeEventEmitter(native) : null
const List = Platform.OS === 'android' ? requireNativeComponent<ViewProps & { configuration: string }>('LXNativeSettings') : null
let serial = 0
type Row = { id: string, kind: string, label: string, detail?: string, checked?: boolean, disabled?: boolean, edge?: string }
type Types = { group: unknown, toggle: unknown, choice: unknown, font: unknown }
function text(node: ReactNode): string {
  return Children.toArray(node).map(child => isValidElement<{ children?: ReactNode }>(child) ? text(child.props.children) : String(child)).join('')
}

/** 复用设置页的业务回调，Android 仅接收可见文案与开关状态。 */
function AndroidSettingsList({ children, types }: { children: ReactNode, types: Types }) {
  const settings = useSetting(), c = useAuralis(), theme = useNativePalette()
  const request = useRef(`settings-${++serial}`), callbacks = useRef(new Map<string, (checked: boolean) => void>())
  const [fontOpen, setFontOpen] = useState(false)
  const rows: Row[] = [], actions = new Map<string, (checked: boolean) => void>()
  const collect = (nodes: ReactNode, prefix: string) => {
    Children.forEach(nodes, (child, index) => {
      if (!isValidElement<any>(child)) return
      const id = `${prefix}/${index}`, props = child.props
      if (child.type === Fragment) { collect(props.children, id); return }
      if (child.type === types.group) {
        rows.push({ id: id + '/heading', kind: 'section', label: props.title })
        const first = rows.length
        collect(props.children, id)
        const cards = rows.slice(first).filter(row => row.kind === 'row')
        cards.forEach((row, i) => { row.edge = cards.length === 1 ? 'only' : i === 0 ? 'first' : i === cards.length - 1 ? 'last' : 'middle' })
        if (props.detail) rows.push({ id: id + '/footer', kind: 'note', label: props.detail })
      } else if (child.type === types.toggle) {
        rows.push({ id, kind: 'row', label: props.title, detail: props.detail, checked: !!settings[props.setting as keyof LX.AppSetting], disabled: props.disabled })
        if (!props.disabled) actions.set(id, value => { if (props.onChange) props.onChange(value); else updateSetting({ [props.setting]: value }) })
      } else if (child.type === types.choice) {
        rows.push({ id, kind: 'row', label: props.label, detail: props.detail, disabled: props.disabled, edge: 'only' })
        if (!props.disabled) actions.set(id, props.onPress)
      } else if (child.type === types.font) {
        rows.push({ id, kind: 'row', label: '全局字体', detail: settings['ui.font'] === 'source-han' ? '思源黑体' : '系统字体' })
        actions.set(id, () => { setFontOpen(true) })
      } else if (props.children) {
        if (!rows.length) rows.push({ id, kind: 'identity', label: 'LX-N Music', detail: text(props.children).replace('LX-N Music', '').replace('carlito', 'carlito\n') })
        else rows.push({ id, kind: 'note', label: text(props.children) })
      }
    })
  }
  collect(children, 'settings')
  callbacks.current = actions
  useEffect(() => {
    const listener = events?.addListener('lxNativeImmersiveAction', (event: { action: string, value: string }) => {
      if (event.action !== 'settingsAction') return
      const value = JSON.parse(event.value)
      if (value.request === request.current) callbacks.current.get(value.id)?.(value.checked)
    })
    return () => { listener?.remove() }
  }, [])
  return <>
    {List && <List configuration={JSON.stringify({ request: request.current, theme: { ...theme, radius: c.radius }, bottom: c.miniClearance, rows })} style={{ flex: 1 }} />}
    {fontOpen && <InterfaceFontControl initiallyOpen hideRow onClose={() => { setFontOpen(false) }} />}
  </>
}

export default function NativeSettingsList(props: { children: ReactNode, types: Types }) {
  const c = useAuralis()
  return Platform.OS === 'android' ? <AndroidSettingsList {...props} />
    : <ScrollView contentContainerStyle={{ paddingHorizontal: 22.5, paddingBottom: c.miniClearance }}>{props.children}</ScrollView>
}
