# Public edition changelog

## 1.8.87 (72084)

- The About page lets the acknowledgement text use its natural font height.
- Settings can scroll above the player in both the regular and simple layouts.

## 1.8.87 (72083)

- The extension center tests the GitHub and Gitee download routes and retries the other route when a download fails.
- Fonts download their original files from `wordshub/free-font`. The font list links to each source or its licence information.
- The About page links to the plugin mirror in this repository and thanks the Gitee collaborating developer.

## 1.8.87 (72082)

- Revised the About page with the installed build number and links for GitHub Releases, Gitee downloads, source, attribution, plugins, font repositories, feedback and voluntary support.
- The extension center distinguishes an unconfigured signed catalogue from a failed transfer. Requests for unavailable catalogue entries stay out of the retry queue.
- Plugin downloads can probe the original Gitee address and its GitHub mirror, then retry the alternate address while preserving signature and SHA-256 verification.
- GitHub Actions builds and publishes the ARM64 APK.

## 1.8.87 (72081) — open-source candidate

- Direct launch with no maintainer-operated device authorization.
- Retired developer-hosted music-source updates and private release defaults; user-controlled sources and normal account authorization remain.
- Independent, optional playlist metadata sharing.
- Explicit upstream and third-party attribution, public signing certificate, voluntary donation links.
- Private logs and deployment material omitted from the candidate. Pending clean Android Release build and runtime verification.
