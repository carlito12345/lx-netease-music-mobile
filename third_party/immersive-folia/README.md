# Folia 渲染器

基于 [Timingyyds/folia-android](https://github.com/Timingyyds/folia-android/tree/df760673b5cd35f402f38ca44b8c36c82e330098) 的原版渲染代码，遵循 AGPL-3.0。LX 提供播放、歌词、封面、频谱和 Kotlin 容器。`UPSTREAM.json` 记录固定来源与宿主适配。

使用 Node.js 22.23 或更高兼容版本，在本目录执行：

```sh
pnpm install --frozen-lockfile
node tools/vendor.mjs /path/to/folia-android
node tools/check-webgl2.mjs
node tools/check-segmenters.mjs
pnpm build
```

构建输出位于 `android/app/src/main/assets/immersive/effects/folia`。依赖许可随输出提供。

Pixi 探测使用非零画布并优先检查 WebGL2；已创建的上下文直接交给 WebGL 渲染器。原版上下文预热支持锁定的 Pixi 8.21 与 8.22。
上下文、纹理格式和混合模式共同兼容缺少 WebGL1 构造函数的环境。

宿主画质通过原版的 `renderQuality` 和 `render` 选项传入，控制离屏辉光与画布分辨率。首帧信息、连续播放帧间隔和完整错误通过本地消息接口交给宿主日志。

场景先使用系统字体，首帧显示后加载下载字体，准备好后交给原版渲染器应用。

文字工具共用默认语言的分词器，保留原版词语、字素与断句规则。相同的生命周期状态会跳过重复更新。
