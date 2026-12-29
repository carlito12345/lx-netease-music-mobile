import { Pressable, StyleSheet, Switch, Text, View } from 'react-native'
import PlayerGlyph from '@/components/common/PlayerGlyph'
import { type AppearanceMode } from '@/theme/appearance'
import { type Palette } from '@/theme/auralis'
import frostedGlass from '@/theme/frostedGlass.json'

const appearanceChoices: ReadonlyArray<readonly [AppearanceMode, string]> = [
  ['system', '跟随系统'], ['light', '亮色'], ['dark', '深色'],
]

const qualityChoices: ReadonlyArray<readonly [LX.Quality, string]> = [
  ['128k', '标准'], ['320k', '高品质'], ['flac', '无损'], ['hires', '高解析'],
]

function ThemeSample({ mode }: { mode: AppearanceMode }) {
  const panes: Array<'light' | 'dark'> = mode === 'system' ? ['light', 'dark'] : [mode]
  return <View style={styles.sample} importantForAccessibility="no-hide-descendants">
    {panes.map(pane => <View key={pane} style={[styles.samplePane, { backgroundColor: frostedGlass[pane].raised }]}>
      <View style={[styles.sampleCover, { backgroundColor: frostedGlass[pane].haze }]} />
      <View style={styles.sampleTracks}>
        <View style={[styles.sampleTrack, { backgroundColor: frostedGlass[pane].text }]} />
        <View style={[styles.sampleTrack, styles.sampleTrackShort, { backgroundColor: frostedGlass[pane].gold }]} />
      </View>
    </View>)}
  </View>
}

export function AppearancePicker({ value, onChange, palette, compact }: {
  value: AppearanceMode
  onChange: (value: AppearanceMode) => void
  palette: Palette
  compact?: boolean
}) {
  return <View style={[styles.group, compact && styles.compactGroup]}>
    <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>外观</Text>
    <View style={styles.choices}>
      {appearanceChoices.map(([id, label]) => {
        const selected = value === id
        return <Pressable key={id} accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: selected }}
          onPress={() => onChange(id)}
          style={({ pressed }) => [styles.appearanceChoice, {
            backgroundColor: selected ? palette.raised : palette.surface, borderColor: selected ? palette.gold : palette.border,
            opacity: pressed ? 0.74 : 1,
          }]}>
          <ThemeSample mode={id} />
          <View style={styles.choiceLabel}>
            <Text style={[styles.label, { color: selected ? palette.gold : palette.text }]}>{label}</Text>
            {selected && <View importantForAccessibility="no-hide-descendants"><PlayerGlyph name="check" color={palette.gold} size={13} /></View>}
          </View>
        </Pressable>
      })}
    </View>
  </View>
}

export function QualityPicker({ value, onChange, palette, compact }: {
  value: LX.Quality
  onChange: (value: LX.Quality) => void
  palette: Palette
  compact?: boolean
}) {
  return <View style={[styles.group, compact && styles.compactGroup]}>
    <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>默认播放音质</Text>
    <View style={styles.choices}>
      {qualityChoices.map(([id, label]) => <Pressable key={id} accessibilityRole="radio"
        accessibilityState={{ checked: value === id }} onPress={() => onChange(id)}
        style={({ pressed }) => [styles.qualityChoice, {
          backgroundColor: value === id ? palette.gold : palette.raised, opacity: pressed ? 0.74 : 1,
        }]}>
        <Text style={[styles.label, { color: value === id ? palette.onGold : palette.text }]}>{label}</Text>
      </Pressable>)}
    </View>
  </View>
}

export function PreferenceToggle({ title, description, value, onChange, palette, compact, disabled }: {
  title: string
  description: string
  value: boolean
  onChange: (value: boolean) => void
  palette: Palette
  compact?: boolean
  disabled?: boolean
}) {
  return <View style={[styles.toggle, compact && styles.compactToggle, { borderColor: palette.border }]}>
    <Pressable accessible={false} importantForAccessibility="no-hide-descendants" disabled={disabled}
      onPress={() => onChange(!value)} style={styles.toggleText}>
      <Text style={[styles.title, { color: palette.text }]}>{title}</Text>
      <Text style={[styles.description, { color: palette.muted }]}>{description}</Text>
    </Pressable>
    <Switch accessibilityLabel={title} accessibilityHint={description} disabled={disabled} value={value} onValueChange={onChange}
      trackColor={{ false: palette.border, true: palette.gold }} thumbColor={value ? palette.onGold : palette.muted} />
  </View>
}

const styles = StyleSheet.create({
  group: { gap: 9, paddingVertical: 10 },
  compactGroup: { gap: 6, paddingVertical: 6 },
  title: { fontSize: 15, fontWeight: '700' },
  label: { fontSize: 13, fontWeight: '600' },
  description: { fontSize: 12, lineHeight: 18 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  appearanceChoice: { flexGrow: 1, flexBasis: 84, borderWidth: 1, borderRadius: 13, padding: 5, gap: 5 },
  choiceLabel: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 3, minHeight: 25 },
  sample: { flexDirection: 'row', height: 34, borderRadius: 8, overflow: 'hidden' },
  samplePane: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 3, padding: 5 },
  sampleCover: { flex: 1, maxWidth: 13, height: 14, borderRadius: 3 },
  sampleTracks: { flex: 1, gap: 3 },
  sampleTrack: { borderRadius: 2, height: 2, width: '100%' },
  sampleTrackShort: { width: '65%' },
  qualityChoice: { flexGrow: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, borderRadius: 24 },
  toggle: { minHeight: 54, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 },
  compactToggle: { minHeight: 48, paddingVertical: 6 },
  toggleText: { flex: 1, minWidth: 0, alignSelf: 'stretch', justifyContent: 'center', gap: 3 },
})
