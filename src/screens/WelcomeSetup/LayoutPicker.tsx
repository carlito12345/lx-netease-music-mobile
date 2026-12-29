import { Pressable, StyleSheet, Text, View } from 'react-native'
import PlayerGlyph from '@/components/common/PlayerGlyph'
import { GradientFill } from '@/screens/Home/Auralis/Primitives'
import type { Palette } from '@/theme/auralis'

const layouts = [
  { simple: false, title: '标准', description: '完整导航与播放控件' },
  { simple: true, title: '简洁 Clean', description: '精简首页与磨砂底栏' },
]

function LayoutPreview({ simple, palette }: { simple: boolean, palette: Palette }) {
  return <View importantForAccessibility="no-hide-descendants" style={[styles.preview, {
    backgroundColor: palette.background, borderColor: palette.border,
  }]}>
    <View style={styles.previewHeader}>
      <View style={[styles.titleLine, { backgroundColor: palette.text }]} />
      <PlayerGlyph name={simple ? 'search' : 'more-horiz'} color={palette.muted} size={12} />
    </View>
    <View style={[styles.cover, simple && styles.cleanCover]}>
      <GradientFill from={palette.glow ?? palette.gold} to={palette.haze ?? palette.raised} />
      <View style={[styles.coverPlay, { backgroundColor: palette.surface }]}>
        <PlayerGlyph name="play-arrow" size={13} color={palette.text} />
      </View>
    </View>
    <View style={[styles.library, { backgroundColor: palette.surface }]}>
      {Array.from({ length: simple ? 2 : 3 }, (_, index) => <View key={index} style={styles.song}>
        <View style={[styles.songIcon, { backgroundColor: index % 2 ? palette.raised : palette.glow ?? palette.gold }]} />
        <View style={[styles.songLine, { backgroundColor: palette.muted }]} />
      </View>)}
    </View>
    <View style={[styles.dock, { backgroundColor: palette.surface + 'd9', borderColor: palette.border }]}>
      {simple ? <>
        <PlayerGlyph name="home" color={palette.gold} size={12} />
        <View style={[styles.miniPlayer, { backgroundColor: palette.raised }]}>
          <View style={[styles.songLine, { backgroundColor: palette.text }]} />
          <PlayerGlyph name="play-arrow" color={palette.gold} size={12} />
        </View>
        <PlayerGlyph name="library-music" color={palette.muted} size={12} />
      </> : ['home', 'library-music', 'leaderboard', 'person'].map((icon, index) =>
        <PlayerGlyph key={icon} name={icon} color={index === 0 ? palette.gold : palette.muted} size={12} />)}
    </View>
  </View>
}

export default function LayoutPicker({ simple, onChange, palette, disabled }: {
  simple: boolean
  onChange: (value: boolean) => void
  palette: Palette
  disabled?: boolean
}) {
  return <View style={styles.choices}>
    {layouts.map(layout => {
      const selected = simple === layout.simple
      return <Pressable key={layout.title} accessibilityRole="radio" accessibilityLabel={layout.title}
        accessibilityHint={layout.description} accessibilityState={{ checked: selected, disabled }}
        disabled={disabled} onPress={() => onChange(layout.simple)}
        android_ripple={{ color: palette.gold + '26' }}
        style={({ pressed }) => [styles.choice, {
          backgroundColor: selected ? palette.raised : palette.surface,
          borderColor: selected ? palette.gold : palette.border,
          opacity: pressed || disabled ? 0.74 : 1,
        }]}>
        <LayoutPreview simple={layout.simple} palette={palette} />
        <Text style={[styles.label, { color: selected ? palette.gold : palette.text }]}>{layout.title}</Text>
        <Text style={[styles.description, { color: palette.muted }]}>{layout.description}</Text>
        {selected && <View importantForAccessibility="no-hide-descendants" style={[styles.selected, { backgroundColor: palette.gold }]}>
          <PlayerGlyph name="check" size={16} color={palette.onGold} />
        </View>}
      </Pressable>
    })}
  </View>
}

const styles = StyleSheet.create({
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  choice: { flexGrow: 1, flexBasis: 116, borderWidth: 2, borderRadius: 24, overflow: 'hidden', padding: 9, gap: 6 },
  preview: { minHeight: 178, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 8, gap: 5 },
  previewHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingEnd: 19 },
  titleLine: { width: '40%', height: 5, borderRadius: 3 },
  cover: { height: 44, overflow: 'hidden', borderRadius: 10, padding: 5, justifyContent: 'flex-end', alignItems: 'flex-end' },
  cleanCover: { height: 65 },
  coverPlay: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  library: { gap: 4, borderRadius: 9, padding: 5 },
  song: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 11 },
  songIcon: { width: 11, height: 11, borderRadius: 4 },
  songLine: { height: 3, borderRadius: 2, flex: 1, maxWidth: 43 },
  dock: { marginTop: 'auto', padding: 4, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', gap: 3, borderRadius: 8, borderWidth: StyleSheet.hairlineWidth },
  miniPlayer: { flex: 1, minWidth: 0, borderRadius: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 3, paddingHorizontal: 3 },
  label: { fontSize: 15, fontWeight: '700' },
  description: { fontSize: 12, lineHeight: 17 },
  selected: { position: 'absolute', top: 15, end: 15, width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
})
