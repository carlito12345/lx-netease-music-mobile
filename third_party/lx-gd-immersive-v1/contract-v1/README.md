# LX → GD immersive output V1

The shared AIDL directory is the wire source for both Android apps. Preserve method order. V1 uses Android framework Bundles only, with the exact keys below. Verify the peer's installed package and current signer before binding on GD, and verify the Binder caller's UID package and current signer on every LX transact. Target package com.lxmusic.car, exported component class com.lxnetease.music.mobile.immersive.ImmersiveOutputService, GD package com.geely.desktop. Use the attestations in the separate identity receipts. Shared UID or same package name alone grants no access. No new trust for debug variants.

## Capabilities

`getProtocolVersion` returns 1. `getCapabilities` returns `lyrics`, `artwork`, `spectrum` as Boolean. Lyrics is the first jointly supported capability. Return false for artwork or spectrum when the provider lacks an approved source. Connection is read-only and has no playback controls.

## Snapshot

Every callback and `getSnapshot` returns the same complete small Bundle.

| Key | Type | Meaning |
| --- | --- | --- |
| protocolVersion | int | 1 |
| sessionGeneration | long | Strictly positive generation, increments within a live Binder service when a session stream resets. A replacement Binder owns a new stream. |
| sequence | long | Positive and strictly increasing within generation for new snapshots, and reused on repeated reads of that snapshot |
| trackRevision, seekRevision, appearanceRevision, lyricsRevision, artworkRevision | long | Nonnegative revisions scoped to generation. Zero lyrics or artwork revision means unavailable at this snapshot. Increment seekRevision on same-track discontinuity, including backward seek. |
| trackId, title, artist, album | String | Stable opaque track identity and metadata. Each bounded to 512 UTF-16 units. Empty strings allowed. |
| mediaAvailable, playing | Boolean | Actual source state. |
| positionMs, durationMs, anchorElapsedRealtimeMs | long | Nonnegative position and duration in ms, duration 0 if unknown. Anchor uses Android SystemClock.elapsedRealtime at source sampling. |
| rate | Float | Actual playback speed, finite, in [0,8]. |
| effectId | String | Optional effect hint, at most 64 UTF-16 units. Unknown or missing uses GD default. |
| appearance | Bundle | Optional theme subset `color`, `highlightColor` ARGB ints, `showTranslation` Boolean, `colors` int[] of at most 8 entries, `effect` String equal to solid, per-line or per-word. Omitted values use the local preset. |
| spectrum | FloatArray | Optional maximum 32 finite normalized bands, samples at most 15 Hz, only when provided by an existing LX visualizer. No PCM. |

Subscribe first and then read the current snapshot. Retain the highest generation and then sequence. Never sort by position. Use a local connection epoch to reject any callbacks and page responses from a prior bind. Compute local display position from the source anchor plus elapsed time × rate while playing. Paused playback freezes at source position. Never use receipt time as source anchor. Display frames do not use Binder. Seek or new track resets interpolation.

## Lyrics pages

Get pages only when `sessionGeneration`, `trackRevision` or `lyricsRevision` changes. Offsets count rows. The response always echoes these three long keys and `start` (int), includes `status` (string, one of ok, stale, unavailable), `nextOffset` (int), `complete` (Boolean), and `rows` (ArrayList of Bundle when status is ok). Successful empty finish is valid. Caller requests up to 16 rows. Provider may send fewer. Each page must serialize to at most 48 KiB. The bounded V1 representation allows up to 2,048 rows per revision. If the representation would exceed its limits, report unavailable so GD can use its existing fallback. Return stale for any mismatch of the current revision keys. A consumer discards stale pages or work from a closed connection.

Each row contains `startMs` and `endMs` long, `text` and `translation` String bounded to 512 UTF-16 units each, and optional `wordStartOffsets`, `wordEndOffsets` int[] and `wordStartMs`, `wordEndMs` long[]. Four same-length arrays of at most 128 entries encode source words, or all arrays are omitted for a line-only lyric. Offsets are half-open UTF-16 offsets into text and may not split a surrogate pair. Word timestamps are absolute UTC-free media milliseconds. Include no URLs, credentials, session tokens, or source data beyond a live player snapshot and its approved lyrics/appearance.

## Artwork

The nullable return from `openArtwork` is a read-only FD to already available, authorized cover bytes if capability is true and all revisions match. Limit to 2 MiB. Return null if absent or stale. Caller closes the FD. No artwork fetching or permission grants across apps in this protocol.

## Lifecycle and replay

Duplicate listener registration is idempotent. Remove dead listeners using RemoteCallbackList. GD requests the feed only while an applicable wallpaper is visible and closes it on hide or disposal. Invalidate the previous session on disconnect, death, or rejected identity. Verify 10,000 ms at a 250 ms source-to-client delay yields 10,250 ms at rate 1, then a newer backward seek and a replayed old callback. Verify pause, change track, translation, Unicode word offsets, payload bounds, identity rejection, and death/rebind without a second player. Check both APK certificates before any on-device test.
