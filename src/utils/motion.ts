import { AccessibilityInfo } from 'react-native'

let reduced = false
void AccessibilityInfo.isReduceMotionEnabled().then(value => { reduced = value }).catch(() => {})
// One app-lifetime subscription keeps native stack transitions in sync as well.
AccessibilityInfo.addEventListener('reduceMotionChanged', value => { reduced = value })
export function nativeSceneAnimations(startup = false) {
  const incoming = reduced ? 0 : startup ? 120 : 180, outgoing = reduced ? 0 : 140
  return {
    push: { enabled: !reduced, waitForRender: false, content: {
      alpha: { from: 0, to: 1, duration: incoming },
      translationY: { from: startup ? 0 : 12, to: 0, duration: incoming, interpolation: { type: 'decelerate' as const } },
    } },
    pop: { enabled: !reduced, content: {
      alpha: { from: 1, to: 0, duration: outgoing },
      translationY: { from: 0, to: 12, duration: outgoing, interpolation: { type: 'decelerate' as const } },
    } },
  }
}
