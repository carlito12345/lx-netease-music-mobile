import { Platform, StyleSheet, requireNativeComponent, type ViewProps } from 'react-native'
import { useNativePalette } from '@/components/common/NativeGallery'

const Board = Platform.OS === 'android' ? requireNativeComponent<ViewProps & { configuration: string }>('LXPluginDownloadBoard') : null
export default function DownloadBoard() {
  const palette = useNativePalette()
  return Board ? <Board configuration={JSON.stringify(palette)} style={StyleSheet.absoluteFill} /> : null
}
