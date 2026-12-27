import { AlphaType, ColorType, Skia, TextAlign, TileMode, type SkSurface, type SkTypefaceFontProvider } from '@shopify/react-native-skia'
import { sampleLyricParticles, type ParticleRect } from './particleLyrics'
import type { LyricAppearance } from './lyricAppearance'

export type LyricInkStyle = {
  family?: string, manager?: SkTypefaceFontProvider, colors?: readonly string[], glow?: boolean,
  weight?: number, align?: 'center' | 'left', lineHeight?: number, maxLines?: number, focusScale?: number,
}

// One typography authority for both alpha sampling and the visible lyric row.
export function lyricParagraph(text: string, width: number, fontSize: number, highlighted: boolean, color: string, ink: LyricInkStyle = {}) {
  fontSize *= highlighted ? ink.focusScale ?? 1 : 1
  // Skia 1.12 reads own properties with asNumber/asArray; undefined is not omission.
  // Its native maxLines=0 already means unlimited.
  const paragraphStyle = { textAlign: ink.align === 'left' ? TextAlign.Left : TextAlign.Center,
    maxLines: ink.maxLines ?? 2, ellipsis: '…' }
  const builder = ink.manager ? Skia.ParagraphBuilder.Make(paragraphStyle, ink.manager) : Skia.ParagraphBuilder.Make(paragraphStyle)
  const colors = ink.colors
  const paint = highlighted && colors && colors.some(value => value !== colors[0]) ? Skia.Paint() : undefined
  if (paint && colors) paint.setShader(Skia.Shader.MakeLinearGradient({ x: 0, y: 0 }, { x: Math.max(1, width), y: 0 },
    colors.map(value => Skia.Color(value)), colors.map((_, index) => index / (colors.length - 1)), TileMode.Clamp))
  const halo = Skia.Color(colors?.[0] ?? color); halo[3] = .55
  builder.pushStyle({ color: Skia.Color(color), fontFamilies: [ink.family ?? 'sans-serif', 'LXSourceHanFallback', 'sans-serif'], fontSize,
    // Skia 1.12's native TextStyle parses halfLeading as a number despite its boolean TS type.
    // Share the native default leading instead of passing that incompatible optional field.
    heightMultiplier: ink.lineHeight ? ink.lineHeight / fontSize : 24 / 18,
    fontStyle: { weight: ink.weight ?? (highlighted ? 700 : 400) },
    shadows: highlighted && ink.glow ? [{ color: halo, offset: { x: 0, y: 0 }, blurRadius: 4 }] : [],
  }, paint).addText(text)
  const paragraph = builder.build()
  paragraph.layout(Math.max(1, width))
  return paragraph
}

export function lyricParticleField(lines: string[], rect: ParticleRect, rowHeight: number, fontSize: number, highlighted: number, appearance?: LyricAppearance) {
  const scale = Math.min(1, 640 / rect.width), width = Math.max(1, Math.ceil(rect.width * scale))
  const height = Math.max(1, Math.ceil(rect.height * scale))
  let surface: SkSurface | null = null
  try {
    surface = Skia.Surface.Make(width, height)
    if (!surface) return []
    const canvas = surface.getCanvas()
    canvas.clear(Skia.Color('transparent'))
    canvas.save()
    canvas.scale(width / rect.width, height / rect.height)
    lines.forEach((text, index) => {
      const paragraph = lyricParagraph(text, rect.width - 24, fontSize, index === highlighted, 'white', appearance && {
        family: appearance.family, manager: appearance.manager, weight: appearance.art ? 400 : undefined,
        focusScale: appearance.focus ? appearance.focusScale : 1,
      })
      try {
        paragraph.paint(canvas, 12, index * rowHeight + (rowHeight - paragraph.getHeight()) / 2)
      } finally { paragraph.dispose() }
    })
    canvas.restore()
    surface.flush()
    const image = surface.makeImageSnapshot()
    try {
      const pixels = image.readPixels(0, 0, { width, height, alphaType: AlphaType.Unpremul, colorType: ColorType.RGBA_8888 })
      return pixels ? sampleLyricParticles(pixels, width, height, rect, rowHeight * height / rect.height, highlighted) : []
    } finally { image.dispose() }
  } catch (error) { console.warn('[ParticleLyrics] glyph raster failed', error instanceof Error ? error.message : 'native raster error'); return [] }
  finally { surface?.dispose() }
}
