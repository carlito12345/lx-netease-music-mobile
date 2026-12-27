import { useEffect } from 'react'
import { openDecorationCenter } from '@/screens/PlayDetail/decorationNavigation'

/** 所有入口汇入同一个 Kotlin 中心，保留已有下载和预览业务。 */
export default function ExtensionCenter({ visible, onClose }: { visible: boolean, onClose: () => void }) {
  useEffect(() => { if (visible) { onClose(); openDecorationCenter('themes') } }, [visible])
  return null
}
