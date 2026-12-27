# LX Music 网易版 · 开源候选
基于 [LX Music Mobile](https://github.com/lyswhut/lx-music-mobile) 的车机大屏定制客户端。安装后正常进入应用，不依赖作者的设备校验、私有服务或音乐代理。第三方平台的登录、授权及其服务规则仍然适用。

支持本地音乐、自建曲库、自行导入有权使用的公开 LX 音源，以及适配的播放/歌词/车机界面。现有 NAS 托管音源及自动更新不随本项目提供；公开融合脚本尚需核对各上游组件来源、许可与访问授权，候选版不预装混合脚本。请勿将受保护内容、账号凭据或签名私钥提交到仓库。

### 本地构建
- Node.js（与 `.nvmrc` 一致）、JDK 17、Android SDK Platform 35、Build Tools 35.0.0、NDK 26.3.11579264，以及仓库自带的 Gradle wrapper。正式签名校验还使用 Build Tools 36.0.0。
- 安装依赖：`npm ci`，然后进入 android 运行 `gradlew assembleDebug`（Windows）或 `./gradlew assembleDebug`（Linux）。
- Debug 使用 Android 工具链自动生成的开发签名，不是原发行签名。同包名旧版本无法被不同签名覆盖。如需官方升级必须由维护者在独立安全环境签名。
- 可选服务见 src/config/publicServices.js；默认均不接入。第三方插件包的信任配置需由发布者自行设置，签名校验不会被关闭；原有私有签名的插件包不随此候选导出。

### 正式签名
公开证书见 [签名说明](docs/signing/README.md)。正式 Release 仅在维护者既有受限签名环境运行 `bash scripts/android/build-open-release.sh`，不会自动部署、上传或公开发布。

首装和旧版覆盖升级的步骤见 [公开版安装与迁移](docs/PUBLIC-EDITION.md#android-installs-and-upgrades)。

应用设置中的「在线升级」打开 [本仓库的 GitHub Releases](https://github.com/carlito12345/lx-netease-music-mobile/releases)，可按设备架构选择 APK 手动安装。

GitHub Actions 的校验、正式签名与草稿发布见 [发行流水线](docs/RELEASE-AUTOMATION.md)。

### 项目来源与许可
原 [Apache-2.0 LICENSE](LICENSE) 及上游声明保留，carlito 独立拥有权利的原创改动另采用 [MIT](LICENSE-MIT)。MIT 不覆盖或重许可任何上游或第三方代码、媒体及依赖。原始项目来源：[LX-N Music](https://github.com/souvenp/lx-netease-music-mobile)、[洛雪音乐移动版](https://github.com/lyswhut/lx-music-mobile)、[ikun-music-mobile](https://github.com/ikunshare/ikun-music-mobile)。其他实际引用仓库、许可证及待核验项目见 [NOTICE](NOTICE) 与 [第三方来源](THIRD_PARTY_NOTICES.md)。

不同组件适用不同许可，包括 GPL/AGPL/MIT 等，发布前须确认相应源码与通知义务。候选未经完整构建和实机验证，不是正式发布版本。

### 自愿赞助
赞助完全自愿，不影响应用的安装、功能或使用，不提供任何功能门槛。

| 支付宝 | 微信 |
| --- | --- |
| ![支付宝自愿赞助](docs/sponsor/alipay.jpg) | ![微信自愿赞助](docs/sponsor/wechat.png) |

更多说明见 [SUPPORT.md](SUPPORT.md)。

参见 [车机版功能](docs/SHOWCASE.md)、[CONTRIBUTING.md](CONTRIBUTING.md)、[SECURITY.md](SECURITY.md)。
