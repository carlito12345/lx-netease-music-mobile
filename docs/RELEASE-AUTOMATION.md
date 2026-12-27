# Android release automation

The Android verification workflow runs the source checks on a GitHub-hosted Linux runner. Its manual unsigned build option compiles both Release variants and retains the APKs and checksums as workflow artifacts for diagnosis.

Start the Android signed release workflow manually from `main` in this repository. Enter the existing `v<version>-<versionCode>` tag in **Release tag**. The workflow validates the tag against the clean `main` history and builds the tagged application sources using the current signing and validation script. It uses the existing `LX_SIGNING_*` secrets on a GitHub-hosted Linux runner. Access to signing can be controlled through the `lx-android-signing` environment. [Build instructions](../README.md)

If a draft already exists, enter its GitHub Release ID in **Draft id**. Before building, the workflow checks the draft and verifies attachment access using the public signing certificate. The signing step decodes the existing keystore into a restricted temporary file and removes it when the step exits. The signing script checks the public certificate before building and the APK signer, package name, ABI, minimum Android version and ZIP alignment afterward. The workflow then attaches the two verified APKs and checksum file to the draft. [Official signing certificate](signing/README.md)

Review the draft and complete initial installation and upgrade tests before publishing the release. The draft is available to repository maintainers in either a public or a private repository.
