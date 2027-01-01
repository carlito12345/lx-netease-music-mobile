# LX 沉浸壁纸 Surface 协议 1

GD 用显式组件绑定 `com.lxmusic.car/com.lxnetease.music.mobile.immersive.ImmersiveSurfaceService`。两端采用和数据 V1 一致的对端包名及签名验证。现有数据 V1 AIDL 仍提供时钟、歌词及降级画面。

## 请求和响应

`getCapabilities()` 返回 `version=1`、`backends: String[]`、`maxDimension: int`、`maxPixels: long`。Android 11 原型支持以下两个后端。

| 后端 | openSurface 的 Bundle | attached 事件 |
| --- | --- | --- |
| `surface-package` | `backend: String`、`width: int`、`height: int`、`displayId: int`、`hostToken: IBinder`。GD 从已挂载的背景 `SurfaceView.getHostToken()` 获取令牌。 | `surfacePackage: SurfaceControlViewHost.SurfacePackage`。GD 在 UI 线程交给同一个 `SurfaceView.setChildSurfacePackage()`。 |
| `own-content-display` | `backend: String`、`width: int`、`height: int`、`densityDpi: int`、`targetSurface: Surface`。GD 从背景 `SurfaceHolder` 取得有效对象。 | LX 用私有 `OWN_CONTENT_ONLY` 虚拟显示器和 `Presentation` 向这个 Surface 绘制实际 LX 视图。GD 保留本地 Surface 的所有权。 |

尺寸以像素表示。首次请求用正数 `requestId` 和稳定的 listener Binder。每个前台壁纸承载方只有一个活动请求。窗口调整后用同一个 ID 和 listener 调 `resizeSurface`，Surface 或令牌更换时关掉旧请求并用新 ID 打开。调用返回仅确认请求已提交，具体结果由 listener 异步返回。

事件包含 `version`、`requestId`、`status`、`backend`。`attached` 意味着 LX 已创建出对应的真实渲染视图及 Surface 路由。事件还可带 LX 选中的 `style`、`effectId` 和 `backgroundMode`，用于对照现场画面。`unavailable` 可带 `session-not-ready`、`plugin-missing`、`background-plugin-missing`、`effects-paused`、`display-unavailable` 或 `backend-failed` 等原因。参数错误报告 `invalid`。被替换或显示结束报告 `closed`，客户端按相同 ID 清除承载层。`attached` 需要再用真实画面核验 GL 或 WebView 是否完成绘制。

## 生命周期和输入

GD 的 Surface 放在宿主窗口后方，桌面卡片、桌宠和交互层留在 GD 的主窗口。LX 使用屏保布局的被动视图，并拒绝手势。GD 必须在桌面隐藏、壁纸切换、Surface 销毁及解绑时关闭请求。Android 11 可直接销毁旧的 SurfaceView，下一次可见时创建新的 SurfaceView。分离后过期的 `surfacePackage` 应由收到它的 GD 客户端释放。成功交给 SurfaceView 后，包的本地引用由该 View 管理。

LX 在主线程创建和释放视图、SurfaceControlViewHost 或虚拟显示器。客户端死亡、解绑与请求被替换都会释放旧资源。若 LX 的现有 React 播放会话尚未提供配置，返回 `session-not-ready`，GD 可在会话就绪后重开。两种后端都使用同一个 LX 沉浸视图，现有 Folia、Mineradio、经典布局、着色器与本地字体资源按 LX 当前设置运行。

Android 11 要用三项实机对照区分后端行为：普通 Canvas 首帧、原生 GLSurfaceView 子层、Folia/Mineradio WebView 首帧及动效。对照时也检查 GD 卡片覆盖、手势落点、横竖屏、隐藏释放和重绑。数据 V1 降级不计入完整视觉验收。 [SurfaceControlViewHost](https://developer.android.com/reference/android/view/SurfaceControlViewHost) · [SurfaceView](https://developer.android.com/reference/android/view/SurfaceView#setChildSurfacePackage(android.view.SurfaceControlViewHost.SurfacePackage)) · [DisplayManager](https://developer.android.com/reference/android/hardware/display/DisplayManager#VIRTUAL_DISPLAY_FLAG_OWN_CONTENT_ONLY)
