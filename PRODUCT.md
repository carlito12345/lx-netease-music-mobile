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
Physical pixel dimensions do not establish device density; verification uses an
Android emulator at 320 dpi (720 × 960 dp), plus compact and landscape layouts.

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
