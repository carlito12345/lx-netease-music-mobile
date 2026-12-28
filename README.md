# LX Music 网易版

面向 Android 手机与车机大屏的音乐播放器，基于洛雪音乐移动版进行界面与播放体验定制。项目将本地曲库、歌单管理、音乐播放、歌词展示和车机交互整合在一起，让日常听歌更直观、舒适。

[下载与发行](https://github.com/carlito12345/lx-netease-music-mobile/releases) · [功能介绍](docs/SHOWCASE.md) · [问题反馈](https://github.com/carlito12345/lx-netease-music-mobile/issues) · [支持项目](SUPPORT.md)

## 项目特点

| 功能 | 简介 |
| --- | --- |
| 车机大屏适配 | 面向横屏与大屏场景优化播放界面、导航和文字显示，兼顾手机使用。 |
| 本地音乐 | 浏览设备中的歌曲和已授权的 USB 存储目录，管理自己的音乐曲库。 |
| 歌单管理 | 按个人喜好组织、浏览和播放歌单，让常听音乐更容易找到。 |
| 沉浸式歌词 | 支持常规和沉浸式歌词布局，可调整显示与背景。 |
| 界面个性化 | 支持主题、字体、显示比例和播放界面设置，适应不同设备。 |
| 车机媒体联动 | 基于 Android MediaSession 向兼容的车机及系统媒体控件提供播放状态与控制。 |
| 音源扩展 | 内置全平台融合音源，开箱即用；也支持自行导入适配的 LX 音源，并使用有权访问的音乐资源。 |

## 安装与使用

1. 在 [GitHub Releases](https://github.com/carlito12345/lx-netease-music-mobile/releases) 下载 ARM64 APK，安装前核对设备架构和版本说明。
2. 安装后，在本地曲库或歌单中选择音乐；首次启动会自动启用内置融合音源，也可按应用内设置切换或导入兼容音源。
3. 在设置中自定义显示、歌词与播放体验。

应用内「在线升级」可打开本仓库的 Releases 页面。覆盖安装旧版前，请先核对签名与设备兼容性，并备份个人歌单。详细步骤参见 [安装与升级指南](docs/PUBLIC-EDITION.md#android-installs-and-upgrades)；签名指纹参见 [公开证书](docs/signing/README.md)。

请尊重音乐版权及第三方服务协议，使用自己有权访问的内容。

## 开发

本项目使用 React Native，主要面向 Android。

开发环境：Node.js（版本见 `.nvmrc`）、JDK 17、Android SDK Platform 35、Build Tools 35.0.0、NDK 26.3.11579264，以及仓库自带 Gradle Wrapper。正式签名校验另使用 Build Tools 36.0.0。

```bash
npm ci
cd android
./gradlew assembleDebug
```

Windows 可使用 `gradlew.bat assembleDebug`。正式发行与签名流程见 [发行流水线](docs/RELEASE-AUTOMATION.md)。欢迎根据 [贡献指南](CONTRIBUTING.md) 提交问题和改进建议；安全问题请参见 [SECURITY.md](SECURITY.md)。

## 项目来源与许可

感谢下列开源项目及其贡献者：

- [洛雪音乐移动版（LX Music Mobile）](https://github.com/lyswhut/lx-music-mobile)
- [LX-N Music](https://github.com/souvenp/lx-netease-music-mobile)
- [ikun-music-mobile](https://github.com/ikunshare/ikun-music-mobile)

本项目保留上游 [Apache-2.0 许可](LICENSE) 及适用的第三方许可。carlito 独立拥有权利的原创改动采用 [MIT 许可](LICENSE-MIT)。MIT 不覆盖上游或第三方组件。完整来源声明见 [NOTICE](NOTICE) 和 [第三方来源与许可](THIRD_PARTY_NOTICES.md)。

## 自愿赞助

如果你喜欢这个项目，欢迎自愿支持开发与维护。赞助不影响软件功能或开源许可赋予的权利。

| 支付宝 | 微信 |
| :---: | :---: |
| <img src="docs/sponsor/alipay.jpg" alt="支付宝赞助二维码" width="240"> | <img src="docs/sponsor/wechat.png" alt="微信赞助二维码" width="240"> |

[更多支持说明](SUPPORT.md)
