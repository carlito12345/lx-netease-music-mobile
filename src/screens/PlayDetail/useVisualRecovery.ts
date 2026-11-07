import { useEffect, useMemo, useState } from 'react'
import { NativeModules } from 'react-native'

let nextToken = 0

export function useVisualRecovery(screen: 'player' | 'immersive', effect: string | null) {
  const bridge = NativeModules.NativeLogger
  const [attempt, setAttempt] = useState(0)
  const target = useMemo(() => ({ effect, attempt }), [effect, attempt])
  const [check, setCheck] = useState<{ target: typeof target, allowed: boolean } | null>(null)

  useEffect(() => {
    if (!effect || !bridge?.beginVisualCheck) return
    const token = `${Date.now()}-${++nextToken}`
    let active = true
    let timer: ReturnType<typeof setTimeout> | undefined
    void (bridge.beginVisualCheck(screen, effect, token) as Promise<boolean>).then(allowed => {
      if (!active) return
      setCheck({ target, allowed })
      if (allowed) timer = setTimeout(() => { bridge.finishVisualCheck(screen, token, true) }, 12000)
    }).catch(() => {
      if (active) setCheck({ target, allowed: false })
    })
    return () => {
      active = false
      clearTimeout(timer)
      bridge.finishVisualCheck(screen, token, false)
    }
  }, [bridge, screen, effect, target])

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
