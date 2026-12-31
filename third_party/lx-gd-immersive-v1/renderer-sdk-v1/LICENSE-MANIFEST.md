# Renderer SDK V1 sources and licensing

The existing canvas and paint/gradient code comes from LX Music commit `02729564cc444a2eab1468a5d3f96b9cf267e786`, path `android/app/src/main/java/com/lxnetease/music/mobile/lyric/ImmersiveLyricCanvas.kt`. This extraction preserves the repository's applicable Apache-2.0 terms, MIT grant for independently owned existing maintainer code, and attribution. See LICENSE, LICENSE-MIT and NOTICE.

The font adapter, typed lyric input and theme mapping are integration changes to the canvas. The shared source set carries no plugin artwork, downloaded fonts, Folia or Mineradio renderers, third-party shader assets or bundled media.
