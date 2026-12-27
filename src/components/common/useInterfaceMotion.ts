import { interfaceMotionAllowed, useMotionForeground, useSystemReducedMotion } from '@/utils/motion'
import { useSettingValue } from '@/store/setting/hook'
import { useContext } from 'react'
import { ScreenMotionContext } from './ScreenMotion'

export default function useInterfaceMotion() {
  const reduced = useSystemReducedMotion()
  const foreground = useMotionForeground()
  const visible = useContext(ScreenMotionContext)
  const performance = useSettingValue('player.appearance.performance')
  const enabled = useSettingValue('player.appearance.motion')
  return interfaceMotionAllowed(reduced, performance, enabled, foreground && visible)
}
