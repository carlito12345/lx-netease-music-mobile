# 内置融合音源

安装包内置「LX 全平台融合音源」脚本，首次启动时自动导入并设为当前音源，无需扫码或手动导入。

- 脚本资源：`android/app/src/main/assets/sources/lx-fusion-builtin-v2.0.0.js`
- 资源路径与固定音源 ID 定义在 `src/config/builtinSource.ts`，启动时由 `src/core/builtinSource.ts` 读取并写入既有音源存储。
- 每次启动会比对安装包内脚本与本地存储，安装包更新后会自动覆盖内置音源旧版本。
- 已有用户手动选择的其他音源不会被覆盖；内置音源可在「音源启用管理」中查看和切换，且不提供删除入口。
- 更新内置脚本时请同步替换资源文件并更新 `src/config/builtinSource.ts` 中的版本文件名。

请确认脚本内各线路与接口拥有相应的分发和使用授权。
