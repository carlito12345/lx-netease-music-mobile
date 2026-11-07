"""LX routes mounted by the existing Geely authorization center."""

import json
import os
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from urllib.parse import urlsplit

try:
    from .playlist_share import handle_playlist_share
except ImportError:
    from playlist_share import handle_playlist_share


PREFIX = "/geely-auth"
BACKEND = "http://127.0.0.1:" + str(int(os.environ.get("LX_BACKEND_PORT", "18796")))
ADMIN_KEY = Path(os.environ.get(
    "LX_ADMIN_BRIDGE_FILE", str(Path(__file__).resolve().parent.parent / "lx-activation/private/admin.key")))
PUBLIC = {
    ("GET", "/lx/v1/time"): "/v1/time",
    ("POST", "/lx/v1/device"): "/v1/device",
    ("GET", "/lx/shop"): "/shop",
    ("GET", "/lx/shop/shop.css"): "/shop/shop.css",
    ("GET", "/lx/shop/shop.js"): "/shop/shop.js",
    ("POST", "/lx/shop/api"): "/shop/api",
}
ADMIN = {
    ("GET", "/admin/api/lx/orders"): "/internal/orders",
    ("POST", "/admin/api/lx/orders/confirm"): "/internal/orders/confirm",
}


def handle_lx(handler):
    if handle_playlist_share(handler):
        return True
    path = urlsplit(handler.path).path
    if not path.startswith(PREFIX + "/"):
        return False
    relative = path[len(PREFIX):]
    method = handler.command
    route = (method, relative)
    if route == ("GET", "/admin/lx-orders.js"):
        handler.serve_static("lx-orders.js", "text/javascript; charset=utf-8")
        return True
    internal = route in ADMIN
    target = ADMIN.get(route) if internal else PUBLIC.get(route)
    if target is None:
        return False
    headers = {"Accept": "*/*"}
    if internal:
        handler.require_admin(write=method == "POST")
        try:
            headers["Authorization"] = "Bearer " + ADMIN_KEY.read_bytes().hex()
        except OSError:
            handler.fail(503, "LX 授权服务尚未配置")
            return True
    body = None
    if method == "POST":
        if not 2 <= int(handler.headers.get("Content-Length", "0")) <= 8192:
            raise ValueError("请求正文大小错误")
        if handler.headers.get_content_type() != "application/json":
            raise ValueError("请求内容必须为 JSON")
        body = json.dumps(handler.read_json(), separators=(",", ":")).encode("utf-8")
        headers["Content-Type"] = "application/json"
    request = Request(BACKEND + target, data=body, headers=headers, method=method)
    try:
        try:
            response = urlopen(request, timeout=5)
        except HTTPError as error:
            response = error
        with response:
            data = response.read(1536001)
            if len(data) > 1536000:
                raise OSError("LX response too large")
            status = response.code
            response_headers = response.headers
    except (URLError, TimeoutError, OSError):
        handler.fail(503, "LX 授权服务暂不可用")
        return True
    if internal and method == "POST" and status == 200 and json.loads(data).get("recorded"):
        handler.app.db.audit("admin", "lx_payment_recorded", json.loads(body)["id"])
    handler.send_response(status)
    handler.security_headers()
    for key in ("Content-Type", "Content-Security-Policy", "Strict-Transport-Security"):
        if key in response_headers:
            handler.send_header(key, response_headers[key])
    handler.send_header("Content-Length", str(len(data)))
    handler.end_headers()
    handler.wfile.write(data)
    return True
