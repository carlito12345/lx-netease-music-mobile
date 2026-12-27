import { memo, useMemo, useState, type ComponentProps } from 'react'
import { processColor, StyleSheet, Text, View, type TextStyle } from 'react-native'
import { Canvas, Group, Paragraph, type SkParagraph } from '@shopify/react-native-skia'
import Animated, { useAnimatedProps, useDerivedValue, type SharedValue } from 'react-native-reanimated'
import { lyricParagraph } from './lyricParticleField'
import type { LyricAppearance } from './lyricAppearance'
import { lyricSegmentStops } from './lyricAppearance'
import { OptionalLyricInk } from '@/plugins/features/views'
import { NativeDepthText } from './DepthText'
import { useSceneEffectsReady } from '@/components/common/SceneEffects'

type LyricTiming = { clock: SharedValue<number>, start: number, end: number }
const AnimatedNativeInk = NativeDepthText ? Animated.createAnimatedComponent(NativeDepthText) : null

function NativeTimedInk({ text, font, color, appearance, width = 0, height = 0, colors, weight, timing, baseColor }: ComponentProps<typeof BaseLyricInk> & { timing: LyricTiming }) {
  const ready = useSceneEffectsReady()
  const stops = ready ? lyricSegmentStops(appearance.gradientStops, colors, appearance.colors) : [color, color]
  const inkColors = useMemo(() => stops.map(value => processColor(value) as number), [stops])
  const progress = useDerivedValue(() => Math.max(0, Math.min(1,
    (timing.clock.get() - timing.start) / Math.max(1, timing.end - timing.start))), [timing.clock, timing.start, timing.end])
  const animatedProps = useAnimatedProps(() => ({ inkProgress: progress.get() }))
  // 复用 LyricDepthText 与已注册的字体，逐字进度直接送到原生画笔。
  return AnimatedNativeInk && <AnimatedNativeInk text={text} fontSize={font * appearance.fontScale} lineHeight={font * appearance.fontScale}
    blurRadius={0} fontFamily={appearance.family} fontWeight={appearance.art ? 400 : weight ?? 700} textAlign="left"
    textColor={color} ink inkColors={inkColors} inkBaseColor={baseColor ?? color} inkGlow={ready && appearance.glow} animatedProps={animatedProps}
    pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants"
    style={{ width: width + 12, height: height + 12, position: 'absolute', left: -6, top: -6 }} />
}

function TimedInk({ base, paragraph, width, height, y, timing }: {
  base: SkParagraph, paragraph: SkParagraph, width: number, height: number, y: number, timing: LyricTiming,
}) {
  // 复用 Reanimated 的数值去重，让进度不变的字片保持静止。
  const progress = useDerivedValue(() => Math.max(0, Math.min(1,
    (timing.clock.get() - timing.start) / Math.max(1, timing.end - timing.start))), [timing.clock, timing.start, timing.end])
  const clip = useDerivedValue(() => ({ x: 6, y: 0, height, width: width * progress.get() }), [width, height, progress])
  return <>
    <Paragraph paragraph={base} x={6} y={y} width={width} />
    <Group clip={clip}><Paragraph paragraph={paragraph} x={6} y={y} width={width} /></Group>
  </>
}

// One shaped paragraph paints the actual glyphs, not a rectangular gradient behind text.
const BaseLyricInk = memo(function LyricInk({ text, font, lineHeight, color, selected, appearance, align = 'center', maxLines = 0, width: fixedWidth, height: fixedHeight, colors, weight, timing, baseColor }: {
  text: string, font: number, lineHeight: number, color: string, selected: boolean, appearance: LyricAppearance,
  align?: 'left' | 'center', maxLines?: number, width?: number, height?: number, colors?: readonly [string, string], weight?: number,
  timing?: LyricTiming, baseColor?: string,
}) {
  const effectsReady = useSceneEffectsReady()
  const [box, setBox] = useState({ width: 0, height: 0 })
  const width = fixedWidth ?? Math.max(0, box.width - 12)
  const size = font * appearance.fontScale
  const textWeight = appearance.art ? 400 : weight ?? (selected ? 700 : 400)
  const paragraph = useMemo(() => effectsReady && selected && width > 0 && appearance.canvasReady ? lyricParagraph(text, width, size, selected, color, {
    family: appearance.family, manager: appearance.manager, colors: selected ? lyricSegmentStops(appearance.gradientStops, colors, appearance.colors) : undefined,
    glow: appearance.glow, weight: textWeight, align, maxLines,
    lineHeight: maxLines === 1 ? size : lineHeight * appearance.fontScale,
  }) : null, [effectsReady, text, width, size, selected, color, appearance, colors, align, maxLines, lineHeight, textWeight])
  const base = useMemo(() => paragraph && timing ? lyricParagraph(text, width, size, false, baseColor ?? color, {
    family: appearance.family, manager: appearance.manager, weight: textWeight, align, maxLines,
    lineHeight: maxLines === 1 ? size : lineHeight * appearance.fontScale,
  }) : null, [paragraph, timing, text, width, size, baseColor, color, appearance, textWeight, align, maxLines, lineHeight])
  if (fixedWidth != null && fixedHeight != null) return paragraph
    ? <Canvas pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants"
      style={{ width: fixedWidth + 12, height: fixedHeight + 12, position: 'absolute', left: -6, top: -6 }}>
      {timing && base ? <TimedInk base={base} paragraph={paragraph} width={fixedWidth} height={fixedHeight + 12}
        y={6 + (fixedHeight - paragraph.getHeight()) / 2} timing={timing} />
        : <Paragraph paragraph={paragraph} x={6} y={6 + (fixedHeight - paragraph.getHeight()) / 2} width={fixedWidth} />}
    </Canvas> : null
  return <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants"
    onLayout={({ nativeEvent: { layout } }) => { setBox(old => old.width === layout.width && old.height === layout.height ? old : { width: layout.width, height: layout.height }) }}
    style={{ alignSelf: 'stretch', paddingHorizontal: 6, paddingVertical: 6, minHeight: paragraph ? paragraph.getHeight() + 12 : undefined }}>
    <Text numberOfLines={maxLines || undefined} style={{ color, fontFamily: appearance.family,
      fontWeight: String(textWeight) as TextStyle['fontWeight'], fontSize: font, lineHeight, textAlign: align,
      includeFontPadding: false, opacity: paragraph ? 0 : 1 }}>{text}</Text>
    {paragraph && <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Paragraph paragraph={paragraph} x={6} y={Math.max(0, (box.height - paragraph.getHeight()) / 2)} width={width} />
    </Canvas>}
  </View>
})

export default memo(function LyricInk(props: ComponentProps<typeof BaseLyricInk>) {
  if (NativeDepthText && !props.timing) return <NativeStaticInk {...props} />
  return props.timing ? AnimatedNativeInk && props.width != null && props.height != null && props.maxLines === 1
    ? <NativeTimedInk {...props} timing={props.timing} /> : <BaseLyricInk {...props} />
    : <OptionalLyricInk {...props} fallback={<BaseLyricInk {...props} />} />
})

function NativeStaticInk({ text, font, lineHeight, color, selected, appearance, align = 'center', maxLines = 0, width, height, colors, weight }: ComponentProps<typeof BaseLyricInk>) {
  const ready = useSceneEffectsReady(), stops = selected && ready ? lyricSegmentStops(appearance.gradientStops, colors, appearance.colors) : [color, color]
  const inkColors = useMemo(() => stops.map(value => processColor(value) as number), [stops])
  const layer = NativeDepthText && <NativeDepthText key={`${appearance.family}:${appearance.fontRevision}`} pointerEvents="none" accessible={false} text={text} fontSize={font * appearance.fontScale} lineHeight={lineHeight * appearance.fontScale}
    textAlign={align} fontFamily={appearance.family} fontWeight={appearance.art ? 400 : weight ?? (selected ? 700 : 400)} textColor={color} blurRadius={0}
    ink={selected} inkProgress={1} inkColors={inkColors} inkBaseColor={color} inkGlow={ready && selected && appearance.glow} style={StyleSheet.absoluteFill} />
  if (width != null && height != null) return <View pointerEvents="none" style={{ position: 'absolute', left: -6, top: -6, width: width + 12, height: height + 12 }}>{layer}</View>
  return <View pointerEvents="none" style={{ alignSelf: 'stretch', paddingVertical: 6 }}><Text numberOfLines={maxLines || undefined} style={{ fontFamily: appearance.family, fontSize: font, lineHeight, textAlign: align, fontWeight: String(appearance.art ? 400 : weight ?? (selected ? 700 : 400)) as TextStyle['fontWeight'], includeFontPadding: false, opacity: 0 }}>{text}</Text>{layer}</View>
}
