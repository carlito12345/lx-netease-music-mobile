import { useEffect, useMemo, useState } from 'react'
import { AppState, StyleSheet, Text, View } from 'react-native'
import { Canvas, Group, Paragraph, Skia } from '@shopify/react-native-skia'
import { useDerivedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated'
import { useIsPlay, usePlayerMusicInfo, useProgress } from '@/store/player/hook'
import { getLyricOffset, useLrcPlay, useLrcSet } from '@/plugins/lyric'
import { useAuralis } from '@/theme/auralis'
import useInterfaceMotion from '@/components/common/useInterfaceMotion'
import { lyricParagraph } from '@/screens/PlayDetail/lyricParticleField'
import type { LyricAppearance } from '@/screens/PlayDetail/lyricAppearance'
import { lyricSegmentStops } from '@/screens/PlayDetail/lyricAppearance'
import { usePlaybackAppearance } from '@/screens/PlayDetail/playbackAppearance'
import { wordSpans } from './wordTiming'

const kinetic = false
/** 视觉与交互参考 BetterLyrics、MeloX；字形和时钟使用 LX 的共享绘制接口。 */
export default function LyricWordEffect(props: { text: string, font: number, lineHeight: number, color: string, appearance: LyricAppearance,
  align?: 'center' | 'left', maxLines?: number, width?: number, height?: number, colors?: [string, string], weight?: number, baseColor?: string }) {
  const { text, font, lineHeight, color, appearance, align = 'center', maxLines = 0 } = props
  const c = useAuralis(), music = usePlayerMusicInfo(), progress = useProgress(), playing = useIsPlay(), motion = useInterfaceMotion(), lines = useLrcSet(), current = useLrcPlay()
  const playback = usePlaybackAppearance()
  const [foreground, setForeground] = useState(AppState.currentState !== 'background' && AppState.currentState !== 'inactive')
  useEffect(() => { const listener = AppState.addEventListener('change', state => { setForeground(state === 'active') }); return () => { listener.remove() } }, [])
  const [box, setBox] = useState({ width: props.width ?? 0, height: props.height ?? 0 })
  const width = props.width ?? Math.max(0, box.width - 12), clock = useSharedValue(progress.nowPlayTime * 1000 - getLyricOffset())
  const elapsed = useSharedValue(0), frameTime = useSharedValue(0), anchor = useSharedValue(progress.nowPlayTime * 1000 - getLyricOffset())
  const size = font * appearance.fontScale, start = lines[current.line]?.time ?? progress.nowPlayTime * 1000
  const end = lines[current.line + 1]?.time ?? start + 5000
  const paragraphs = useMemo(() => {
    if (width <= 0 || !appearance.canvasReady) return null
    const style = { family: appearance.family, manager: appearance.manager, weight: appearance.art ? 400 : props.weight ?? 700, align, maxLines, lineHeight: maxLines === 1 ? size : lineHeight * appearance.fontScale }
    return { base: lyricParagraph(text, width, size, false, props.baseColor ?? c.muted, style),
      highlight: lyricParagraph(text, width, size, true, color, { ...style, colors: lyricSegmentStops(appearance.gradientStops, props.colors, appearance.colors), glow: appearance.glow }) }
  }, [text, width, size, appearance, props.weight, align, maxLines, lineHeight, color, c.muted, props.baseColor, props.colors])
  const spans = useMemo(() => wordSpans(music.lxlrc ?? '', text, start, start, end), [music.lxlrc, text, start, end])
  const finish = Math.max(start + (kinetic ? 1600 : 0), ...spans.map(span => span.end)), interval = 1000 / Math.max(1, playback.fps)
  useEffect(() => {
    const now = progress.nowPlayTime * 1000 - getLyricOffset()
    anchor.set(now); elapsed.set(0); frameTime.set(0); clock.set(Math.max(start, Math.min(finish, now)))
  }, [progress.nowPlayTime, music.id, start, finish, anchor, elapsed, frameTime, clock])
  const frame = useFrameCallback(info => {
    'worklet'
    const delta = Math.min(100, info.timeSincePreviousFrame ?? 0)
    elapsed.set(elapsed.get() + delta); frameTime.set(frameTime.get() + delta)
    if (frameTime.get() < interval) return
    frameTime.set(frameTime.get() % interval)
    clock.set(Math.max(start, Math.min(finish, anchor.get() + elapsed.get())))
  }, false)
  useEffect(() => { frame.setActive(playing && motion && foreground); return () => { frame.setActive(false) } }, [playing, motion, foreground, frame.setActive])
  const cells = useMemo(() => paragraphs ? spans.flatMap(span => paragraphs.highlight.getRectsForRange(span.from, span.to).map(rect => ({ ...span, x: rect.x, y: rect.y, width: rect.width, height: rect.height }))) : [], [spans, paragraphs])
  const y = props.height != null && paragraphs ? 6 + (props.height - paragraphs.highlight.getHeight()) / 2 : 6
  const clip = useDerivedValue(() => {
    const path = Skia.Path.Make(), now = clock.get()
    for (const cell of cells) {
      const fraction = Math.max(0, Math.min(1, (now - cell.start) / Math.max(1, cell.end - cell.start)))
      if (fraction > 0) path.addRect({ x: cell.x + 6, y: cell.y + y, width: cell.width * fraction + 1, height: cell.height + 3 })
    }
    return path
  }, [cells, clock, y])
  const transform = useDerivedValue(() => {
    const t = kinetic && motion ? Math.max(0, (clock.get() - start) / 1000) : 0, amount = kinetic && motion && t < 1.6 ? Math.exp(-t * 5) * Math.sin(t * 13) : 0
    return [{ translateY: -amount * 3 }, { scale: 1 + amount * .025 }]
  }, [clock, start, motion])
  const height = props.height ?? (paragraphs?.highlight.getHeight() ?? lineHeight) + 12
  return <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants"
    onLayout={event => { const { width, height } = event.nativeEvent.layout; setBox(old => old.width === width && old.height === height ? old : { width, height }) }}
    style={props.width != null && props.height != null ? { position: 'absolute', left: -6, top: -6, width: props.width + 12, height: props.height + 12 } : { alignSelf: 'stretch', minHeight: height, padding: 6 }}>
    <Text numberOfLines={maxLines || undefined} style={{ fontSize: font, lineHeight, color, fontFamily: appearance.family, fontWeight: appearance.art ? '400' : '700', textAlign: align, includeFontPadding: false, opacity: paragraphs ? 0 : 1 }}>{text}</Text>
    {paragraphs && <Canvas style={StyleSheet.absoluteFill}>
      <Group {...(kinetic ? { transform, origin: { x: width / 2 + 6, y: height / 2 } } : {})}>
        <Paragraph paragraph={paragraphs.base} x={6} y={y} width={width} />
        <Group clip={clip}><Paragraph paragraph={paragraphs.highlight} x={6} y={y} width={width} /></Group>
      </Group>
    </Canvas>}
  </View>
}
