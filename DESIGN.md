---
name: "LX-N Music — Auralis Android"
description: "The supplied Auralis PRO 2.7.0 interface reproduced on the native LX-N music library and player."
colors:
  dark-background: "#080d13"
  dark-surface: "#101925"
  dark-raised: "#162130"
  dark-border: "#273242"
  dark-text: "#f3f5f8"
  dark-muted: "#a0adbf"
  dark-gold: "#e8b94f"
  dark-on-gold: "#17130a"
  light-background: "#f5f6f8"
  light-surface: "#ffffff"
  light-raised: "#e9edf3"
  light-border: "#cdd5e0"
  light-text: "#19202b"
  light-muted: "#566479"
  light-gold: "#8b5f11"
  light-on-gold: "#ffffff"
  modal-scrim: "#000000b8"
  player-dark-material: "#434c507d"
  player-dark-outline: "#6b747b88"
  player-light-material: "#ffffffb8"
typography:
  headline-player:
    fontFamily: "sans-serif"
    fontSize: "29px"
    fontWeight: 700
  headline-player-compact:
    fontFamily: "sans-serif"
    fontSize: "23px"
    fontWeight: 700
  headline-section:
    fontFamily: "sans-serif"
    fontSize: "23px"
    fontWeight: 700
  title-card:
    fontFamily: "sans-serif"
    fontSize: "18px"
    fontWeight: 600
  title-mini:
    fontFamily: "sans-serif"
    fontSize: "19px"
    fontWeight: 700
  body:
    fontFamily: "sans-serif"
    fontSize: "18px"
    fontWeight: 400
  body-detail:
    fontFamily: "sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
  label-tab:
    fontFamily: "sans-serif"
    fontSize: "18px"
    fontWeight: 700
  label-chip:
    fontFamily: "sans-serif"
    fontSize: "16px"
    fontWeight: 400
  label-time:
    fontFamily: "sans-serif"
    fontSize: "14px"
    fontWeight: 400
    fontFeature: "tnum"
rounded:
  source-badge: "8px"
  song-cover: "10px"
  card: "12px"
  feature: "14px"
  action: "16px"
  navigation: "17px"
  sheet: "24px"
  player-circle: "28px"
  capsule: "50px"
spacing:
  tab-inset: "4.5px"
  control-gap: "8px"
  toolbar-gap: "13.5px"
  compact-grid-gap: "14px"
  compact-gutter: "16px"
  grid-gap: "18px"
  group-inset: "20px"
  sheet-inset: "22px"
  gutter: "22.5px"
  mini-clearance: "132px"
components:
  button-surface:
    backgroundColor: "{colors.dark-surface}"
    textColor: "{colors.dark-text}"
    rounded: "{rounded.action}"
    width: "54px"
    height: "54px"
  button-accent:
    backgroundColor: "{colors.dark-gold}"
    textColor: "{colors.dark-on-gold}"
    rounded: "{rounded.action}"
    width: "54px"
    height: "54px"
  navigation:
    backgroundColor: "{colors.dark-surface}"
    rounded: "{rounded.navigation}"
    padding: "{spacing.tab-inset}"
  navigation-selected:
    backgroundColor: "{colors.dark-gold}"
    textColor: "{colors.dark-on-gold}"
    typography: "{typography.label-tab}"
    rounded: "{rounded.card}"
    height: "48px"
  chip:
    backgroundColor: "{colors.dark-raised}"
    textColor: "{colors.dark-text}"
    typography: "{typography.label-chip}"
    rounded: "{rounded.sheet}"
    padding: "0px 18px"
    height: "48px"
  chip-selected:
    backgroundColor: "{colors.dark-gold}"
    textColor: "{colors.dark-on-gold}"
    typography: "{typography.label-chip}"
    rounded: "{rounded.sheet}"
    padding: "0px 18px"
    height: "48px"
  input:
    backgroundColor: "{colors.dark-raised}"
    textColor: "{colors.dark-text}"
    typography: "{typography.label-chip}"
    rounded: "{rounded.card}"
    padding: "{spacing.compact-gutter}"
    height: "100px"
  library-card:
    backgroundColor: "{colors.dark-surface}"
    textColor: "{colors.dark-text}"
    rounded: "{rounded.navigation}"
    padding: "{spacing.grid-gap}"
    height: "126px"
  sheet:
    backgroundColor: "{colors.dark-surface}"
    textColor: "{colors.dark-text}"
    rounded: "{rounded.sheet}"
    padding: "0px 22px"
    width: "600px"
  mini-player:
    backgroundColor: "{colors.dark-surface}"
    textColor: "{colors.dark-text}"
    rounded: "{rounded.capsule}"
    width: "382px"
    height: "94px"
---

# Design System: LX-N Music — Auralis Android

## Overview

**Creative North Star: "Auralis PRO 2.7.0 reference"**

The user assigned the supplied Android application as the visual and interaction authority. This system reproduces its near-black blue canvas, slate surfaces, gold selection, photographic shortcuts and floating record player while retaining the LX-N Music identity. It is a code-led reproduction with native screenshots as evidence; there is no generated concept image or newly invented aesthetic direction.

The interface is artwork-led, with compact metadata beneath large covers and rounded controls around generous touch areas. Dark and light schemes use the same hierarchy. Gold identifies selected navigation, active playback information and progress; music artwork provides most of the color variation.

**Key Characteristics:**

- Native Android system typography with Chinese labels and Material icons.
- Slate tonal layers, restrained borders and gold state cues.
- Square playlist covers, photographic shortcuts and a floating record capsule.
- Responsive native layouts for compact portrait, tablet portrait and landscape.
- Real provider, library and playback state, including visible empty and failure states.

This record was extracted from `src/theme/auralis.ts`, the Auralis Home components and `src/screens/PlayDetail/Auralis.tsx`. The direction contract is in `.impeccable/surfaces/src-screens-home-auralis-index-tsx.md`. Visual evidence inspected: `final-tablet.png`, `final-tablet-light.png`, `final-mine.png`, `final-phone-home.png`, `final-player.png`, `final-landscape-player.png`, `final-lyrics.png`, `lyric-add-lower-hit.png` and `lyric-queue-lower-hit.png` under `.impeccable/review/`. These are native Android emulator captures, not browser renderings. The final lyrics capture and UI bounds confirm the bottom controls clear the system area; taps near their lower edges opened the actual collection dialog and playback queue. The second finish verdict resolved all five listed fixes (search-row metadata, native light/dark navigation contrast, Mine photos, compact labels and lyrics bottom clearance), with a ship disposition limited to that fix list. It does not establish complete reference-function parity.

## Colors

The palette pairs warm gold state cues with blue-black or cool pale neutral surfaces. The frontmatter preserves the exact source values; light and dark roles are paired by their suffix.

The sidecar's eight-step OKLCH ramps are synthesized panel metadata at the source hue/chroma, not additional colors shipped by the app. Frontmatter colors remain normative.

### Primary

- **Dark Gold / Light Gold:** selected tabs, selected categories, progress, current lyric and active song information. Light Gold is a darker ochre so the accent remains legible against pale surfaces.
- **On Gold:** the companion foreground for filled selections; use the matching scheme rather than reusing ordinary text colors.

### Neutral

- **Background:** the full browsing canvas and system navigation-bar background.
- **Surface:** navigation container, icon actions, sheets, library cards and record capsule.
- **Raised:** selected list rows, category chips, inputs and pressed choice rows.
- **Border:** thin surface outlines, separators and inactive progress tracks.
- **Text / Muted:** primary titles and secondary metadata. Metadata remains visible in both themes.
- **Modal Scrim:** dark translucent overlay behind a centered sheet.
- **Player Material / Player Outline:** translucent transport controls over the artwork-derived playback background. The light material uses the light border role.

**The State Accent Rule.** Use gold for selection and playback state; keep ordinary metadata muted and ordinary titles in the scheme's text color.

`useAuralis()` resolves the theme. The Home shell also switches native status/navigation-bar icon contrast. This is a fixed reference palette with light, dark and system-follow appearance settings; it does not implement wallpaper-derived Dynamic Color.

## Typography

**Display and body face:** Android's default sans-serif with the system's Chinese glyph fallback. The Auralis components do not load a custom text font. MaterialIcons supplies icons, not text.

The hierarchy uses bold section headings and music titles with smaller, quieter source and artist information. The portable frontmatter writes logical units as `px`: layout values map to React Native dp, and font sizes map to React Native's scalable text units. They are not physical screenshot pixels. The primary capture target (1440 × 1920 physical pixels at 320 dpi) corresponds to 720 × 960 dp.

### Hierarchy

- **Headline player:** large track title; the compact variant applies below the player width breakpoint. It permits two lines.
- **Headline section:** section names such as “为你精选” and “我的音乐”. Settings group titles use the observed adjacent size of 24 sp.
- **Title card:** playlist title, single line with truncation. The floating player's title has its own slightly larger role.
- **Body:** choice rows and main setting labels. Detail text uses the smaller role; settings detail has a 21 sp line height.
- **Label:** bold navigation labels, regular category chips and tabular elapsed/total time.
- **Song rows:** wide rows use a 20 sp title and 16 sp artist; compact rows use 17 sp and 13 sp. Artist text falls back to “未知歌手”.
- **Lyrics:** the user setting controls size with an 18 sp minimum and a line height of at least 30 sp or 1.5 times the size. The active line is bold gold.

No fixed brand letter spacing or uppercase treatment is imposed. Preserve native font scaling. Titles and metadata use separate lines, so artist/source text must not be merged into the title to make a dense row fit.

## Layout

The main target is a native Android portrait tablet. Layout decisions use dp and measured width, not the physical screenshot resolution.

- **Browsing grid:** below 560 dp, two columns, compact gutter and compact grid gap; from 560 through 1079 dp, three columns with the regular gutter/gap; at 1080 dp and above, four columns. Covers remain square.
- **Home toolbar:** below 700 dp of available width, root tabs occupy a full row and tools wrap below. At wider widths, tabs and platform/search/power controls share a row. Available toolbar width subtracts the configured immersive margins. The assigned reference uses this top navigation on both device classes; do not describe it as an implemented Material navigation rail or bottom bar.
- **Feature shortcuts:** four across. Compact shortcuts are 80 dp tall, use 13 sp titles and permit two lines. Wider shortcuts use the reference proportion and larger labels.
- **Song rows:** the row's actual measured width selects the wide layout at 640 dp. The compact row retains cover, title, artist, favorite and overflow; index, source badge and secondary actions appear only when the row is wide.
- **Mine:** three photographic personal-library tiles, then two source/library tiles. Source tiles switch from vertical to horizontal content at 560 dp.
- **Floating player:** capped at 382 dp wide, otherwise window width minus 54 dp; anchored 27 dp from the left and 30 dp from the bottom. Browsing lists reserve the mini-clearance token. The capsule hides while the keyboard is open.
- **Sheets:** centered modal surface, width constrained to the viewport with a 600 dp maximum and 88% maximum height. Content scrolls and accepts keyboard taps.
- **Full player:** portrait stacks cover and controls; landscape places them side by side with a 40 dp gap. The control column is capped at 496 dp in portrait and 580 dp in landscape. Cover size responds to width and height, is clamped between 144 and 480 dp and respects configured full-screen margins. Below 500 dp, secondary transport targets are 48 dp and the main play target is 64 dp; otherwise these are 54 and 80 dp.
- **System areas:** Home accounts for the status bar and configured full-screen margin. Player layout measures its header/body and fetches the Android navigation bottom inset for immersive lyrics. Native system Back is retained. In the final tablet UI dump, collection and queue targets end at physical y = 1780, above the y = 1824 content boundary; taps at physical y = 1765 opened the corresponding real dialogs. This confirms the corrected lyrics layout on the captured emulator configuration, not every possible device inset.

## Elevation & Depth

Depth comes mainly from background/surface/raised tones, fine outlines, artwork shading and translucent player controls. Cards stay visually quiet. The floating player is the explicit elevated element: Android elevation 8, with cross-platform shadow color black, offset (0, 5), opacity 0.3 and radius 16. These native values are recorded in the sidecar; its CSS shadow is a panel-preview translation.

Photo shortcuts have a dark overlay; Mine photo tiles add a surface-colored horizontal gradient to protect labels. Playback can show the current cover as a background and uses a low teal ambient field when no cover exists. This ambient treatment belongs to the player, not to every browsing surface.

**The Floating Player Rule.** Preserve the record capsule's elevation and list clearance so it reads as persistent playback above scrolling content.

## Shapes

Square cover geometry is softened with the card radius. Feature images have their own slightly larger radius; action buttons use a rounded square; the navigation container and Mine cards share a broader curve. Sheets and category chips use the sheet radius. The mini-player is a long capsule with concentric circular record artwork and a circular play control.

Thin borders separate surfaces. The shared action uses a 1 dp border; selected categories use filled gold. Full-player secondary actions are circles, while the larger central play action is a rounded square. The selected navigation tab has the card radius inside the navigation container.

## Components

### Buttons

The shared Action is an icon-only native Pressable with an accessibility label and disabled state. Surface and accent variants use the paired colors in the frontmatter. Pressed opacity is 0.7 and disabled opacity is 0.4. Home toolbar actions suppress the border. Small row and card actions retain at least a 48 dp hit area.

There is no native hover styling. The sidecar contains isolated HTML/CSS translations for the design panel; its hover, active and keyboard-focus styles expose the previews' interaction without implying a web implementation in the app.

### Chips

Category chips use a raised surface, thin border and pill shape. Selection changes both fill and text to gold/on-gold and exposes the selected accessibility state. Sort tabs use a raised selection background, gold text and a short gold underline instead of the filled category-chip style.

### Cards / Containers

Playlist cards present provider artwork, an overlaid play count and a 48 dp circular play action, followed by a one-line title and provider label. Loading play actions show a spinner. Image failure/loading and absent list data do not require fabricated album covers.

Mine's first three tiles use photographs with protective shading, gold icons, titles and secondary text. Library/source tiles use the same bordered surface without photography. Settings groups use a larger rounded container and group inset.

The four bundled shortcut photographs are extracted reference APK assets, with exact archive paths and redistribution caveat in `src/resources/auralis/REFERENCE.md`. Playlist and track artwork comes from providers. `RecordArtwork.tsx` draws the no-cover record as native SVG; it is not a generated bitmap.

### Inputs / Fields

The playlist import field is a multiline native TextInput with raised fill, card radius, compact gutter padding, muted placeholder and a 100 dp minimum height. It keeps native text selection, keyboard behavior and font scaling. Source does not define a custom focus glow or a separate visual error variant.

### Navigation

Four top tabs are labeled “发现”, “歌单”, “排行榜” and “我的”. The selected tab has gold fill and on-gold text; inactive labels are muted. Secondary pages use a back action and title. “我的” substitutes settings for the platform selector. Each icon action carries a purpose-specific accessibility label.

Navigation connects to existing provider, library and player flows. The functional boundary record is `docs/auralis-ui.md`; Quark account synchronization is absent, and the existing WebDAV/LX sync must retain its actual name.

### Choice rows, sheets and settings

Choice rows are at least 64 dp high, with an optional detail line, hairline divider and trailing check or chevron. Pressed rows use the raised tone. Sheets close through their close button, outside scrim and native modal Back handling. They currently use React Native's built-in fade animation with no explicit reduce-motion branch.

Settings use native Android switches inside labeled Pressables. The gold thumb marks enabled state, while explanatory text remains muted. Confirmation and error messages belong to the connected existing actions rather than decorative demo controls.

### Floating record player

The capsule contains an 88 dp outlined record, title, artist/status, a 3 dp progress track and a 60 dp play action. Tapping the body opens the full player when a track exists; long press opens the queue. No-track state reads “未播放” and disables playback. Long status strings truncate visibly instead of displacing the play target.

### Full player and motion

The full player exposes cover/lyrics switching, progress seeking, favorite, previous, play/pause, next, playback mode, collection and queue actions. Swiping the cover changes tracks; long press opens playback settings. Lyric lines can seek to their timestamp. Current lyric autoscroll pauses during manual dragging and resumes after 3500 ms.

Optional vinyl rotation uses a 24000 ms linear cycle with the native animation driver. It runs only while playing, the app is active, vinyl style is selected, the cover page is visible and system Reduce Motion is off. It stops when any of those conditions changes. The lyrics autoscroll still requests animation and the sheet still requests a fade; system-wide reduced-motion coverage must not be claimed from the vinyl guard alone.

## Do's and Don'ts

### Do:

- **Do** retain LX-N Music identity while following the assigned Auralis reference.
- **Do** resolve paired light/dark roles through the theme and keep native system-bar icons legible.
- **Do** preserve artwork provenance and distinguish provider artwork from bundled reference assets.
- **Do** preserve scalable native text, labeled controls and actual measured-width adaptations.
- **Do** keep real loading, empty, disabled and failed-provider states visible.
- **Do** retain the record capsule's scrolling clearance and verify native system insets on changed player layouts.

### Don't:

- **Don't** replace the assigned reference with a new decorative theme or generated concept.
- **Don't** substitute placeholder song metadata for real title, artist and source fields.
- **Don't** treat physical screenshot pixels as React Native layout units.
- **Don't** add ornamental shadows to every card or spread the player's ambient background across ordinary lists.
- **Don't** label WebDAV/LX sync as Quark account sync or claim unverified service parity.
- **Don't** infer a full native accessibility or safe-area pass from a static design-panel preview.

