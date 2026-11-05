# 大屏尺寸适配

用户 VM 为 Android 11、1440×1920、181 DPI、系统字体倍率 1.0。旧界面按固定 dp
绘制，54 dp 按钮在该设备上只有约 61 像素，14 sp 辅助文字约 16 像素。

`ComfortDisplay` 在 React Native 初始化前，为应用自身创建显示配置。当前窗口短边
超过 720 系统 dp 时，以 720 应用 dp 为舒适画布。该 VM 的应用密度为 320 DPI，
54 dp 按钮为 108 像素；放大倍率最高 1.8 倍，普通手机沿用系统密度。旋转和分屏重新计算当前窗口，键盘
出现只缩减可用高度，不再次放大控件。它保留系统字体倍率，不写入系统显示设置。

实现使用 Android 的 [配置上下文](https://developer.android.com/reference/android/content/Context#createConfigurationContext(android.content.res.Configuration))
和 [Configuration](https://developer.android.com/reference/android/content/res/Configuration)。
运行中配置变化同时同步 Activity 与应用资源，使原生组件、RN 布局、输入坐标及弹窗
使用同一套尺寸。

配套布局：横屏可用宽度至少 840 应用 dp 时，四个主导航入口移入 104 dp 侧栏；网格
使用侧栏之外的内容宽度。播放器保留横屏双栏。公共输入框与清空按钮至少 48 dp，
旧字体工具停止抵消系统字体倍率。底部播放器的避让按实际高度、底部间距及系统导航
区域计算，键盘打开时隐藏；弹窗内容可在当前可用高度内滚动。

全局五种主题、明暗模式、播放设置及六种沉浸歌词继续独立。此项修改不改变主题色板。

已完成实际 VM 的舒适尺寸、横竖屏、1.3 倍字体、键盘与浮动播放器验证，
并补充独立 API 30 模拟器上的手机与旧页面样本。用户要求停止使用共享 VM 后，
后续检查全部转入独立模拟器；最终 R2 没有再次安装到共享 VM。

R2 的 ARM64 / x86_64 Preview 构建成功，下载页返回按钮原生触控范围由
110×50 像素增为 126×126 像素，点击区域下沿也可正常返回。
补充抽查包括明暗旧设置、歌曲菜单、确认弹窗、单一本地音乐、空下载列表与经典队列。
该记录不代表每个外部账号、在线数据状态、物理硬件或 TalkBack 流程均已验证；
详细范围见 [旧页面集成记录](legacy-theme-integration.md)。
