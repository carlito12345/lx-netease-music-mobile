# LX 功能插件 SDK 1

骨架保留播放、音频焦点、Android MediaSession、方控与原车协调、歌词时钟、通用绘图及 DSP 原语、授权和插件管理。字体、主题数据、沉浸歌词样式数据与素材、动态背景 Shader、WebView 渲染器和 EQ 预设使用可选插件。

当前原生绘图和 DSP 能力属于 SDK 1。通过这些能力增加主题、字体、效果配置和预设可单独更新插件；新增 Android 原生能力仍需更新骨架。插件不能直接操作音源、方控、车控或授权。

## 私有构建

依赖、开发构建和检查在 NAS 上运行。输入源工程和发布私钥放在私有本地目录；公开插件仓库只有密文包 / 分片、签名目录、公钥和必要的许可元数据。

```sh
node scripts/plugins/lxpack.mjs keygen /private/lx-publisher-v1
node scripts/plugins/lxpack-check.mjs
node scripts/plugins/build-packs.mjs /private/plugin-input-source /private/encrypted-output /private/lx-publisher-v1/publisher.json /path/to/host
node scripts/plugins/upgrade-runtime.mjs /private/plugin-ui-source /private/encrypted-output /private/lx-publisher-v1/publisher.json /path/to/host
node scripts/plugins/verify-effect-compute.cjs
```

后续更新通过 `build-packs.mjs` 第五个位置参数指定更大的插件修订号（默认 1）。界面按修订号显示可更新状态；更改插件内容时必须递增修订号。Folia 已按用户要求移除，本轮仅分发 Mineradio。

`plugin-input-source` 是保留资源、字体和原始 Shader 的私有插件源工程，须提供其 TypeScript 依赖。构建器验证每个生成包的解密结果、Shader 原生输入和时钟边界，然后生成签名目录及宿主公开目录种子。不要把 `publisher.json` 复制到输出目录。

开发构建使用 `LX_PLUGIN_SECRETS_FILE` 或 Gradle 属性 `lxPluginSecretsFile` 指向受保护的 JSON。正式 GitHub Actions 使用仓库 secrets `LX_PLUGIN_WRAP_KEY`、`LX_PLUGIN_PUBLIC_KEY`。发布 RSA 私钥只用于本地签名，不交给应用或 Actions。稳定保管并备份密钥，后续构建须能读取已发布插件。

## 包与信任

`.lxpack` 使用 `LXPACK1\n` 八字节标识、四字节大端头长度、JSON 信封，再接顺序加密文件。头最长 256 KiB，包含原始清单字节的 base64 `payload` 与 RSA-SHA256 `signature`。签名核验后才解释清单。

清单记录 SDK、最低宿主版本、插件 ID / 类型 / 修订号，以及每个文件的相对路径、偏移、密文长度、明文长度、SHA-256 和 nonce。文件先 gzip，再用独立随机 12 字节 nonce 做 AES-256-GCM 加密；末尾包含 16 字节认证标签。AAD 绑定格式、ID、修订号与路径。随机内容密钥使用独立 nonce 和宿主 wrap key 包裹。包不能通过修改路径、替换文件、拼接或截断重新解释。

目录与包分别验证签名。SDK 1 限制为每包 512 文件、128 MiB 密文 / 160 MiB 明文、单文件 64 MiB，并验证路径和描述符类型。下载分片独立 SHA-256 核验，重试可复用完整分片，最后验证整包。服务器不持有发布私钥。

公钥固定在宿主；密钥来自私有构建环境。加密用于公开仓库的内容封装，不能保证在拥有设备控制权的客户端上永久隐藏内容。第三方开源许可、版权和对应源码义务继续适用。

## 安装和资源

所有操作由原生单工作队列串行执行；网络和解密不占用 UI 资源锁。内容在私有 staging 目录解密、验证文件摘要与描述符，然后原子切换注册表。保留上一修订，失败保留当前版；回退前重新验证历史签名和文件摘要。运行中的播放器读取已激活资源。

JS 使用 `src/plugins/features` 的 registry、`useInstalledPlugins`、`pluginData`、`pluginFile` 和下载操作。进度订阅单独使用 `usePlugins`，避免每个下载进度导致全局主题重绘。没有安装资源时使用基础主题、系统字体与基础歌词；保存的选项继续保留，安装后恢复。字体仅加载选中的一款，RN 与 Skia 使用同一份已验证字节。

## 可独立更新的界面代码

`lyrics.stages`、`visual.player`、`equalizer.studio` 的 15 个界面 / 渲染模块位于私有插件源工程，宿主源码仅保留 `src/plugins/features/views.tsx` 的 7 个槽位和基础回退界面。私有源目录用 `runtime-groups.json` 声明每包的模块路径，保留原来的 `src/` 相对路径。`bundle-runtime.cjs` 复用现有 Babel / Reanimated 编译器，生成隔离模块表，并校验其所有外部依赖都在宿主 SDK 中。

代码随 `runtime.js` 加密进入包；描述符声明 SDK 与内容 token。加载前原生层重新校验已签名清单及代码 / 描述符摘要，然后通过 RN 0.73 的 `loadSplitBundleFromFile` 在现有 JS 实例加载，不重启播放器。React、共享状态、歌词时钟、原生绘制和 DSP 能力由明确的 `sdk.ts` 绑定提供，插件不单独取得播放焦点、方控或车辆桥接所有权。脚本运行在宿主 JS 实例，隔离边界是签名信任与能力约定，不能用于运行不可信第三方脚本。

初次迁移在资源 v1 基础上为上述 3 包生成生产编译的 v3，其余 17 包保留原有密文字节。v2 仅用于本地开发核对；v3 移除了 Reanimated 开发堆栈。已发布修订不可覆盖：更新源代码后应通过 `upgrade-runtime.mjs` 的第五个位置参数显式指定更高修订。更新、移除或回退时旧代码导出停止使用；打开失败则保留基础界面，可重试或回退。新原生能力仍需升级骨架。

`plugin-authoring/runtime-source-72071.lxsrc` 保存这 15 个模块的加密可恢复源码，使用相同经过签名的包协议，位于 Metro 编译树之外。维护者可用私有构建密钥执行 `node scripts/plugins/authoring.mjs open plugin-authoring/runtime-source-72071.lxsrc /private/publisher.json /private/empty-ui-source` 恢复源工程；修改后先本地验证，再生成更高修订并封装新的源码快照。对应的可编辑备份也保存在 NAS 的私有 authoring 目录。此开发归档不进入 APK 或插件目录。

`NativePluginCheck.java` 是独立模拟器的集成检查器，通过当前 R8 映射调用真实 APK 的安装器。它使用独立私有测试目录检查篡改拒绝、升级 / 回退、运行代码摘要、字体解析和全部真实包安装；不会接触授权后台。

GitHub Actions 手动选择 `candidate=true` 可在开发分支构建原签名测试包，跳过 Release 发布。CI 对每个 APK 核对可选资源排除及目录签名；正式发布仍须完成原生运行验收。资源源工程可从迁移前提交 `3276a3bcae1ccb9a47c52b35a76401b2d4bd0793` 恢复，再叠加私有界面源工程。

公共仓库：<https://gitee.com/carlito12345/lx-music-plugins>。先上传全部密文和公开许可，再上传签名目录。首次骨架必须在插件资源匿名下载核验通过后交付。

Mineradio 的 GPL 对应源码另行用独立密钥加密，公开恢复密钥和 `decrypt-source.mjs` 随源码包发布，接收者无需应用授权即可恢复源码。源码恢复密钥不会解密其它功能插件，也不包含应用或发布私钥。

## 性能验证

fast-anything 0.8.8 用于定位纯计算热点。当前优化保持 Android / Hermes 可用的 TypeScript 实现，未引入 Node NAPI 或桌面 Java FFM 运行依赖。预先计算粒子曲线、缓存固定频谱索引、预先计算碎片固定种子；一致性检查覆盖 72,000 个位置、110,880 个顶点坐标和 35 种输入形状。Node 回放结果只说明该计算路径的耗时，设备上的帧耗时、GPU、内存及播放回归另行验证。
