# LX 车机 APK 加固

日常调试使用 Debug＋AES-256-GCM，使用 `bash scripts/android/build-debug-aes.sh` 在 NAS 生成安装包。该包保留调试标记，随包提供加密代码，直接安装运行。只有用户明确要求时才生成 Release。

加固版要求 Android 10（API 29）或更新版本。G636 的 Android 11 在此范围内。构建需使用既有 VIN Gradle 参数，并将 Android SDK 和 JDK 路径设为 `ANDROID_HOME` 和 `JAVA_HOME`。Python 需要 `cryptography`。

Release 构建开启 R8。加固时使用 `:app:assembleRelease -PlxShieldReleaseDex=true`，再把 `outputs/apk/release` 下的签名 APK 交给下方脚本。正式签名使用与 Gradle 构建相同的 `--keystore`、`--key-alias`，并通过环境变量 `MYAPP_UPLOAD_STORE_PASSWORD` 和 `MYAPP_UPLOAD_KEY_PASSWORD` 提供密码。只交付脚本生成的 APK。

预览包用项目内的测试签名：

```sh
cd android
./gradlew :app:assemblePreview --init-script ../scripts/android/build-compat.init.gradle -PlxShieldPreviewDex=true -PreactNativeArchitectures=arm64-v8a,x86_64
cd ..
mkdir -p build
python scripts/apk-protection/protect_preview.py android/app/build/outputs/apk/preview/lx-netease-music-mobile-v1.8.87-arm64-v8a.apk build/LX-N-G636-protected.apk
```

第一步的 APK 是打包输入，第二步生成可直接安装的签名 APK。R8 混淆后的业务 DEX 经过 gzip 压缩和 AES-256-GCM 认证加密。外层 DEX 只含启动工厂。启动时完整验证载荷后，将业务 DEX 加载到内存，再由 Android 创建原有应用组件。Hermes、视效与 QuickJS 脚本分别使用既有资源加密流程。

Android 清单、资源表和原生库保留在外层。运行端包含解密材料，具备足够设备权限的人员仍可能提取运行中的代码。打包前的 APK 与 R8 映射文件留在构建目录。

Android 9（API 28）兼容包使用 `:app:assembleRelease -PlxAndroid9=true`。沿用正式签名与 `com.lxmusic.car` 包名。兼容包使用 R8、Hermes 和视效资源加密，以及 Android 标准组件加载器，直接交付 Gradle 生成的签名 APK。
