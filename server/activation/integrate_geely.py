"""Prepare the LX extension against a copy of the running authorization center."""

import argparse
import os
import tempfile
from pathlib import Path


HERE = Path(__file__).resolve().parent
NAV = '        <a href="#lx-orders" aria-controls="page-lx-orders">LX 车机订单</a>\n'
PANEL = """      <div id="page-lx-orders" class="admin-page" hidden>
        <section class="panel table-panel" aria-labelledby="lx-orders-heading">
          <div class="panel-title">
            <div><h2 id="lx-orders-heading">LX-N Music 车机订单</h2><p>核对微信到账金额和付款备注，再登记永久授权。</p></div>
            <button id="lx-orders-refresh" type="button" class="ghost">刷新</button>
          </div>
          <p id="lx-orders-status" role="status"></p>
          <div class="table-wrap"><table><thead><tr><th>订单号</th><th>VIN 尾号</th><th>金额</th><th>试用截止</th><th>状态</th><th>操作</th></tr></thead><tbody id="lx-orders"></tbody></table></div>
        </section>
      </div>
"""
DIALOG = """  <dialog id="lx-payment-dialog">
    <h2>登记微信到账</h2>
    <p id="lx-payment-label"></p>
    <form id="lx-payment-form" class="form-grid">
      <label class="wide">微信支付交易单号<input name="trade" autocomplete="off" inputmode="numeric" pattern="[0-9]{16,64}" minlength="16" maxlength="64" required></label>
      <label class="wide">实收金额（元）<input name="amount" type="number" min="0.01" step="0.01" inputmode="decimal" required></label>
      <p id="lx-payment-error" class="error wide" role="alert"></p>
      <div class="dialog-actions wide"><button type="submit">确认到账并永久解锁</button><button id="lx-payment-cancel" type="button" class="ghost">取消</button></div>
    </form>
  </dialog>
"""


def replace_once(source, marker, value):
    if source.count(marker) != 1:
        raise ValueError("Authorization center source differs at " + marker.strip())
    return source.replace(marker, value, 1)


def prepare(root):
    server_path = root / "server.py"
    index_path = root / "static/index.html"
    server = server_path.read_text(encoding="utf-8")
    index = index_path.read_text(encoding="utf-8")
    if "import handle_lx" not in server:
        imports = "    from workspace_access import handle_workspace\n"
        server = replace_once(server, imports, imports +
                              "\ntry:\n    from .geely_bridge import handle_lx\n"
                              "except ImportError:\n    from geely_bridge import handle_lx\n")
        marker = "            if handle_workspace(self):\n"
        if server.count(marker) != 2:
            raise ValueError("Expected the existing GET and POST hooks")
        server = server.replace(marker, "            if handle_lx(self) or handle_workspace(self):\n")
    if 'id="page-lx-orders"' not in index:
        nav = '        <a href="#store"'
        index = replace_once(index, nav, NAV + nav)
        page = '      <div id="page-store"'
        index = replace_once(index, page, PANEL + page)
        dialog = '  <dialog id="paid-dialog">'
        index = replace_once(index, dialog, DIALOG + dialog)
        script = '  <script src="/geely-auth/admin/store.js" defer></script>'
        index = replace_once(index, script, script + '\n  <script src="/geely-auth/admin/lx-orders.js" defer></script>')
    compile(server, str(server_path), "exec")
    return {
        server_path: server,
        index_path: index,
        root / "geely_bridge.py": (HERE / "geely_bridge.py").read_text(encoding="utf-8"),
        root / "playlist_share.py": (HERE / "playlist_share.py").read_text(encoding="utf-8"),
        root / "static/lx-orders.js": (HERE / "lx-orders.js").read_text(encoding="utf-8"),
    }


def install(changes, root, backup):
    backup.mkdir(mode=0o700)
    for path, new in changes.items():
        if path.exists():
            copy = backup / path.relative_to(root)
            copy.parent.mkdir(parents=True, exist_ok=True)
            copy.write_bytes(path.read_bytes())
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as temp:
            temp.write(new)
        os.replace(temp.name, path)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path)
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--backup", type=Path)
    args = parser.parse_args()
    changes = prepare(args.root)
    if args.apply:
        if args.backup is None:
            parser.error("--apply requires a fresh --backup directory")
        install(changes, args.root, args.backup)
    else:
        for path, new in changes.items():
            previous = path.read_text(encoding="utf-8") if path.exists() else ""
            if new != previous:
                print("Ready to update", path.relative_to(args.root))
