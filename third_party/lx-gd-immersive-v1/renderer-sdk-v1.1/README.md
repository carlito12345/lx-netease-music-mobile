# LX and GD immersive renderer SDK 1.1.0

Compile this source directory alongside the frozen renderer SDK 1.0.0. It adds the native layout preset and animated theme background. Both hosts use the same lyric canvas from SDK 1.0.0. LX and GD supply their own viewport, lifecycle, and local artwork.

Binder still uses the original `contract-v1` AIDL. The snapshot may contain `wallpaperAppearance`, a Bundle with integer `version=1`. The entries are the same types and ranges that the GD stage-333 client reads.

| Entries | Type and supported values |
| --- | --- |
| `style` | String with `flow`, `depth`, `rhythm`, `ripple`, `focus`, `cosmos`, `sleeve`, or `pet` |
| `backgroundMode` | String with `theme` or `cover` |
| `background`, `raised`, `gold`, `text`, `muted` | ARGB integers. `muted` is optional. |
| `dark`, `focus`, `spring`, `motion` | Booleans |
| `alignment` | String with `auto`, `center`, `left`, or `right` |
| `fontRatio`, `spacing` | Doubles between 0.7 and 1.7, and between 1.1 and 2.0, respectively |
| `weight`, `fps` | Integers between 400 and 800, and between 10 and 30, respectively |

The existing `appearanceRevision` covers changes to this Bundle. Position, track, seek and lyric revisions keep their V1 meanings. A caller without the extension can use the original appearance. A client awaiting a valid block can use its own default layout.

The optional snapshot key `wallpaperFallbacks` is a String array. `external-scene` and `shader` indicate the common theme is used for a renderer hosted by LX. `local-cover` indicates optional artwork from the receiver's already available media, matched to the same LX track. `pet-artwork`, `font`, and `lyric-effects` identify LX-only visual assets or effects. Readers may ignore these entries. The LX service advertises the appearance extension in capabilities as `wallpaperAppearance=true`. It retains the V1 artwork capability and does not send audio, artwork URLs, font files, shader source, or scene files in this block.

See [file origins and licensing](LICENSE-MANIFEST.md) and [SHA-256 checksums](SHA256SUMS.txt).
