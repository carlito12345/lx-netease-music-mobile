import { createContext, useEffect, useState, type ReactNode } from 'react'
import { Navigation } from 'react-native-navigation'

export const ScreenMotionContext = createContext(true)

// Native stack screens can stay mounted behind the player; their loops must rest.
export default function ScreenMotion({ componentId, children }: { componentId?: string, children: ReactNode }) {
  const [visible, setVisible] = useState(true)
  useEffect(() => {
    if (!componentId) return
    const subscription = Navigation.events().registerComponentListener({
      componentDidAppear: () => { setVisible(true) },
      componentDidDisappear: () => { setVisible(false) },
    }, componentId)
    return () => { subscription.remove() }
  }, [componentId])
  return <ScreenMotionContext.Provider value={visible}>{children}</ScreenMotionContext.Provider>
}
