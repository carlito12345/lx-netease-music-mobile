# Global themes and independent immersive player

Mode: Operate / Experience. Extend the shipped LX-N Auralis interface, targeting 1440 × 1920 portrait, compact phones and landscape. User confirmed global themes on 2026-11-05; immersion is an independent feature available with every theme, inheriting its materials and palette.

Latest user amendments supersede the historical exit-button contract below:
add the seventh 涟漪 style (1002686415.jpg), centered real lyrics with warm serif
text/lyric-derived defocused ghost text and a continuous softly shaded water field
from offscreen top/bottom sources. The user rejected the stroked-circle prototype;
use surface normals, diffuse shading and restrained refraction rather than rings.
The user added [Liquid Chrome](https://reactbits.dev/backgrounds/liquid-chrome) as
a reference for uneven flowing crests and reflections that bend with the water.
Then the user explicitly specified one style with switchable materials and added
[Gradient Waves](https://reactbits.dev/backgrounds/gradient-waves),
[Sliced Waves](https://reactbits.dev/backgrounds/sliced-waves),
[Molten Metal](https://reactbits.dev/backgrounds/molten-metal) and
[Ripple Grid](https://reactbits.dev/backgrounds/ripple-grid). The single Ripple
style has five native background choices under its revealed 背景素材 action.
The default 液态铬 retains the original red water composition. Each material has
an own palette; the existing follow-theme switch remains independent. Selecting a
material saves only that preference and preserves the song, timeline, and lyric layout.
Remove the
visible exit button from every immersive lyric style. Native Android edge Back
and the Back key must return to the unified player. Add brief reduced-motion-aware
handoffs between pages/player states; classic player layouts are retired. See the
current visual-controls surface brief and docs/player-visual-effects.md. Historical
six-style/R2 verdicts do not approve these new changes.

## Direction contract

THESIS: One library, independent global themes, player layouts and immersive lyric styles. Choosing a theme recolors app surfaces; entering immersive lyrics reveals a quiet lyric stage without changing the music or chosen theme.

OWN-WORLD: Preserve 曜金; add 硬核金属 (silver/graphite and lime), 青瓷 (teal ceramic), 冰川 (pale blue/ink), and 暮紫 (violet/lilac). Each has light and dark appearances, coordinated surfaces, text, borders, selection, mini-player and native chrome.

STORY: Open 装扮中心 to apply a global theme. The latest user amendment restores the original secondary 沉浸歌词 page, replacing the interim kept-mounted overlay. Enter manually from the player or after the optional 1–30-second idle period (default 15; automatic entry off). Independently choose 流光, 专辑写真, 律动歌词, 星空漫游, 景深双语 or 萌宠陪伴 in 沉浸歌词样式. A separate follow-theme switch chooses global colors or the style's own palette. The permanent exit or native Back returns to the player. Historical album/lyrics/record/gallery code is no longer exposed as a separate lyric management flow. All other settings and the queue remain preserved.

FIRST VIEWPORT: The corrected default 流光 stage has a small cover and compact song/artist at upper left, real HH:mm at upper right, and a tall left-aligned lyric column. The bold current row sits about 42–45% down the full screen; surrounding lines fade toward the ends. A colored prefix tracks real lyric timing and a diffuse lower color field drifts slowly. A permanent 48 dp exit remains at upper left with at least 72 dp stage-top clearance. There is no permanent toolbar or transport at rest: tapping identity/blank space reveals controls, clicking a lyric seeks, and controls hide after 4.5 seconds. 专辑写真 gives actual cover art a dedicated upper/landscape-side region with alpha-feathered edges; 律动歌词 centers large singing text with compact identity/clock at the bottom; 星空漫游 uses a night palette, restrained procedural stars and a central lyric field. Remove animations stops atmospheric drift and animated following; timing indication stays tied to playback. Real covers, time, lyrics, translation and queue are used.

FORM: User-assigned QQ Music Car 3.16.0.2 APK plus Screenrecorder-2026-11-04-16-16-57-827.mp4 and 1002686354/1002686353 screenshots. Seed key: user-assigned-qqcar-global-20261105. The new recording and explicit request for multiple lyric styles supersede the old always-visible player-frame interpretation. Code-led, no approved generated comp, no separate quality card; exact user evidence is the bar. No invented subscription or account features.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

Historical checkpoint: `themes-final-review.md` returned `ship` for the previous theme/player matrix. The user supplied contrary immersive-lyric evidence afterward; a fresh independent `lyrics-reference-review.md` returned `rebuild`. That old verdict does not approve the new lyric stage. This revision requires native confirmation of all six lyric styles, primary tablet/phone/landscape, enlarged type, controls, prefix progression/pause/seek and a fresh full review, then synchronized DESIGN.md/design.json. Existing generated theme rasters remain preserved with their provenance; no raster is needed for the procedural atmospheres, and the separately generated pet asset carries its full prompt provenance.

User amendment during implementation: the additional 1002686359–1002686362 references expand the family to SIX styles. Add 景深双语 with left-aligned large primary/translated text, defocused peripheral rows and bottom identity; add 萌宠陪伴 with an original transparent golden puppy/lavender alcove focal asset and centered live lyrics. 专辑写真 feathers the actual album image into its atmosphere. Existing real-queue coverflow remains a player style. `lyric-puppy.png` carries the exact built-in image_gen prompt in its sidecar and metadata. Final capture/review scope includes both added styles and actual bilingual/word-timed fixtures; no claim of generated translation or fake audio-reactive visuals.
