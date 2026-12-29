# 内置 LX 音源 JS 教程

本文说明如何把一份 LX Music 自定义音源 JS 脚本内置到 Android 安装包中，做到首次安装启动即可使用（开箱即用），并支持随应用升级自动更新。

> 当前内置脚本：`android/app/src/main/assets/sources/lx-fusion-builtin-v3.0.0.js`（LX 全平台融合音源 v3.0.0，22 路模块）。

---

## 1. 实现原理

应用原有的音源体系有两类：

- `common.apiSource === ''`：内置账号融合音源（使用已登录平台账号取流）。
- `common.apiSource` 为 `user_api_*`：用户导入或内置到本地存储的自定义 JS 音源，由 QuickJS 加载执行。

内置方案不修改负载引擎，而是把 JS 脚本放进 APK 的 `assets/sources/` 目录：

1. 启动时从 APK 资源读取内置脚本（`RNFS.readFileAssets`）。
2. 解析脚本头部的 `@name`、`@description`、`@version`、`@author` 等元信息。
3. 以固定 ID 写入现有「用户音源」存储（`@user_api` 列表 + 脚本文本）。
4. 全新安装时自动把 `common.apiSource` 设为该固定 ID，从而自动加载并启用。
5. 每次启动都会比对安装包内脚本与本地存储内容，应用升级后自动覆盖旧版本内置脚本。
6. 已有用户手动选择的其他音源不会被覆盖；内置音源在管理列表中隐藏删除按钮，避免误删。

---

## 2. 涉及文件

| 文件 | 作用 |
| --- | --- |
| `android/app/src/main/assets/sources/lx-fusion-builtin-v3.0.0.js` | 内置音源脚本本体（放在 APK assets 中） |
| `src/config/builtinSource.ts` | 资源路径与固定音源 ID 常量 |
| `src/core/builtinSource.ts` | 读取 assets 并写入音源存储 |
| `src/utils/data.ts` | `saveBuiltinUserApi`：按固定 ID 新增/更新音源与脚本 |
| `src/core/init/userApi/index.ts` | 启动时导入内置音源、首次安装默认选中、旧版托管音源迁移 |
| `src/screens/Home/Views/Setting/settings/Basic/UserApiEditModal/List.tsx` | 音源管理列表，隐藏内置音源的删除按钮 |

---

## 3. 准备音源脚本

脚本需是标准的 LX Music 自定义音源 JS，常见要点：

```js
/**
 * @name LX 全平台融合音源
 * @description 网易、QQ、酷狗、酷我、咪咕...
 * @version 2.0.0
 * @author 本地融合维护
 */
(function () {
  'use strict'
  const host = globalThis.lx

  host.on(host.EVENT_NAMES.request, (event) => {
    // 返回 { source, action, info } 对应的播放地址/歌词/封面
  })

  host.send(host.EVENT_NAMES.inited, {
    status: true,
    sources: {
      wy: { type: 'music', actions: ['musicUrl'], qualitys: ['128k', '320k', 'flac'] },
      // ...
    },
  })
})()
```

要求：

- 允许留空 `@version` / `@author` 等可选字段，但建议写全，管理界面会展示。
- 脚本体积建议小于 4 MB（项目内的保护上限见 `src/core/builtinSource.ts`）。
- 放到：

```
android/app/src/main/assets/sources/lx-fusion-builtin-v3.0.0.js
```

命名建议使用 ASCII 字符并带版本号，避免不同构建工具处理中文路径差异。不要覆盖 `sources/lx-fusion-v2.0.0.js`，那是「导入授权融合线路」使用的模板文件。

---

## 4. 配置固定资源与 ID

新建 `src/config/builtinSource.ts`：

```ts
// 安装包内置音源：资源路径与固定 ID 需与 android/app/src/main/assets 下的脚本保持一致
export const BUILTIN_FUSION_SOURCE_ID = 'user_api_lx_fusion_builtin'
export const BUILTIN_FUSION_SOURCE_ASSET = 'sources/lx-fusion-builtin-v3.0.0.js'
```

注意：

- `BUILTIN_FUSION_SOURCE_ID` 必须以 `user_api` 开头，因为加载逻辑通过 `/^user_api/.test(apiId)` 判断是否走用户音源。
- 固定 ID 不要随意更改，否则升级后会变成两个音源；需要更新脚本时保留 ID，只更新资源文件名。

---

## 5. 读取 assets 并保存到音源存储

新建 `src/core/builtinSource.ts`：

```ts
import RNFS from 'react-native-fs'
import { BUILTIN_FUSION_SOURCE_ASSET, BUILTIN_FUSION_SOURCE_ID } from '@/config/builtinSource'
import { saveBuiltinUserApi } from '@/utils/data'
import { log } from '@/utils/log'

const maxBuiltinScriptLength = 4 * 1024 * 1024

// 读取安装包中的内置音源脚本，并写入用户音源存储（首次安装或脚本更新时生效）
export const ensureBuiltinFusionSource = async (): Promise<string | null> => {
  try {
    const script = await RNFS.readFileAssets(BUILTIN_FUSION_SOURCE_ASSET, 'utf8')
    if (!script || script.length > maxBuiltinScriptLength) {
      throw new Error('内置音源资源为空或超出大小限制')
    }
    await saveBuiltinUserApi(BUILTIN_FUSION_SOURCE_ID, script)
    return BUILTIN_FUSION_SOURCE_ID
  } catch (error: any) {
    log.error('load builtin source failed:', error?.message ?? String(error))
    return null
  }
}
```

在 `src/utils/data.ts` 增加固定 ID 的写入/更新函数（复用已有 `matchInfo` 解析头部与分片存储）：

```ts
export const saveBuiltinUserApi = async (id: string, script: string): Promise<LX.UserApi.UserApiInfo> => {
  const result = /^\/\*[\S|\s]+?\*\//.exec(script)
  if (!result) throw new Error('内置音源脚本缺少头部信息')
  await getUserApiList()
  const info: LX.UserApi.UserApiInfo = {
    id,
    ...matchInfo(result[0]),
    allowShowUpdateAlert: false,
  }
  const index = userApis.findIndex((api) => api.id === id)
  const previous = index < 0 ? null : userApis[index]
  const previousScript = previous ? await getUserApiScript(id) : ''
  const changed = !previous || previousScript !== script ||
    previous.name !== info.name ||
    previous.description !== info.description ||
    previous.author !== info.author ||
    previous.homepage !== info.homepage ||
    previous.version !== info.version ||
    previous.allowShowUpdateAlert !== info.allowShowUpdateAlert
  if (!changed && previous) return previous
  if (index < 0) userApis.push(info)
  else userApis[index] = info
  await saveDataMultiple([
    [userApiPrefix, userApis],
    [`${userApiPrefix}${id}`, script],
  ])
  return info
}
```

说明：

- 超过 500 KB 的脚本会由 `saveDataMultiple` 自动分片存储，无需额外处理。
- 脚本内容与元数据完全一致时跳过写入，避免每次启动重复写存储。

---

## 6. 启动时自动导入与默认选中

修改 `src/core/init/userApi/index.ts` 末尾逻辑（导入 `ensureBuiltinFusionSource`）：

```ts
import { ensureBuiltinFusionSource } from '@/core/builtinSource'

export default async (setting: LX.AppSetting, freshInstall = false) => {
  // ...前面的脚本事件监听、请求桥接逻辑保持不变...

  const legacy = await getData<{ id?: string }>('@builtin_fusion_v2_0_0')
  if (legacy?.id) {
    retireManagedUserApi(legacy.id)
  }
  const builtinId = await ensureBuiltinFusionSource()
  if (legacy?.id && setting['common.apiSource'] === legacy.id) {
    setting['common.apiSource'] = builtinId ?? ''
    updateSetting({ 'common.apiSource': setting['common.apiSource'] })
  }
  if (builtinId && freshInstall && setting['common.apiSource'] !== builtinId) {
    setting['common.apiSource'] = builtinId
    updateSetting({ 'common.apiSource': builtinId })
  }
  setUserApiList(await getUserApiList())
}
```

关键行为：

- `freshInstall` 只在应用首次安装（设置键不存在）时为 `true`，此时才自动选中内置音源。
- 老用户已有的选择会保留：包括已导入的其他音源，以及 `common.apiSource === ''` 的内置账号融合音源；升级不会强制切换。
- 旧版托管内置音源若仍被选中，迁移时自动切到新的内置音源 ID。
- 后续 `init/index.ts` 会调用 `setApiSource(setting['common.apiSource'])` 加载脚本；无需额外改动。

---

## 7. 管理界面与用户可见性

内置音源会像普通导入音源一样出现在「选择音源」和「音源启用管理」中，但不应允许删除。

在 `src/screens/Home/Views/Setting/settings/Basic/UserApiEditModal/List.tsx`：

```tsx
import { BUILTIN_FUSION_SOURCE_ID } from '@/config/builtinSource'

// 列表项右侧操作区：
<View style={styles.listItemRight}>
  {item.id === BUILTIN_FUSION_SOURCE_ID ? null : (
    <TouchableOpacity style={styles.btn} onPress={handleRemove}>
      <Icon name="close" color={theme['c-button-font']} />
    </TouchableOpacity>
  )}
</View>
```

如果希望把内置音源在列表里改名，只需修改脚本头部的 `@name`；界面显示的是脚本元数据。

---

## 8. 更新内置脚本版本

应用每次启动都会读取 assets 脚本并与本地存储比对，内容不一致就覆盖更新。

升级步骤：

1. 把新脚本放到 `android/app/src/main/assets/sources/lx-fusion-builtin-v3.1.0.js`（建议文件名带新版本号）。
2. 修改 `src/config/builtinSource.ts` 的 `BUILTIN_FUSION_SOURCE_ASSET` 指向新文件名。
3. 保持 `BUILTIN_FUSION_SOURCE_ID` 不变，避免用户选择失效或出现重复音源。
4. 删除旧的资源文件（可选，避免 APK 体积膨胀）。
5. 重新打包/发版。覆盖安装后启动一次即自动替换本地旧脚本；旧版本选择的内置 ID 继续有效。

---

## 9. 打包、验证与测试

本地校验：

```bash
# 检查脚本语法
node --check android/app/src/main/assets/sources/lx-fusion-builtin-v3.0.0.js

# 确认脚本头部元数据能被解析
node -e "const fs=require('fs');const s=fs.readFileSync('android/app/src/main/assets/sources/lx-fusion-builtin-v3.0.0.js','utf8');console.log(/^\/\*[\S|\s]+?\*\//.exec(s)[0])"

# 检查 APK 是否确实包含内置脚本
unzip -l android/app/build/outputs/apk/release/*.apk | grep assets/sources/
```

使用 GitHub Actions 构建签名测试 APK：

1. 打开仓库 Actions 的 **Android signed release** 工作流，点击 **Run workflow**。
2. Branch 选择 `main`，Release tag 填当前的 `v<version>-<versionCode>`（需为 `main` 祖先且与 `package.json` 一致）。
3. 勾选 **test_apk**，取消 Publish/Prerelease；等待完成后在该次运行页面下载 artifact `signed-arm64-test`。

安装测试注意：

- **全新安装或清除应用数据**：首次启动自动启用内置音源，直接搜歌播放即可验证开箱即用。
- **覆盖安装**：会保留原有音源选择，需要到「设置 → 选择音源」或「音源启用管理」手动切换到「LX 全平台融合音源」。
- 内置音源不可删除；若脚本加载失败，原有兜底路径仍可用（账号融合或已导入音源）。

---

## 10. 常见问题

**Q：启动后音源列表里没有出现内置音源？**

- 检查资源文件是否真的进入了 APK：`unzip -l app.apk | grep assets/sources/`。
- 检查 `BUILTIN_FUSION_SOURCE_ASSET` 路径是否与 assets 下相对路径一致（不带 `assets/` 前缀，`RNFS.readFileAssets` 内部会拼 `assets/`）。
- 查看日志关键字 `load builtin source failed`（`src/utils/log.ts` 写出的错误日志）。

**Q：脚本太大导致存储或加载问题？**

- 项目存储层自动分段（每段 500 KB），脚本本身需在 QuickJS 中执行；建议控制在 1～4 MB，并避免单次请求数据超过 2 MB 限制。

**Q：为什么不能直接用 `addUserApi` 生成随机 ID？**

- `addUserApi` 每次生成新 ID，升级会产生重复音源且无法固定默认选中；内置音源必须使用固定 ID 才能幂等更新与迁移选择。

**Q：Android 发布构建会不会加密或过滤这些 assets？**

- 当前 `android/app/build.gradle` 的 `ProtectCodeAssets` 只加密 `index.android.bundle` 与 `script/user-api-preload.js`，`sources/` 会原样打包，可被 `RNFS.readFileAssets` 读取。若未来修改保护清单，需同步确认内置脚本仍可读取。

**Q：合入前需要确认什么？**

- 请确保内置脚本内的各接口、线路与内容拥有相应的分发和使用授权。
