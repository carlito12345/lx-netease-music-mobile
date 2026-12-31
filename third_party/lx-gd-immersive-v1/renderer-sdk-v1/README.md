# LX and GD shared immersive renderer 1.0.0

Canonical Android Kotlin source directory `src/main/java`. Both local candidates reference this directory as an Android main source set. The package is `com.carlito.lx.immersive.render`. Keep this SDK directory and the sibling `contract-v1` together. SHA256SUMS.txt pins this snapshot.

- Create one `ImmersiveLyricCanvas` per visible display. LX supplies its existing React font resolver through the optional constructor callback. GD can use the Android system font default.
- Supply typed `Line` and `Word` values to `setLines`. A line's time and end and each word's start and end are media milliseconds. The word offsets are UTF-16. A line without word timing uses a single timed fill.
- `configureProjection(LyricRenderTheme)` maps the shared solid, per-line and per-word modes to the existing Canvas renderer and gradient shaders. Legacy LX callers can continue to use `configure(JSONObject)` and the existing JSON lyric input.
- GD calculates the current media position from the Binder elapsed-realtime anchor and calls `setClock`. The canvas owns the local Choreographer loop. Hide it with `setForeground(false)` and detach or discard the view when its display closes. The host supplies display state.
- Full-scene plugins continue through their host integration. Follow the existing license notices and the provenance inventory for this source set.
