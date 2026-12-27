import { type ImageSourcePropType } from 'react-native'
import { pluginImage, externalPlugin } from '@/plugins/features'
import { resolveExternalEffect } from './immersiveEffects'

export const EFFECT_PREVIEWS = new Proxy({} as Record<string, ImageSourcePropType>, { get: (_, key: string | symbol) => {
  const effect = typeof key === 'string' ? resolveExternalEffect(key) : null
  if (!effect) return undefined
  const { engine, mode } = effect
  return pluginImage(externalPlugin(engine, mode), `previews/${engine}-${mode}.jpg`)
} })
export const FOLIA_BACKGROUND_PREVIEWS = new Proxy({} as Record<string, ImageSourcePropType>, { get: (_, key: string) =>
  pluginImage('visual.folia', `previews/folia-classic${key === 'common' ? '' : '-' + key}.jpg`),
})
