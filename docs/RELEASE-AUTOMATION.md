# Android release automation

The Android verification workflow runs the source checks on a GitHub-hosted Linux runner. Its manual build option compiles an unsigned ARM64 APK and attaches it with a checksum for diagnosis.

Start the Android signed release workflow manually from `main` in this repository. Enter the existing `v<version>-<versionCode>` tag in **Release tag**. The workflow validates the tag against the clean `main` history and builds the tagged application sources using the current signing and validation script. It uses the existing `LX_SIGNING_*` secrets on a GitHub-hosted Linux runner. Access to signing can be controlled through the `lx-android-signing` environment. [Build instructions](../README.md)

If a Release already exists, enter its GitHub Release ID in **Draft id**. Before building, the workflow checks the Release and verifies the public signing certificate attachment. The signing step decodes the existing keystore into a restricted temporary file and removes it when the step exits. The signing script checks the public certificate before building and the APK signer, package name, ABI, minimum Android version and ZIP alignment afterward. The workflow then attaches the verified ARM64 APK and checksum file. [Official signing certificate](signing/README.md)

Select **Publish** when dispatching the workflow to publish or update the Release automatically. The workflow checks that the Release contains a single ARM64 APK and preserves its prerelease setting. Dispatch with **Publish** cleared to stage a draft for installation and upgrade tests.

Select **Online plugins** for a build with the Gitee signed catalogue. The workflow uses the `LX_PLUGIN_PUBLIC_KEY` GitHub variable or secret and the `LX_PLUGIN_WRAP_KEY` secret from the approved public-build configuration. It verifies the catalogue signature before compilation. The APK can sample the Gitee source and GitHub mirror, then tries the alternate address if the first transfer fails. File sizes, SHA-256 and plugin signatures are validated before installation.
