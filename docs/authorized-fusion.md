# 授权融合音源

在「添加音源」中选择「导入授权融合线路」。导入成功后，可在「选择音源」中启用。安装包内置融合脚本，默认线路为空。

线路服务需要有对应内容的播放授权，并在服务端执行权限检查。配置文件只记录 HTTPS 地址和支持范围。账号凭据保留在线路服务原有的授权环境。

```json
{
  "lines": [
    {
      "endpoint": "https://music.example.invalid/playback",
      "mediaOrigins": ["https://media.example.invalid"],
      "platforms": { "wy": ["128k", "320k"] }
    }
  ]
}
```

将示例地址换成已有授权的服务。脚本向线路发送 JSON 对象，包含 `source`、`songId` 和 `quality`。服务须在许可播放时返回 `authorized: true`、HTTPS 播放地址 `url` 及毫秒时间戳 `expiresAt`。HTTP 401、HTTP 403 或 `authorized: false` 会终止本次取流。
