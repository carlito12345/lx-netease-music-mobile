import { useEffect, useRef } from 'react'
import { NativeEventEmitter, NativeModules, Platform, processColor } from 'react-native'
import { useAuralis } from '@/theme/auralis'
import { optionRowColors } from '@/theme/optionRows'
import { useInterfaceFontFamily } from '@/theme/interfaceFont'
import { useSettingValue } from '@/store/setting/hook'
import { toast } from '@/utils/tools'
import useInterfaceMotion from './useInterfaceMotion'

const native = NativeModules.NativeImmersiveLyrics
const events = native && Platform.OS === 'android' ? new NativeEventEmitter(native) : null
let serial = 0
const paletteKeys = ['background', 'surface', 'raised', 'border', 'text', 'muted', 'gold', 'onGold'] as const
export function useGlassOptions() {
  const lowMemory = useSettingValue('player.appearance.performance') === 'low-memory'
  const enhanced = useSettingValue('ui.enhancedVisuals')
  const blur = useSettingValue('ui.advancedBlur')
  const radius = useSettingValue('ui.glassBlurRadius')
  return { enhancedVisuals: !lowMemory && enhanced !== false, advancedBlur: !lowMemory && blur !== false, blurRadius: radius }
}
export function useNativePalette() {
  const c = useAuralis()
  const family = useInterfaceFontFamily()
  const motion = useInterfaceMotion()
  const glass = useGlassOptions()
  const continuousMotion = useSettingValue('ui.continuousMotion')
  const returnPreview = useSettingValue('ui.returnPreview')
  const colors = Object.fromEntries(paletteKeys.map(key => [key, processColor(c[key])])) as Record<typeof paletteKeys[number], ReturnType<typeof processColor>>
  const options = optionRowColors(c)
  return { ...colors, ...glass, accentEnd: processColor(c.accentEnd ?? c.gold), isDark: c.isDark, interfaceFamily: family ?? 'sans-serif',
    motion, continuousMotion, returnPreview, material: c.material, radius: c.radius,
    optionFill: processColor(options.fill), optionPressed: processColor(options.pressed), optionBorder: processColor(options.border), optionRadius: options.radius }
}
export type GalleryItem = { label: string, detail?: string, plugin?: string, preview?: boolean, previewUri?: string, selected?: boolean, installed?: boolean, [key: string]: any }
/** 原生窗口持有预览与手势，选择结果仍调用已有 RN 业务。 */
export default function NativeGallery({ visible = true, title, items, onSelect, onClose, includeLyricSettings = false, presentation = 'gallery', content }: { visible?: boolean, title: string, items: GalleryItem[], onSelect: (item: GalleryItem) => void | Promise<void>, onClose: () => void, includeLyricSettings?: boolean, presentation?: 'gallery' | 'settings' | 'choices' | 'queue' | 'decorations', content?: Record<string, any> }) {
  const theme = useNativePalette(), id = useRef(''), callbacks = useRef({ onSelect, onClose })
  callbacks.current = { onSelect, onClose }
  const payload = JSON.stringify({ title, items, theme, includeLyricSettings, presentation, ...content }), latest = useRef(payload)
  const initialDecorationPayload = useRef<string>()
  latest.current = payload
  useEffect(() => {
    if (!visible || !events || !native?.openGallery) return
    const request = `gallery-${++serial}`
    id.current = request
    const select = events.addListener('lxNativeImmersiveAction', (event: { action: string, value: string }) => {
      if (id.current !== request) return
      if (event.action === 'galleryClosed' && event.value === request) {
        id.current = ''
        callbacks.current.onClose()
      }
      if (event.action === 'gallerySelect') {
        const result = JSON.parse(event.value)
        if (result.request !== request) return
        void Promise.resolve().then(() => {
          if (id.current === request) return callbacks.current.onSelect(result.item)
        }).then(() => {
          if (id.current === request) native.updateGallery(request, latest.current)
        }).catch(error => {
          if (id.current !== request) return
          const text = error instanceof Error ? error.message : '操作未完成，请重试'
          native.updateGallery(request, latest.current)
          native.message(text)
          toast(text)
        })
      }
    })
    const initialPayload = latest.current
    if (presentation === 'decorations') initialDecorationPayload.current = initialPayload
    native.openGallery(request, initialPayload)
    return () => {
      select.remove()
      if (id.current === request) id.current = ''
      native.dismissGallery(request)
    }
  }, [visible])
  useEffect(() => {
    const alreadyOpenedWithPayload = initialDecorationPayload.current === payload
    initialDecorationPayload.current = undefined
    if (visible && id.current && !alreadyOpenedWithPayload) native?.updateGallery?.(id.current, payload)
  }, [visible, payload])
  return null
}
