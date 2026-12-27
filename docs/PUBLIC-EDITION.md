# Public edition migration and verification

- Normal startup is independent of any developer-hosted activation or licensing service. Third-party platform access is unchanged.
- The old NAS-managed source is retired on upgrade. Its record is kept in storage for backups and omitted from playback source choices. Choose a lawful source using the local-file or URL import dialog. Verify the provenance of an integrated public script before bundling it.
- Private signer materials, original private server, release workflows, signed encrypted plugin catalogue and opaque plugin packages are not included. Their generic plugin import and verification remain; builder may configure their own matching trust and explicit HTTPS catalogue. No fake grants.
- Optional services can be configured in src/config/publicServices.js. Original service data and servers were not modified. Use a separate test device or existing signing identity as appropriate; changing application ID or signing identity is still a release-owner choice.
- Existing source-only tests and app code remain, but the candidate needs an actual clean Android build, direct-launch test offline, local-file playback test, user-imported public source test using authorized content, and upgrade/signing verification before release.

## Android installs and upgrades

A signed release targets package `com.lxmusic.car` and uses version code `72081`. The Online Upgrade entry opens [project Releases](https://github.com/carlito12345/lx-netease-music-mobile/releases) so users can choose an APK and install it manually. The installed `72080` builds use their original update service, which selects a manifest by Android version and ABI.

- For a new installation, choose the `arm64-v8a` or `x86_64` APK that matches the device. Check its SHA-256 against `SHA256SUMS.txt` and verify the [official certificate](signing/README.md).
- For an upgrade from `72080`, export a backup of playlists and settings. Confirm that the installed and new APKs have the same package and signer and that the new version code is higher. Install the APK over the existing app to retain its data.
- Verify an offline launch and in-place upgrade for Android 9 (API 28) on `arm64-v8a`, Android 10 or later on `arm64-v8a`, and Android 10 or later on `x86_64`. Confirm stored playlists, local media, preferences, and supported account sign-ins on the upgraded installations.

Maintainers can build both APKs by running `LX_ARCHITECTURES=arm64-v8a,x86_64 bash scripts/android/build-open-release.sh` inside the existing release signing environment. The script checks APK metadata, ZIP alignment and the APK signer fingerprint, then computes the artifact SHA-256 values. Check native ELF alignment and real device behavior on the resulting APKs.
