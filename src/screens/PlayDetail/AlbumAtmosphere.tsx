import { useMemo } from 'react'
import { Image, StyleSheet, View } from 'react-native'
import GLShaderView from '@/components/common/GLShader/GLShaderView'
import { useAuralis } from '@/theme/auralis'
import { backgroundScrim, usePlaybackAppearance } from './playbackAppearance'
import { backgroundShader } from './auralisBackgroundShaders'
import { useSceneEffectsReady } from '@/components/common/SceneEffects'

export default function AlbumAtmosphere({ pic, active, reduced = false, background, palette }: {
  pic?: string | null, active: boolean, reduced?: boolean, background?: string, palette?: { background: string, text: string, muted: string, isDark: boolean },
}) {
  const theme = useAuralis(), c = palette ?? theme, a = usePlaybackAppearance()
  const ready = useSceneEffectsReady()
  const mode = background ?? a.background
  const opacity = useMemo(() => backgroundScrim(c), [c.background, c.text, c.muted])
  if (mode === 'theme') return null
  const shader = !a.low && (mode === 'aurora' || mode === 'metal' || mode === 'fluid') ? backgroundShader(mode) : null
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: c.background, overflow: 'hidden' }]}>
    {ready && (shader ? <GLShaderView key={mode} shaderSource={shader} artwork={pic ?? ''} animate={active && a.motion && !reduced}
      maxRenderWidth={a.width} maxFps={a.fps} style={StyleSheet.absoluteFill} />
      : pic ? <Image source={{ uri: pic, width: a.width, height: a.width }} resizeMethod="resize" resizeMode="cover" blurRadius={a.low ? 0 : 28} style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]} /> : null)}
    <View style={[StyleSheet.absoluteFill, { backgroundColor: c.background, opacity }]} />
  </View>
}
