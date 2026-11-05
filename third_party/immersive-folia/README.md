# Folia renderer for LX-N

This adapter builds the 17 built-in Folia visualizers and their 6 backgrounds from the pinned [Folia Android source](https://github.com/carlito12345/folia-android/tree/f093d04a5a6ab2d126fc4b0eb611f1819af40144). It uses LX-N for playback, lyrics, artwork and audio analysis. `tools/vendor.mjs` materializes the rendering graph from the checkout and records adapted files in `UPSTREAM.json`.

With Node 24 and pnpm, run these commands from this directory after checking out the pinned Folia revision into a separate directory.

```sh
pnpm install --frozen-lockfile
pnpm run vendor /path/to/folia-android
pnpm run build
```

The build writes the local WebView assets to `android/app/src/main/assets/immersive/effects/folia`. `LICENSE` and `NOTICE.txt` cover the Folia renderer. The packaged dependency notices are generated from the locked modules.

`public/legacy-dom.js` is copied with the build and loads before the renderer. It supplies the DOM and canvas operations used by the scenes on older Android WebViews.
