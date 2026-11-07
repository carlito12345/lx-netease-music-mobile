import base64
import binascii
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path
from urllib.parse import urlsplit

from cryptography.exceptions import InvalidSignature, InvalidTag
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec, padding, rsa
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from flask import Flask, abort, jsonify, request, send_from_directory


TRIAL_SECONDS = 72 * 3600
LEASE_SECONDS = 3600
REQUEST_WINDOW = 300
ENVELOPE_DOMAIN = b"LX-ACTIVATION-1"
REPLY_DOMAIN = b"LX-LICENSE-1"
VIN = re.compile(r"[A-HJ-NPR-Z0-9]{17}", re.ASCII)
SCHEMA = """
CREATE TABLE IF NOT EXISTS vehicles (
    vin_id TEXT PRIMARY KEY, device TEXT UNIQUE NOT NULL, last_four TEXT NOT NULL,
    started_at INTEGER NOT NULL, trial_ends INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS nonces (
    nonce TEXT PRIMARY KEY, expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS nonce_expiry ON nonces(expires);
CREATE TABLE IF NOT EXISTS checkout (
    token_hash TEXT PRIMARY KEY, vin_id TEXT NOT NULL REFERENCES vehicles,
    expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS checkout_expiry ON checkout(expires);
CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY, vin_id TEXT UNIQUE NOT NULL REFERENCES vehicles,
    amount INTEGER NOT NULL CHECK(amount > 0), created_at INTEGER NOT NULL,
    paid_at INTEGER, wechat_trade TEXT UNIQUE
);
"""


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def encode(data):
    return base64.b64encode(data).decode("ascii")


def decode(text):
    return base64.b64decode(text, validate=True)


def load_rsa(path):
    key = serialization.load_pem_private_key(Path(path).read_bytes(), password=None)
    if not isinstance(key, rsa.RSAPrivateKey) or key.key_size < 2048:
        raise ValueError("Expected an RSA key of at least 2048 bits")
    return key


@contextmanager
def transaction(db):
    conn = sqlite3.connect(db, timeout=10)
    conn.row_factory = sqlite3.Row
    try:
        conn.execute("PRAGMA foreign_keys = ON")
        conn.execute("BEGIN IMMEDIATE")
        with conn:
            yield conn
    finally:
        conn.close()


def open_database(db):
    fd = os.open(db, os.O_CREAT | os.O_RDWR, 0o600)
    os.close(fd)
    with transaction(db) as conn:
        conn.executescript(SCHEMA)


def confirm_payment(db, order_id, amount, wechat_trade):
    """Operator calls this after verifying a matching incoming payment in WeChat."""
    if not re.fullmatch(r"LX[A-F0-9]{12}", order_id) or not re.fullmatch(r"[0-9]{16,64}", wechat_trade):
        raise ValueError("订单号或微信支付交易单号格式错误")
    with transaction(db) as conn:
        order = conn.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
        if order is None:
            raise ValueError("找不到订单")
        if order["amount"] != amount:
            raise ValueError("到账金额与订单金额不符")
        if order["wechat_trade"] == wechat_trade:
            return False
        if order["paid_at"] is not None:
            raise ValueError("该订单已经确认")
        used = conn.execute("SELECT 1 FROM orders WHERE wechat_trade = ?", (wechat_trade,)).fetchone()
        if used:
            raise ValueError("此微信交易已经用于其他订单")
        conn.execute("UPDATE orders SET paid_at = ?, wechat_trade = ? WHERE id = ?",
                     (int(time.time()), wechat_trade, order_id))
        return True


def receive_envelope(envelope, wrap_key, now):
    public_der = decode(envelope["device"])
    public_key = serialization.load_der_public_key(public_der)
    if not isinstance(public_key, ec.EllipticCurvePublicKey) or not isinstance(public_key.curve, ec.SECP256R1):
        raise ValueError("Expected P-256 device key")
    if public_der != public_key.public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo):
        raise ValueError("Expected canonical public key")
    wrapped = decode(envelope["key"])
    iv = decode(envelope["iv"])
    ciphertext = decode(envelope["body"])
    aad = ENVELOPE_DOMAIN + b"\n" + public_der
    public_key.verify(decode(envelope["signature"]), aad + wrapped + iv + ciphertext, ec.ECDSA(hashes.SHA256()))
    key = wrap_key.decrypt(wrapped, padding.OAEP(mgf=padding.MGF1(hashes.SHA256()), algorithm=hashes.SHA256(), label=None))
    if len(key) != 32 or len(iv) != 12:
        raise ValueError("Invalid encryption parameters")
    payload = json.loads(AESGCM(key).decrypt(iv, ciphertext, aad))
    vin = payload.get("vin")
    nonce = payload["nonce"]
    issued_at = payload["issuedAt"]
    op = payload["op"]
    if (not re.fullmatch(r"[0-9a-f]{32}", nonce)
            or type(issued_at) is not int or abs(now - issued_at) > REQUEST_WINDOW
            or op not in ("bind", "bind_after_trial", "status", "checkout")
            or (vin is None and op in ("bind", "bind_after_trial"))
            or (vin is not None and (not VIN.fullmatch(vin) or len(set(vin)) < 2))):
        raise ValueError("Invalid activation request")
    return sha256(public_der), vin, nonce, issued_at, op


def create_app(env=None, clock=time.time):
    env = os.environ if env is None else env
    origin = env["LX_ACTIVATION_ORIGIN"].rstrip("/")
    parsed = urlsplit(origin)
    if (parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password
            or not re.fullmatch(r"(?:/[A-Za-z0-9_-]+)*", parsed.path) or parsed.query or parsed.fragment):
        raise ValueError("LX_ACTIVATION_ORIGIN must be an HTTPS base URL")
    db = env["LX_ACTIVATION_DB"]
    vin_key = Path(env["LX_VIN_KEY_FILE"]).read_bytes()
    wrap_key = load_rsa(env["LX_WRAP_KEY_FILE"])
    sign_key = load_rsa(env["LX_SIGN_KEY_FILE"])
    if len(vin_key) != 32 or wrap_key.public_key().public_numbers() == sign_key.public_key().public_numbers():
        raise ValueError("Use separate encryption, signature and VIN keys")
    price = int(env.get("LX_PRICE_FEN", "3000"))
    if not 0 < price <= 100000:
        raise ValueError("Invalid activation price")
    qr_file = env.get("LX_WECHAT_QR_FILE")
    admin_key_file = env.get("LX_ADMIN_BRIDGE_FILE")
    admin_key = Path(admin_key_file).read_bytes().hex() if admin_key_file else None
    if admin_key is not None and len(admin_key) != 64:
        raise ValueError("Expected a 32-byte admin bridge key")
    qr_uri = None
    if qr_file:
        with open(qr_file, "rb") as file:
            qr = file.read(1048577)
        mime = "image/png" if qr.startswith(b"\x89PNG\r\n\x1a\n") else (
            "image/jpeg" if qr.startswith(b"\xff\xd8\xff") else None)
        if not mime or len(qr) > 1048576:
            raise ValueError("Expected a PNG or JPEG payment QR of at most 1 MiB")
        qr_uri = f"data:{mime};base64,{encode(qr)}"
    open_database(db)
    app = Flask(__name__, static_folder=None)
    app.config["MAX_CONTENT_LENGTH"] = 8192

    @app.after_request
    def headers(response):
        response.headers.update({
            "Cache-Control": "no-store",
            "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; img-src data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
            "Referrer-Policy": "no-referrer",
            "Strict-Transport-Security": "max-age=31536000",
            "X-Content-Type-Options": "nosniff",
        })
        return response

    @app.get("/v1/time")
    def server_time():
        return jsonify(now=int(clock()))

    @app.post("/v1/device")
    def device():
        now = int(clock())
        try:
            fingerprint, vin, nonce, issued_at, op = receive_envelope(request.get_json(), wrap_key, now)
        except (AttributeError, IndexError, KeyError, TypeError, ValueError, binascii.Error, InvalidSignature, InvalidTag):
            abort(400)
        vin_id = hmac.new(vin_key, b"LX-VIN-1\n" + vin.encode("ascii"), hashlib.sha256).hexdigest() if vin else None
        result = {"device": fingerprint, "nonce": nonce, "now": now, "state": "unbound"}
        with transaction(db) as conn:
            conn.execute("DELETE FROM nonces WHERE expires < ?", (now,))
            if not conn.execute("INSERT OR IGNORE INTO nonces VALUES (?, ?)",
                                (nonce, issued_at + REQUEST_WINDOW)).rowcount:
                abort(409)
            if vin_id is None:
                vehicle = conn.execute("SELECT * FROM vehicles WHERE device = ?", (fingerprint,)).fetchone()
            else:
                rows = conn.execute("SELECT * FROM vehicles WHERE vin_id = ? OR device = ?",
                                    (vin_id, fingerprint)).fetchall()
                vehicle = rows[0] if len(rows) == 1 and rows[0]["device"] == fingerprint and rows[0]["vin_id"] == vin_id else None
                if rows and vehicle is None:
                    result["state"] = "conflict"
                elif vehicle is None and op in ("bind", "bind_after_trial"):
                    trial_end = now + TRIAL_SECONDS if op == "bind" else now
                    conn.execute("INSERT INTO vehicles VALUES (?, ?, ?, ?, ?)",
                                 (vin_id, fingerprint, vin[-4:], now, trial_end))
                    vehicle = conn.execute("SELECT * FROM vehicles WHERE vin_id = ?", (vin_id,)).fetchone()
            if vehicle is not None:
                vin_id = vehicle["vin_id"]
                order = conn.execute("SELECT paid_at, amount FROM orders WHERE vin_id = ?", (vin_id,)).fetchone()
                paid = order is not None and order["paid_at"] is not None
                trial_end = vehicle["trial_ends"]
                state = "paid" if paid else ("trial" if trial_end > now else "expired")
                lease_until = now + LEASE_SECONDS if paid else min(now + LEASE_SECONDS, trial_end)
                result.update(state=state, vinLastFour=vehicle["last_four"], trialEnds=trial_end,
                              leaseUntil=lease_until, priceFen=order["amount"] if order else price,
                              shopAvailable=bool(qr_uri))
                if op == "checkout" and not paid and qr_uri:
                    token = secrets.token_urlsafe(32)
                    conn.execute("DELETE FROM checkout WHERE expires <= ?", (now,))
                    conn.execute("INSERT INTO checkout VALUES (?, ?, ?)",
                                 (sha256(token.encode()), vin_id, now + 1200))
                    result["checkoutUrl"] = origin + "/shop#" + token
        data = json.dumps(result, separators=(",", ":")).encode()
        signature = sign_key.sign(REPLY_DOMAIN + b"\n" + data, padding.PKCS1v15(), hashes.SHA256())
        return jsonify(payload=encode(data), signature=encode(signature))

    @app.get("/shop")
    def shop():
        return send_from_directory(Path(__file__).parent / "shop", "index.html")

    @app.get("/shop/<any(shop.css,shop.js):asset>")
    def shop_asset(asset):
        return send_from_directory(Path(__file__).parent / "shop", asset)

    @app.post("/shop/api")
    def shop_api():
        body = request.get_json()
        if not isinstance(body, dict):
            abort(400)
        token = body.get("token")
        op = body.get("op")
        if not isinstance(token, str) or not re.fullmatch(r"[-_A-Za-z0-9]{43}", token) or op not in ("status", "create"):
            abort(400)
        now = int(clock())
        with transaction(db) as conn:
            vehicle = conn.execute(
                "SELECT v.* FROM checkout c JOIN vehicles v USING(vin_id) WHERE c.token_hash = ? AND c.expires > ?",
                (sha256(token.encode()), now)).fetchone()
            if vehicle is None:
                return jsonify(state="invalid"), 403
            vin_id = vehicle["vin_id"]
            order = conn.execute("SELECT * FROM orders WHERE vin_id = ?", (vin_id,)).fetchone()
            if order is None and op == "create" and qr_uri:
                order_id = "LX" + secrets.token_hex(6).upper()
                conn.execute("INSERT INTO orders(id, vin_id, amount, created_at) VALUES (?, ?, ?, ?)",
                             (order_id, vin_id, price, now))
                order = conn.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
            result = {"vinLastFour": vehicle["last_four"], "amount": order["amount"] if order else price}
            if order and order["paid_at"] is not None:
                return jsonify(state="paid", order=order["id"], **result)
            if order and qr_uri:
                if op == "create" or body.get("includeQr") is True:
                    result["qr"] = qr_uri
                return jsonify(state="pending", order=order["id"], **result)
            return jsonify(state="ready" if qr_uri else "unavailable", **result)

    def require_admin_bridge():
        provided = request.headers.get("Authorization", "")
        if (not admin_key or request.remote_addr != "127.0.0.1"
                or not hmac.compare_digest(provided.encode(), ("Bearer " + admin_key).encode())):
            abort(404)

    @app.get("/internal/orders")
    def admin_orders():
        require_admin_bridge()
        with transaction(db) as conn:
            rows = conn.execute(
                "SELECT o.id, o.amount, o.created_at, o.paid_at, v.last_four, v.trial_ends "
                "FROM vehicles v LEFT JOIN orders o USING(vin_id) "
                "ORDER BY CASE WHEN o.id IS NOT NULL AND o.paid_at IS NULL THEN 0 "
                "WHEN o.paid_at IS NOT NULL THEN 2 ELSE 1 END, v.started_at DESC LIMIT 100"
            ).fetchall()
        return jsonify(orders=[dict(row) for row in rows], now=int(clock()))

    @app.post("/internal/orders/confirm")
    def admin_confirm():
        require_admin_bridge()
        body = request.get_json()
        if (not isinstance(body, dict) or not isinstance(body.get("id"), str)
                or type(body.get("amount")) is not int or not isinstance(body.get("wechatTrade"), str)):
            abort(400)
        try:
            recorded = confirm_payment(db, body["id"], body["amount"], body["wechatTrade"])
        except ValueError as error:
            return jsonify(error=str(error)), 400
        return jsonify(ok=True, recorded=recorded)

    return app
