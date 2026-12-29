import { useSyncExternalStore } from 'react'
import { AccessibilityInfo, AppState } from 'react-native'
import settingState from '@/store/setting/state'

// Product feedback stays quick; demo timing does not belong in real controls.
export const INTERFACE_MOTION = {
  pressIn: 90, pressOut: 130, enter: 220, exit: 140, scene: 140,
  feedback: [0.23, 1, 0.32, 1], arrival: [0.25, 0.8, 0.25, 1],
} as const
export const interfaceMotionAllowed = (reduced: boolean, performance: string, enabled: boolean, foreground = true) =>
  !reduced && performance !== 'low-memory' && enabled && foreground

let reduced = false, revision = 0
let foreground = AppState.currentState === 'active'
const listeners = new Set<() => void>()
const notify = () => { listeners.forEach(listener => { listener() }) }
const updateReduced = (value: boolean) => { revision++; if (reduced !== value) { reduced = value; notify() } }
const initialRevision = revision
void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (revision === initialRevision) updateReduced(value) }).catch(() => {})
// One subscription per native signal, shared by controls and visual loops.
AccessibilityInfo.addEventListener('reduceMotionChanged', updateReduced)
AppState.addEventListener('change', state => { const next = state === 'active'; if (foreground !== next) { foreground = next; notify() } })
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
export const useSystemReducedMotion = () => useSyncExternalStore(subscribe, () => reduced)
export const useMotionForeground = () => useSyncExternalStore(subscribe, () => foreground)
export function nativeSceneAnimations(startup = false) {
  const enabled = interfaceMotionAllowed(reduced, settingState.setting['player.appearance.performance'], settingState.setting['player.appearance.motion'], foreground)
  const drawer = settingState.setting['ui.continuousMotion'] === false
  const incoming = enabled ? startup ? 120 : 180 : 0, outgoing = enabled ? INTERFACE_MOTION.exit : 0
  return {
    push: { enabled, waitForRender: false, content: {
      alpha: { from: 0, to: 1, duration: incoming },
      translationY: { from: startup ? 0 : drawer ? 72 : 12, to: 0, duration: incoming, interpolation: { type: 'decelerate' as const } },
    } },
    pop: { enabled, content: {
      alpha: { from: 1, to: 0, duration: outgoing },
      translationY: { from: 0, to: drawer ? 72 : 12, duration: outgoing, interpolation: { type: 'decelerate' as const } },
    } },
  }
}
