# Auralis 风格 Android 界面

基于用户提供的 Auralis PRO 2.7.0 APK 实测界面，在 LX-N Music 1.8.87 上实现。
应用身份仍为 LX-N Music。主要适配目标为 1440 × 1920 竖屏；验证密度为
320 dpi（720 × 960 dp）。这不是已经达到所有功能一致的声明。

## 上游合并

- 原分支：`5eeb533`。
- 上游：`souvenp/lx-netease-music-mobile` 的 `073ab03`（1.8.87）。
- 本地合并：`ec7648a`，保留语音、FFmpeg、USB 与本地扫描能力，同时合入下载、
  WebDAV、搜索等上游修改。
- 已通过 [PR #1](https://github.com/carlito12345/lx-netease-music-mobile/pull/1)
  合入主分支；主分支合并提交 `8d83a1664ed4c363557dc4493e86734ce1a99250`。
- 对应 [GitHub Actions](https://github.com/carlito12345/lx-netease-music-mobile/actions/runs/41791160366)
  构建成功。

## 功能对应

| 参考功能 | 当前实现和验证范围 |
| --- | --- |
| 发现、歌单、排行榜 | 连接原有平台 API，支持分类、排序、分页和详情；实测网易歌单、搜索返回真实数据 |
| 我的音乐 | 我喜欢、最近播放、全部歌曲、创建与导入歌单；实测收藏重启保留、新建歌单 |
| 本地与 USB 音乐 | 保留扫描器与 USB 路径，增加歌曲、文件夹、专辑、歌手视图；模拟器实测本地 WAV 扫描，未接实体 USB |
| 播放页 | 封面／歌词切换、进度、收藏、播放模式、队列、下一首播放、定时停止入口；实测本地播放、暂停、拖动进度、点击 LRC 歌词跳转、加入待播队列后切到指定歌曲 |
| 手机扫码传音源 | 局域网临时接收页、随机令牌、文件大小限制、跨来源拦截、导入确认；实测 HTTP 接收和无执行逻辑的测试音源导入 |
| 响度均衡 | 自行实现 PCM16 流式 RMS 音量平滑与峰值限制，软件处理，下一次启动生效；不是完整曲目 LUFS 或 ReplayGain 测量 |
| 自动选源、预加载 | 连接原有跨平台匹配与下一首预加载流程；实际在线播放仍取决于平台／用户音源可用性 |
| 外观与全屏 | 深色、浅色、系统跟随、独立播放页全屏、全屏边距、保持常亮；原生模拟器验证 |
| 缓存、备份、诊断 | 原有缓存／备份设置与网络诊断面板，保留下载、OneDrive、WebDAV 和经典特效播放器 |
| 夸克账号同步 | **未实现**。Auralis 参考界面有独立账号授权与同步流程；本版保留 WebDAV／LX 同步，不把它称为夸克同步 |
| 账号、外部服务和硬件 | 网易登录、OneDrive、WebDAV、语音、蓝牙与 USB 保留现有实现；未用用户真实账号或实体设备做端到端验证 |

## 构建和验证

```sh
npm ci
node scripts/verify-upstream-merge.cjs
node scripts/verify-loudness.cjs
cd android
./gradlew assemblePreview -PreactNativeArchitectures=arm64-v8a,x86_64 --max-workers=2
```

需要 Java 17、Android SDK 与项目指定 NDK。`npm ci` 的 postinstall 会安装
TrackPlayer 的 FFmpeg、音频会话和响度处理补丁。Preview 构建包含 JS bundle，
使用调试签名与 `.preview` 包名后缀，可与正式版并存，不覆盖正式版数据。

原生 QA 使用 Android 11 x86_64 模拟器。ARM64 包能构建，但该模拟器的 ARM 翻译层
会发生 SIGILL，不能把 x86_64 上的验证宣称为 ARM64 真机测试。

全库 `tsc --noEmit` 仍存在已有类型错误；修改涉及的新界面和桥接模块做了定向核查，
不能将原生构建成功表述为全库 TypeScript 检查通过。

截图证据留在本地 `.impeccable/review/`，不将整批模拟器截图和 UI 树提交到仓库。
验证覆盖目标平板、720 × 1280 手机、1920 × 1440 横屏与 1.3 倍系统字号。

## 最后复核

独立界面审查列出的五项问题均已解决：搜索结果元数据、浅色系统导航按钮对比度、
“我的”卡片照片、手机快捷入口完整标签、歌词底部按钮越界。最终结论为
`disposition: ship`，范围仅为这五项修正，不代表所有参考功能已一致。

歌词页最后一次原生验证中，两个底部按钮完整边界为 y=1672…1780，低于应用触控区域
下边界 y=1824。点击其下半部实际打开了歌单弹窗和播放队列。

响度均衡开启并重启后，实测播放超过 30 秒、切换本地歌曲正常。回归用例覆盖
Media3 的空缓冲区排空，防止 `ByteBuffer.put(self)` 引发播放失败。

最终 ARM64 Preview APK：`LX-N-1.8.87-Auralis-preview-arm64-v8a.apk`。
包名 `com.lxnetease.music.mobile.preview`，版本 `1.8.87-auralis-preview`。
SHA-256：`90f33e2bc7bbfaa4623019f00e27137f9d4a3e0a4d06cd1381bf17cdcb98a186`。
已检查 APK 签名、架构与下载前后哈希一致。
