import { useEffect, useState } from 'react'
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import LiquidSurface from '@/components/common/LiquidSurface'
import PlayerGlyph from '@/components/common/PlayerGlyph'
import useInterfaceMotion from '@/components/common/useInterfaceMotion'
import { type Palette } from '@/theme/auralis'
import GlassLights, { type WelcomeLightMotion } from './GlassLights'

const duration = 196
const initialTime = 42

export default function PlayerPreview({ palette, height, simple, active, light, dark }: {
  palette: Palette
  height?: number
  simple?: boolean
  active: boolean
  light: WelcomeLightMotion
  dark: boolean
}) {
  const motion = useInterfaceMotion()
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(initialTime)
  const compact = height == null
  const playedWidth = `${time / duration * 100}%` as const

  useEffect(() => {
    if (!playing || !motion || !active) return
    const timer = setInterval(() => { setTime(previous => previous >= duration ? 0 : previous + 1) }, 1000)
    return () => clearInterval(timer)
  }, [playing, motion, active])

  const player = <View style={[styles.player, compact ? styles.inline : styles.overlay, {
    backgroundColor: Platform.OS === 'android' && active ? 'transparent' : palette.surface + 'dd', borderColor: palette.border,
  }]}>
    {active && <LiquidSurface palette={{ ...palette, material: 'frosted-glass', isDark: dark }} radius={18} />}
    <View style={styles.playerRow}>
      {compact && <View importantForAccessibility="no-hide-descendants"
        style={[styles.thumbnail, simple && styles.simpleThumbnail, { backgroundColor: palette.raised }]}>
        <PlayerGlyph name="graphic-eq" size={22} color={palette.gold} />
      </View>}
      <View style={styles.track}>
        <Text style={[styles.trackName, { color: palette.text }]}>流光</Text>
        <Text style={[styles.trackHint, { color: palette.muted }]}>
          {simple === undefined ? '播放器界面演示' : simple ? '精简播放器预览' : '标准播放器预览'}
        </Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={playing ? '暂停界面演示' : '播放界面演示'}
        onPress={() => setPlaying(value => !value)}
        style={({ pressed }) => [styles.play, simple && styles.simplePlay, {
          backgroundColor: palette.gold, opacity: pressed ? 0.75 : 1,
        }]}>
        <View importantForAccessibility="no-hide-descendants">
          <PlayerGlyph name={playing ? 'pause' : 'play-arrow'} color={palette.onGold} size={24} />
        </View>
      </Pressable>
    </View>
    <View style={styles.progressRow}>
      <Text style={[styles.time, { color: palette.muted }]}>
        {Math.floor(time / 60)}:{String(time % 60).padStart(2, '0')}
      </Text>
      <View accessible accessibilityRole="progressbar" accessibilityLabel="演示进度"
        accessibilityValue={{ min: 0, max: duration, now: time }}
        style={[styles.progress, { backgroundColor: palette.raised }]}>
        <View style={[styles.played, { backgroundColor: palette.gold, width: playedWidth }]} />
      </View>
      <Text style={[styles.time, { color: palette.muted }]}>3:16</Text>
    </View>
  </View>

  if (compact) return player

  return <View style={[styles.stage, { minHeight: height, backgroundColor: palette.background, borderColor: palette.border }]}>
    <GlassLights palette={palette} motion={light} dark={dark} stage />
    {player}
  </View>
}

const styles = StyleSheet.create({
  stage: { padding: 13, justifyContent: 'flex-end', overflow: 'hidden', borderRadius: 27, borderWidth: StyleSheet.hairlineWidth },
  player: { gap: 9, paddingHorizontal: 12, paddingVertical: 10, borderWidth: StyleSheet.hairlineWidth },
  inline: { borderRadius: 19 },
  overlay: { borderRadius: 18 },
  playerRow: { alignItems: 'center', flexDirection: 'row', gap: 11 },
  track: { flex: 1, minWidth: 0, gap: 2 },
  trackName: { fontSize: 16, fontWeight: '700' },
  trackHint: { fontSize: 12, lineHeight: 17 },
  thumbnail: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  simpleThumbnail: { width: 53, height: 53 },
  play: { width: 48, height: 48, borderRadius: 24, justifyContent: 'center', alignItems: 'center' },
  simplePlay: { width: 53, height: 53, borderRadius: 27 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  time: { fontSize: 11, fontVariant: ['tabular-nums'] },
  progress: { flex: 1, height: 3, overflow: 'hidden', borderRadius: 2 },
  played: { height: '100%', borderRadius: 2 },
})
