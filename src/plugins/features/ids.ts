// Each selectable function has its own package; shared playback and drawing stay in the host.
export function lyricPlugin(style: string, material = 'chrome') { return style === 'ripple' ? `lyrics.ripple.${material}` : `lyrics.${style}` }
export function externalPlugin(engine: string, mode: string) { return `visual.${engine}.${mode.replace(/_/g, '-')}` }
export function visualPlugin(mode: string) { return mode === 'off' ? undefined : `visual.${mode}` }
export function backgroundPlugin(mode: string) { return mode === 'aurora' || mode === 'metal' || mode === 'fluid' ? `background.${mode}` : undefined }
export function lyricFontPlugin(saved: string) {
  const name = saved.trim().replace(/^font\./, '')
  return /^[a-zA-Z0-9._-]+$/.test(name) ? `font.${name}` : ''
}
export const WALL_PLUGIN = 'visual.recommendation-wall'
export const EQ_PLUGIN = 'equalizer.graphic'
export const LYRIC_FUNCTIONS = { glow: 'lyrics.ink-glow', gradient: 'lyrics.ink-gradient', alternate: 'lyrics.depth-alternate', focus: 'lyrics.line-focus' } as const
export const RETIRED_PLUGIN_IDS = ['lyrics.stages', 'visual.player', 'visual.atmosphere', 'visual.mineradio', 'visual.folia', 'equalizer.studio', 'theme.classic'] as const
