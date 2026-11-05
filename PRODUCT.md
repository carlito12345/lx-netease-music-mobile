# LX-N Music

<!-- impeccable:product-schema 1 -->

## Platform

android

## Product Purpose

Merge the latest `souvenp/lx-netease-music-mobile` changes into the user's
`carlito12345/lx-netease-music-mobile` fork, then reproduce the supplied Auralis PRO
2.7.0 interface and functional interactions using the LX-N playback infrastructure.

## Operating Context

The user specified **1440 × 1920 portrait** as the primary target on 2026-11-04.
The user's Android 11 VM at `192.168.1.18:10000` reports 181 dpi and font scale 1.0,
approximately 1273 × 1697 system dp. The user reported that the fixed-size UI was
too small there. This actual density is the primary acceptance configuration.
The app's comfort policy targets approximately 720 × 960 app dp in that window,
while preserving system font scaling and reflowing navigation/content for the
current window. System display settings and other apps are unaffected. The prior
320 dpi emulator, compact phones and landscape remain regression configurations.

## Capabilities and Constraints

Existing React Native 0.73 / React 18 application. Keep online music, playlists,
local and USB music, download management, WebDAV/OneDrive, lyrics, voice commands,
FFmpeg decoding, playback intents, and configurable visual effects working.
Reference features must connect to functioning implementations, with unavailable
network/account/hardware-dependent capabilities recorded explicitly.

## Brand Commitments

The application remains LX-N Music. The user explicitly requested replication of
Auralis UI **and functionality**, rather than a loosely inspired visual redesign.

On 2026-11-05 the user requested multiple **global themes** like the existing
曜金 theme, using QQ Music Car 3.16.0.2 (`12922269.apk`) and supplied screenshots.
The immersive player is a separate feature available in every theme. It may
inherit theme styling, but choosing a theme must not enable/disable immersion.

The user's 2026-11-05 recording corrects the immersive reference: a full-screen
lyric stage with compact song identity and clock, timed colored text and soft
ambient motion, with controls hidden at rest. The user explicitly requested
multiple immersive lyric styles. These styles are separate from global themes
and the preserved album/record/gallery player layouts.

The latest instruction restores the original secondary immersive lyric page,
replacing the interim kept-mounted overlay. Enter from the player and return with
exit or Back, preserving the audio queue and other settings. Automatic entry has its own
disabled-by-default switch and a configurable 1–30 second idle delay (15 seconds
by default). Both boot launch and playback on application launch default off.
Settings identifies this fork as `carlito`. Keep only the upstream local music
library, and carry the global themes and comfortable sizing through legacy routes,
menus, dialogs and advanced settings.

The user next prioritized the 曜音 PRO interactive visual effects: unified
visualization controls for Wave/Spectrum/Dots/Off, independent effect colors,
soft light and touch feedback. They explicitly retired the old classic player
layouts in favor of a new player compatible with these effects. Preserve the
playback engine and secondary immersive lyrics; do not require switching to the
old player to use effects. Continue testing on an isolated emulator only.
The subsequent instructions add short motion handoffs for page/player changes
and a seventh Ripple lyric style with centered real lyrics and soft liquid relief.
The user rejected the artificial circle prototype, then supplied React Bits
Liquid Chrome, Gradient Waves, Sliced Waves, Molten Metal and Ripple Grid.
Keep these as five switchable background materials inside one Ripple style.
Remember the material independently of the lyric style, theme and playing track.
Reveal the immersive-lyric Back button with the menu. The clock opens the menu and
transport. Android's system edge gesture and Back key return to the normal player.
Keep the 1–30 second automatic-entry setting. While playing, a foreground service
keeps the lyric entry available from the background and can wake it with overlay
permission. The native lyric styles, Mineradio presets and Folia visualizers remain
separately selectable. Ripple has independent beat and touch response strength.

## Evidence on Hand

- Reference: `/homes/linecode/codex-cache/workspace/files/上传中转/Auralis-PRO-2.7.0-本地解锁测试版-v2.apk`.
- The previous upload script identifies the local
  `Auralis-PRO-2.7.0-local-test.apk` as that file's upload source.
- The installed reference package is `com.kugou.android`; its implementation
  namespace is `com.auralis.player`.
- Original fork head: `5eeb533`; upstream target: `073ab03` (1.8.87).
- Working branch: `codex/upstream-auralis-ui`.

## Product Principles

- Preserve both upstream fixes and the fork's existing capabilities.
- Derive the replacement UI from observed reference screens and interactions.
- Keep music playback and navigation usable in loading, empty, and error states.
- Verify native rendering and real playback actions on Android.
