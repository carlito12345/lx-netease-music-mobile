import { useEffect, useState } from 'react'
import { NativeModules } from 'react-native'

export function useBundledVisual(name: 'wallpaper' | 'slideshow', enabled: boolean) {
  const [source, setSource] = useState<{ html: string, baseUrl: string }>()
  useEffect(() => {
    if (!enabled) return
    let mounted = true
    const read = NativeModules.UtilsModule.readVisualHtml as (name: string) => Promise<string>
    void read(name).then(html => {
      if (mounted) setSource({ html, baseUrl: `file:///android_asset/${name}/` })
    }).catch((error: unknown) => {
      console.warn('Could not load bundled visual', name, error)
    })
    return () => { mounted = false }
  }, [enabled, name])
  return source
}
