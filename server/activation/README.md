# LX 车机授权与个人收款商城

新版车机首次启动即开始 72 小时全功能体验，体验可离线使用。授权查询用设备签名识别车机。体验到期且设备没有有效授权时，用户在激活页同意读取 VIN，绑定后可打开商城。SQLite 对 VIN 指纹和设备公钥分别设有唯一约束，绑定不会再开一轮体验。旧客户端的绑定和试用协议仍可使用。付款时将 LX 订单号填入微信备注。

使用现有授权中心的「LX 车机订单」登记收款。先在微信核对到账金额、订单备注与交易单号，再确认。一个微信交易号只能用于一张订单，重复确认同一笔交易不会再次写入。个人二维码的订单以人工登记为准。

## 群晖运行

1. 将本目录放到授权中心旁边的 `lx-activation/source`。在 `lx-activation/private` 下保存收款码 `wechat.png`，仅限服务账户访问。通过 `python3 manage.py ../private` 生成密钥。保留密钥与数据库备份。
2. 在私有目录的 `server.env` 中设置以下变量。容器只监听宿主的回环地址，使用现有授权中心转发 HTTPS 请求。

   ```dotenv
   LX_ACTIVATION_ORIGIN=https://<群晖域名及端口>/geely-auth/lx
   LX_ACTIVATION_DB=/private/licenses.sqlite
   LX_VIN_KEY_FILE=/private/vin.key
   LX_WRAP_KEY_FILE=/private/wrap.pem
   LX_SIGN_KEY_FILE=/private/sign.pem
   LX_ADMIN_BRIDGE_FILE=/private/admin.key
   LX_WECHAT_QR_FILE=/private/wechat.png
   LX_PRICE_FEN=3000
   ```

3. 在 `lx-activation/source` 构建并运行容器。

   ```sh
   docker build -t lx-vin-activation:1 .
   docker run -d --name lx-vin-activation --restart unless-stopped --network host \
     --user "$(id -u):$(id -g)" --read-only --tmpfs /tmp --cap-drop ALL \
     --security-opt no-new-privileges --env-file ../private/server.env \
     -v "$(cd ../private && pwd):/private" lx-vin-activation:1
   ```

4. 用授权中心的服务账户运行 `python3 integrate_geely.py ../geely-auth`（按实际路径替换）。检查通过后用 `--apply --backup <全新私有备份目录>` 写入，再由群晖管理员重启 `geely-auth`。验证 `/geely-auth/lx/v1/time` 返回 200、未登录访问 `/geely-auth/admin/api/lx/orders` 返回 401，以及授权中心其他功能可用。回退时恢复备份中的 `server.py`、`static/index.html` 并重启服务。
5. 打包时把 `lxActivationUrl`、`lxActivationWrapKey`、`lxActivationSignKey` 写入构建机 Gradle 用户配置。两个公钥由步骤 1 输出。授权包使用 `-PlxRequireActivation=true`，缺少任一项时构建失败。普通版本可以省略全部三项。

授权中心同时提供 `/geely-auth/lx/playlist-share`，以 6 位字母数字分享码暂存在线歌单。旧版客户端仍生成 10 位码，新版可提取两种长度。分享码 24 小时内可重复提取。分享数据库默认使用 `lx-activation/private/playlist-share.sqlite3`，可通过 `LX_PLAYLIST_SHARE_DB` 指定路径。该数据库与授权和付款数据库分开。

## 身份与授权

- VIN 请求走 HTTPS，使用 AES-256-GCM 加密，由 RSA-OAEP 包装会话密钥，由 Android Keystore P-256 私钥签名。服务端验签、校验时间和单次随机数后再绑定。VIN 入库用带服务端密钥的 HMAC，界面只显示尾号。
- 服务端使用独立的 RSA 密钥签发授权，客户端验证签名、设备身份与请求随机数。首次启动及应用进程重启需要联网确认。运行期间最多保留一小时签名租期，试用租期不会跨过 72 小时的截止时间。
- 车机必须允许读取原厂 VIN。权限拒绝、无 VIN 或固件接口不兼容时会停在激活页。Android Keystore 证明的是安装密钥持有权。VIN 来自车机系统读取接口，协议没有 OEM 远程证明。卸载、清除 Keystore 或换机后，已有绑定需由管理员处理。

## 回归验证

`python -m unittest discover -s server/activation -v`
