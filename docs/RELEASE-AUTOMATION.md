# Android release automation

The Android verification workflow runs the source checks on a GitHub-hosted Linux runner. Its manual unsigned build option compiles both Release variants and retains the APKs and checksums as workflow artifacts for diagnosis.

The Android signed release workflow starts manually from the private repository's `main`. It uses the existing `LX_SIGNING_*` secrets on a GitHub-hosted Linux runner with the toolchain in the [build instructions](../README.md). The workflow confirms private visibility before signing and before uploading the APKs. Release access can be controlled through the `lx-android-signing` environment.

The signing step decodes the existing keystore into a restricted runner temporary file and removes it when the step exits. The signing script checks the public certificate before building and the APK signer, package name, ABI, minimum Android version and ZIP alignment afterward. The private workflow artifact contains the signed APKs, the public certificate and the checksums. [Official signing certificate](signing/README.md)

After install and upgrade tests pass and the repository's historical publication scope is approved, create a new release tag in the `v<version>-<versionCode>` format pointing to the reviewed build commit. A manual run with **Create draft** attaches the two signed APKs, public certificate and checksums to a GitHub Release draft for that tag. Review the draft and its upgrade notes before publishing.
