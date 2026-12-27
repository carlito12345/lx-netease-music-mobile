import { StyleSheet, Text, View } from 'react-native'
import { useAuralis } from '@/theme/auralis'
import PlayerGlyph from './PlayerGlyph'
import Pressable from './MotionPressable'

export const overlayScrim = '#00000066'

export default function OverlayHeader({ title, onClose, closeLabel = '关闭', inset = 0 }: {
  title: string
  onClose?: () => void
  closeLabel?: string
  inset?: number
}) {
  const c = useAuralis()
  if (!title && !onClose) return null
  return <View style={[s.header, { paddingHorizontal: inset }]}>
    <Text accessibilityRole={title ? 'header' : undefined} numberOfLines={2}
      style={[s.title, { color: c.text }]}>{title}</Text>
    {onClose && <Pressable accessibilityRole="button" accessibilityLabel={closeLabel} onPress={onClose}
      pointerEvents="box-only" hitSlop={8} pressRetentionOffset={24} feedback="opacity" style={[s.close, { borderRadius: 24, backgroundColor: c.raised }]}>
      <PlayerGlyph name="close" size={20} color={c.muted} />
    </Pressable>}
  </View>
}

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingTop: 12, paddingBottom: 18, gap: 16 },
  title: { flex: 1, fontSize: 24, lineHeight: 32, fontWeight: '700', letterSpacing: -.25 },
  close: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
})
