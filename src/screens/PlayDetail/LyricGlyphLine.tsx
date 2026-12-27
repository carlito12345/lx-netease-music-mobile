import { memo, useMemo } from 'react'
import { Canvas, Paragraph } from '@shopify/react-native-skia'
import { Text, View } from 'react-native'
import { lyricParagraph } from './lyricParticleField'
import type { LyricAppearance } from './lyricAppearance'
import { useSceneEffectsReady } from '@/components/common/SceneEffects'

// The same shaped glyphs remain on screen after their particles converge.
export default memo(function LyricGlyphLine({ text, width, height, fontSize, highlighted, color, appearance }: {
  text: string, width: number, height: number, fontSize: number, highlighted: boolean, color: string, appearance: LyricAppearance,
}) {
  const ready = useSceneEffectsReady()
  const paragraph = useMemo(() => ready && appearance.canvasReady ? lyricParagraph(text, width, fontSize, highlighted, color, {
    family: appearance.family, manager: appearance.manager, colors: highlighted ? appearance.colors : undefined,
    weight: appearance.art ? 400 : undefined, glow: appearance.glow, focusScale: appearance.focus ? appearance.focusScale : 1,
  }) : null, [ready, text, width, fontSize, highlighted, color, appearance])
  // The UI-thread recorder can still hold the previous paragraph after a React update.
  // Let the shared native object be collected after all render references are released.
  if (!paragraph) return <View style={{ width, height, justifyContent: 'center' }}><Text allowFontScaling={false} numberOfLines={2}
    style={{ color, fontFamily: appearance.family, fontSize: fontSize * (highlighted && appearance.focus ? appearance.focusScale : 1),
      fontWeight: appearance.art ? '400' : highlighted ? '700' : '400', lineHeight: fontSize * 24 / 18, textAlign: 'center', includeFontPadding: false }}>{text}</Text></View>
  return <Canvas pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={{ width, height }}>
    <Paragraph paragraph={paragraph} x={0} y={(height - paragraph.getHeight()) / 2} width={width} />
  </Canvas>
})
