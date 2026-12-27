import { memo, useMemo } from 'react'
import { processColor, StyleSheet, Text, View, type TextStyle } from 'react-native'
import Animated, { useAnimatedProps, useDerivedValue, type SharedValue } from 'react-native-reanimated'
import { NativeDepthText } from './DepthText'
import { lyricSegmentStops, type LyricAppearance } from './lyricAppearance'
import { useSceneEffectsReady } from '@/components/common/SceneEffects'

type Props = { text: string, font: number, lineHeight: number, color: string, selected: boolean, appearance: LyricAppearance, align?: 'left' | 'center', maxLines?: number, width?: number, height?: number, colors?: readonly [string, string], weight?: number, timing?: { clock: SharedValue<number>, start: number, end: number }, baseColor?: string }
const NativeInk = Animated.createAnimatedComponent(NativeDepthText!)
const StaticNativeInk = NativeDepthText!

function TimedInk(props: Props & { timing: NonNullable<Props['timing']> }) {
  const { timing, appearance } = props
  const progress = useDerivedValue(() => Math.max(0, Math.min(1, (timing.clock.get() - timing.start) / Math.max(1, timing.end - timing.start))), [timing.clock, timing.start, timing.end])
  const animatedProps = useAnimatedProps(() => ({ inkProgress: progress.get() }))
  const colors = useMemo(() => lyricSegmentStops(appearance.gradientStops, props.colors, appearance.colors).map(value => processColor(value) as number), [appearance.gradientStops, props.colors, appearance.colors])
  return <NativeInk key={`${appearance.family}:${appearance.fontRevision}`} text={props.text} fontSize={props.font * appearance.fontScale} lineHeight={props.lineHeight * appearance.fontScale}
    fontFamily={appearance.family} fontWeight={appearance.art ? 400 : props.weight ?? 700} textAlign={props.align ?? 'left'} textColor={props.color} blurRadius={0}
    ink inkColors={colors} inkBaseColor={props.baseColor ?? props.color} inkGlow={appearance.glow} animatedProps={animatedProps}
    pointerEvents="none" accessible={false} style={{ width: (props.width ?? 0) + 12, height: (props.height ?? 0) + 12, position: 'absolute', left: -6, top: -6 }} />
}
function StaticInk({ text, font, lineHeight, color, selected, appearance, align = 'center', maxLines = 0, width, height, colors, weight }: Props) {
  const ready = useSceneEffectsReady()
  const inkColors = useMemo(() => (selected && ready ? lyricSegmentStops(appearance.gradientStops, colors, appearance.colors) : [color, color]).map(value => processColor(value) as number), [selected, ready, appearance.gradientStops, colors, appearance.colors, color])
  const textWeight = appearance.art ? 400 : weight ?? (selected ? 700 : 400)
  const ink = <StaticNativeInk key={`${appearance.family}:${appearance.fontRevision}`} text={text} fontSize={font * appearance.fontScale} lineHeight={lineHeight * appearance.fontScale}
    fontFamily={appearance.family} fontWeight={textWeight} textAlign={align} textColor={color} blurRadius={0} ink={selected} inkProgress={1} inkColors={inkColors} inkBaseColor={color} inkGlow={ready && selected && appearance.glow}
    pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill} />
  if (width != null && height != null) return <View pointerEvents="none" style={{ width: width + 12, height: height + 12, position: 'absolute', left: -6, top: -6 }}>{ink}</View>
  return <View pointerEvents="none" style={{ alignSelf: 'stretch', paddingVertical: 6 }}><Text numberOfLines={maxLines || undefined} style={{ fontFamily: appearance.family, fontSize: font, lineHeight, textAlign: align, fontWeight: String(textWeight) as TextStyle['fontWeight'], includeFontPadding: false, opacity: 0 }}>{text}</Text>{ink}</View>
}
export default memo(function LyricInk(props: Props) { return props.timing && props.width != null && props.height != null ? <TimedInk {...props} timing={props.timing} /> : <StaticInk {...props} /> })
