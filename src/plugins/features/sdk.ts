// Explicit SDK bindings keep React, audio, clocks, state and native ownership in the host.
// A static require in each branch also lets Metro omit private renderer implementations.
let nativeUI: unknown
let skiaUI: unknown
export function hostModule(name: string): any {
  switch (name) {
    case 'react': return require('react')
    case 'react/jsx-runtime': return require('react/jsx-runtime')
    case 'react-native': {
      if (!nativeUI) {
        const native = require('react-native')
        nativeUI = new Proxy(native, { get(target, key) {
          if (key === 'NativeModules') return { TrackPlayerModule: { setLxSpatial: target.NativeModules.TrackPlayerModule?.setLxSpatial } }
          if (key === 'UIManager' || key === 'requireNativeComponent' || key === 'NativeEventEmitter') throw new Error('Use LX plugin SDK native capabilities')
          return target[key]
        } })
      }
      return nativeUI
    }
    case 'react-native-reanimated': return require('react-native-reanimated')
    case 'react-native-svg': return require('react-native-svg')
    case '@shopify/react-native-skia': return skiaUI ??= { ...require('@shopify/react-native-skia'), __esModule: true, Canvas: require('./DeferredCanvas').default }
    case '@/components/common/Image': return require('@/components/common/Image')
    case '@/components/common/PlayerGlyph': return require('@/components/common/PlayerGlyph')
    case '@/components/common/useInterfaceMotion': return require('@/components/common/useInterfaceMotion')
    case '@/components/common/GLShader/GLShaderView': return require('@/components/common/GLShader/GLShaderView')
    case '@/components/echo/useAudioSpectrum': return require('@/components/echo/useAudioSpectrum')
    case '@/components/player/PlayerPlaylist': return require('@/components/player/PlayerPlaylist')
    case '@/core/common': return require('@/core/common')
    case '@/core/lyric': return require('@/core/lyric')
    case '@/core/player/player': return require('@/core/player/player')
    case '@/core/player/playInfo': return require('@/core/player/playInfo')
    case '@/plugins/lyric': return require('@/plugins/lyric')
    case '@/plugins/miniplayer/playback': return require('@/plugins/miniplayer/playback')
    case '@/plugins/player/equalizer': return require('@/plugins/player/equalizer')
    case '@/plugins/player/equalizerResponse': return require('@/plugins/player/equalizerResponse')
    case '@/plugins/features': return require('./index')
    case '@/plugins/features/PluginSlot': return require('./PluginSlot')
    case '@/plugins/features/views': return require('./views')
    case '@/screens/Home/Auralis/Primitives': return require('@/screens/Home/Auralis/Primitives')
    case '@/screens/Home/Auralis/RecordArtwork': return require('@/screens/Home/Auralis/RecordArtwork')
    case '@/screens/Home/Auralis/ThemeCenter': return require('@/screens/Home/Auralis/ThemeCenter')
    case '@/screens/Home/Auralis/OemEqualizer': return require('@/screens/Home/Auralis/OemEqualizer')
    case '@/screens/Home/Auralis/equalizerPresets': return require('@/screens/Home/Auralis/equalizerPresets')
    case '@/screens/Home/Auralis/circularWall': return require('@/screens/Home/Auralis/circularWall')
    case '@/screens/PlayDetail/AlbumAtmosphere': return require('@/screens/PlayDetail/AlbumAtmosphere')
    case '@/screens/PlayDetail/AppearanceControls': return require('@/screens/PlayDetail/AppearanceControls')
    case '@/screens/PlayDetail/DepthText': return require('@/screens/PlayDetail/DepthText')
    case '@/screens/PlayDetail/ExternalLyricEffect': return require('@/screens/PlayDetail/ExternalLyricEffect')
    case '@/screens/PlayDetail/LyricInk': return require('@/screens/PlayDetail/LyricInk')
    case '@/screens/PlayDetail/LyricGlyphLine': return require('@/screens/PlayDetail/LyricGlyphLine')
    case '@/screens/PlayDetail/LyricStylePicker': return require('@/screens/PlayDetail/LyricStylePicker')
    case '@/screens/PlayDetail/NativeSeekBar': return require('@/screens/PlayDetail/NativeSeekBar')
    case '@/screens/PlayDetail/immersiveEffects': return require('@/screens/PlayDetail/immersiveEffects')
    case '@/screens/PlayDetail/immersivePreviews': return require('@/screens/PlayDetail/immersivePreviews')
    case '@/screens/PlayDetail/lyricAppearance': return require('@/screens/PlayDetail/lyricAppearance')
    case '@/screens/PlayDetail/lyricScroll': return require('@/screens/PlayDetail/lyricScroll')
    case '@/screens/PlayDetail/lyricStyles': return require('@/screens/PlayDetail/lyricStyles')
    case '@/screens/PlayDetail/playbackAppearance': return require('@/screens/PlayDetail/playbackAppearance')
    case '@/screens/PlayDetail/lyricParticleField': return require('@/screens/PlayDetail/lyricParticleField')
    case '@/screens/PlayDetail/particleLyrics': return require('@/screens/PlayDetail/particleLyrics')
    case '@/screens/PlayDetail/useVisualRecovery': return require('@/screens/PlayDetail/useVisualRecovery')
    case '@/screens/PlayDetail/visualEffects': return require('@/screens/PlayDetail/visualEffects')
    case '@/store/player/hook': return require('@/store/player/hook')
    case '@/store/player/state': return require('@/store/player/state')
    case '@/store/setting/hook': return require('@/store/setting/hook')
    case '@/store/setting/state': return require('@/store/setting/state')
    case '@/theme/auralis': return require('@/theme/auralis')
    case '@/theme/musicTypography': return require('@/theme/musicTypography')
    case '@/utils/motion': return require('@/utils/motion')
    case '@/utils/tools': return require('@/utils/tools')
    case '@/utils/nativeModules/utils': return require('@/utils/nativeModules/utils')
    case '@/resources/auralis/freestyle.webp': return require('@/resources/auralis/freestyle.webp')
    case '@/resources/auralis/newest.webp': return require('@/resources/auralis/newest.webp')
    case '@/resources/auralis/playlists.webp': return require('@/resources/auralis/playlists.webp')
    case '@/resources/auralis/rankings.webp': return require('@/resources/auralis/rankings.webp')
    default: throw new Error('LX plugin SDK does not provide ' + name)
  }
}
