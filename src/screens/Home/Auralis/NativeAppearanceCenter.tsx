import { useEffect } from 'react'
import { openDecorationCenter } from '@/screens/PlayDetail/decorationNavigation'

export default function NativeAppearanceCenter({ visible, onClose }: { visible: boolean, onClose: () => void }) {
  useEffect(() => { if (visible) { onClose(); openDecorationCenter('themes') } }, [visible])
  return null
}
