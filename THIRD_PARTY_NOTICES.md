# Third-party sources and license notices

This inventory records the provenance actually documented in the existing repository. Original notices remain in their original locations. Additional verification may be required before distribution.

| Component / reference | Source | Recorded license / notice |
| --- | --- | --- |
| LX Music Mobile | [lyswhut/lx-music-mobile](https://github.com/lyswhut/lx-music-mobile) | Apache-2.0; the original [LICENSE](LICENSE) is preserved |
| LX-N Music | [souvenp/lx-netease-music-mobile](https://github.com/souvenp/lx-netease-music-mobile) | Apache-2.0 at the upstream repository. Preserve notices for individual components. |
| LX/GD immersive renderer 1.0.0 | LX Music Canvas and gradient code from commit `02729564cc444a2eab1468a5d3f96b9cf267e786` | Existing Apache-2.0 terms, MIT grants for covered original contributions, and [renderer attribution](third_party/lx-gd-immersive-v1/renderer-sdk-v1/LICENSE-MANIFEST.md) |
| ikun-music-mobile | [ikunshare/ikun-music-mobile](https://github.com/ikunshare/ikun-music-mobile) | Upstream named in original README; verify exact component license and notices |
| Mineradio Android | [carlito12345/Mineradio-Android](https://github.com/carlito12345/Mineradio-Android) | Renderer provenance in original README; dependency notices in corresponding assets |
| Folia Android | [carlito12345/folia-android](https://github.com/carlito12345/folia-android), [Timingyyds/folia-android pinned source](https://github.com/Timingyyds/folia-android/tree/df760673b5cd35f402f38ca44b8c36c82e330098) | Existing AGPL-3.0 package metadata and [Folia LICENSE](third_party/immersive-folia/LICENSE), vendored source, separate dependency notices |
| NewPipeExtractor v0.27.1 | [TeamNewPipe/NewPipeExtractor](https://github.com/TeamNewPipe/NewPipeExtractor/tree/v0.27.1) | [GPL-3.0](android/app/src/main/assets/licenses/NewPipeExtractor-GPL-3.0.txt), [NOTICE](android/app/src/main/assets/licenses/NewPipeExtractor-NOTICE.txt) |
| Jellyfin Media3 FFmpeg decoder 1.8.0+1 | [Tagged source](https://github.com/jellyfin/jellyfin-androidx-media/tree/v1.8.0%2B1), [Maven Central artifact](https://central.sonatype.com/artifact/org.jellyfin.media3/media3-ffmpeg-decoder/1.8.0%2B1) | GPL-3.0 per Maven metadata. The Android build adds this AAR in `patchTrackPlayerFfmpeg.js`. See the [packaged notice](android/app/src/main/assets/licenses/Jellyfin-Media3-FFmpeg-NOTICE.txt). |
| PureTone plugin reference | [xhd2005/puretone](https://github.com/xhd2005/puretone), original docs also reference [xhd2005/melune-plugins](https://github.com/xhd2005/melune-plugins) | [Existing MIT notice for Hayden Xue](docs/licenses/puretone-plugin-MIT.txt); do not assume other components share this license |
| YeMotion Glass | Author attribution and license text retained; precise repository not yet confirmed | [Existing MIT notice](docs/licenses/yemotion-glass-MIT.txt) |
| Three.js and Folia transitive dependencies | Original asset notices and [Folia dependency inventory](third_party/immersive-folia/dependency-licenses/sources.json) | Preserve existing notices; check exact dependency versions against lockfile |
| Other npm, Maven, native, fonts, image and media assets | Lockfiles, Gradle dependencies, original asset directories | Retain all applicable notices and verify redistribution rights before publishing |

No source license permits redistribution of third-party music or other copyrighted content by itself. Each upstream component retains its applicable license. The [repository license scope](README.md#项目来源与许可) identifies the treatment of previously MIT-licensed contributions and separately marked future original materials. Assess corresponding source, notices and compatibility before any actual repository or binary release.
