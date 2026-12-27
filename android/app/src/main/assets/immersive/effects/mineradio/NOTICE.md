# 第三方声明

LX-N 版沿用下方 GD 的渲染适配，并补入 Mineradio 源码中的 Skull、Sonic Topography 和 Sonic Workshop。后 3 项来自 [Mineradio Android `e2b9ba4`](https://github.com/carlito12345/Mineradio-Android/tree/e2b9ba45a3a64bd2842b4dfb883a8dd25af3f8ea/app/src/main/mineradio_src)，保留原有粒子数据、着色器和 Workshop 渲染资源。`lx-stage.js` 将当前播放音轨、歌词、封面、频谱和生命周期转发给各预设。

音乐视觉壁纸离线包含以下第三方代码：

- Mineradio Android，Copyright (C) 2026 Timingyyds，固定提交 `ccc80b16ae86a2b4eed13063589a2b9b8dc6145e`，GNU GPL version 3。来源：https://github.com/carlito12345/Mineradio-Android 。保留内容为 0–5 号粒子视觉的共享几何、Shader、参数、后景星河、指针射线/拖动/惯性常量、原歌词片元 Shader、封面调色阈值及文字轮廓黑白可读层；当前/下一句双行 Mesh 的布局和转场为本地缩减适配。GEELY DESKTOP 于 2026-09-27 对其进行了离线化、只读桥接、生命周期和安全区适配；未包含 6–8 号预设及其素材。完整许可证见 `MINERADIO-GPL-3.0.txt`。
- Three.js r128，Copyright © 2010-2021 three.js authors，MIT License。离线文件为 `vendor/three.r128.min.js`，许可证见 `vendor/three.LICENSE.txt`。

`sonic_imprint`（“声痕”）为 GEELY DESKTOP clean-room 原创预设，不源自 Mineradio 7/8 的源码、Shader、素材或公式。

页面的内容安全策略继续禁止网络、内联脚本、`eval` 和动态远程模块。
