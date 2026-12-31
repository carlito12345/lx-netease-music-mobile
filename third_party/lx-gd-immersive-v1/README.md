# LX and GD immersive source snapshot

This checkout carries the shared V1 AIDL and renderer SDK 1.0.0. The Android build resolves both of these source sets from the checkout by default. For local joint development, `lxImmersiveWorkspaceDir` or `LX_IMMERSIVE_WORKSPACE_DIR` can point to the shared folder that contains `contract-v1` and `renderer-sdk-v1`.

`SHA256SUMS.txt` records the frozen inputs shared with GD. Gradle verifies the inputs and both source inventories for the default snapshot and the local override. Import future shared versions from the same source into both projects and verify each against the corresponding receipt.

The [AIDL contract](contract-v1/README.md) describes the data exchanged at runtime. The [renderer provenance and license inventory](renderer-sdk-v1/LICENSE-MANIFEST.md) records the existing terms and notices for the Canvas source.
