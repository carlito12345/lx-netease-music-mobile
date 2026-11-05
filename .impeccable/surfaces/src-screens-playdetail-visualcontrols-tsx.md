---
primary_target: "src/screens/PlayDetail/VisualControls.tsx"
related_targets: ["src/screens/PlayDetail/Auralis.tsx", "src/screens/PlayDetail/PlayerVisualEffects.tsx"]
---

# Unified player visual effects

Mode: Experience for the reactive background; Operate for the control console.
Code-led extension of the approved global themes, using the user's five images
of 曜音 PRO as the explicit interaction reference. No new visual-world tournament.

THESIS: Choose Wave, Spectrum, Dots or Off and see the current playing audio react
immediately without leaving the new player. The user explicitly retired the old
classic player layouts; old saved layout choices migrate to the unified player.

OWN-WORLD: Current collection surface/text/accent/radius and Android typography.
Visual-effect palettes are separate settings and never recolor global navigation.

STORY: Open the permanent console action, select the visualization, adjust colors,
soft light and response, close or Back, continue playback. Lyrics is a real path
to the existing secondary lyric page and style selector, not another player manager.

FIRST VIEWPORT: Three console tabs, live preview and signal status, four mode
choices, then separate effect-color choices. Controls stay reachable by scrolling.

FORM: Native Android Modal, semantic radio/tab/switch controls, 48 dp minimums,
real Visualizer waveform/FFT from this player's positive audio session. UI-thread
SVG props interpolate samples; no React per-frame render and no random music.
Touch ripples observe completed taps without taking responder ownership; scrolling,
seek dragging and cover swipes retain their handlers. Paused/background/reduced
motion release capture and clear dynamic geometry. Permission failure stays honest.

FINISH: Bounded native tablet/phone/landscape/light/enlarged-font captures,
actual audio/permission/pause/touch checks, independent finish review and docs.
