import { useEffect, useMemo, useState } from 'react'
import { NativeModules } from 'react-native'
import BackgroundTimer from 'react-native-background-timer'

let nextToken = 0

export function useVisualRecovery(screen: 'player' | 'immersive', effect: string | null, background = false) {
  const bridge = NativeModules.NativeLogger
  const [attempt, setAttempt] = useState(0)
  const target = useMemo(() => ({ effect, attempt }), [effect, attempt])
  const [check, setCheck] = useState<{ target: typeof target, allowed: boolean } | null>(null)

  useEffect(() => {
    if (!effect || !bridge?.beginVisualCheck) return
    const token = `${Date.now()}-${++nextToken}`
    let active = true
    let clearTimer = () => {}
    void (bridge.beginVisualCheck(screen, effect, token) as Promise<boolean>).then(allowed => {
      if (!active) return
      setCheck({ target, allowed })
      if (allowed) {
        const finish = () => { bridge.finishVisualCheck(screen, token, true) }
        if (background) { const timer = BackgroundTimer.setTimeout(finish, 12000); clearTimer = () => { BackgroundTimer.clearTimeout(timer) } }
        else { const timer = setTimeout(finish, 12000); clearTimer = () => { clearTimeout(timer) } }
      }
    }).catch(() => {
      if (active) setCheck({ target, allowed: false })
    })
    return () => {
      active = false
      clearTimer()
      bridge.finishVisualCheck(screen, token, false)
    }
  }, [bridge, screen, effect, target, background])

  const current = check?.target === target ? check : null
  return {
    allowed: !!effect && (!bridge?.beginVisualCheck || current?.allowed === true),
    blocked: !!effect && current?.allowed === false,
    retry: async () => {
      if (!effect) return
      await bridge?.retryVisual?.(screen, effect)
      setAttempt(value => value + 1)
    },
  }
}
