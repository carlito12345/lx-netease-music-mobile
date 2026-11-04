---
version: 1
slug: "src-screens-home-auralis-index-tsx"
primary_target: "src/screens/Home/Auralis/index.tsx"
related_targets: ["src/screens/PlayDetail/Auralis.tsx"]
---

# Auralis Android reproduction

Mode: Operate. Primary surface: native Android music browsing and playback.
Target: 1440 × 1920 portrait; verify at 320 dpi, compact portrait, landscape and enlarged text.

## Direction contract

THESIS: Reproduce the supplied Auralis PRO 2.7.0 interface and observed interactions on the LX-N playback and library infrastructure. The user assigned the reference; this is a code-led reproduction, not an exploratory concept.

OWN-WORLD: Near-black blue background, slate surfaces, gold selected tabs, restrained rounded rectangles, generous native touch targets and a floating record player. System Chinese typography follows the supplied Android app.

STORY: Discover music, browse playlists or rankings, open a collection, play it, then use the same queue, favorites and library throughout the application.

FIRST VIEWPORT: Four top tabs; platform, search and power controls to the right. Four illustrated shortcuts above a three-column real playlist grid. A 382 dp record capsule floats at the lower left with title, artist, progress and play. Playback uses a large centered cover and five controls with a source strip below.

FORM: Assigned reference APK. Seed key: user-assigned-auralis-2.7.0. Source truth is captured under build/auralis-*.png; filenames alone do not establish capture validity.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

Native preview builds succeeded for arm64-v8a and x86_64. Captures cover the target tablet, compact phone, landscape, light/dark and enlarged text. The fresh finish review returned `fix`; its five findings were resolved across two bounded batches, followed by `ship` at the fix-list scope. DESIGN.md and .impeccable/design.json document the implementation. Actual feature evidence and remaining gaps, including Quark account sync, are recorded in docs/auralis-ui.md. Full functional parity is not established.
