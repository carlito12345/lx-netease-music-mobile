"""Short-lived, reusable codes for playlist metadata."""

from collections import deque
from contextlib import closing, nullcontext
import json
import os
from pathlib import Path
import re
import secrets
import sqlite3
from threading import Lock
import time
from urllib.parse import urlsplit


ROUTE = "/geely-auth/lx/playlist-share"
ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
SHORT_CODE_LENGTH = 6
LEGACY_CODE_LENGTH = 10
CODE = re.compile(f"(?:[{ALPHABET}]{{{SHORT_CODE_LENGTH}}}|[{ALPHABET}]{{{LEGACY_CODE_LENGTH}}})")
SHORT_CODE_MISSES_PER_MINUTE = 20
short_code_misses = deque()
short_code_lock = Lock()
LIFETIME = 24 * 60 * 60
MAX_BODY = 384 * 1024
MAX_TRACKS = 500
DB = Path(os.environ.get(
    "LX_PLAYLIST_SHARE_DB",
    Path(__file__).resolve().parent.parent / "lx-activation/private/playlist-share.sqlite3",
))
SOURCES = {"wy", "tx", "kw", "kg", "mg", "git", "qishui"}
ID = re.compile(r"[A-Za-z0-9_.:-]{1,128}")
QUALITY = {"128k", "320k", "flac", "hires", "atmos", "atmos_plus", "master", "flac24bit", "flac32bit"}


def clean_track(row):
    if not isinstance(row, dict) or row.get("source") not in SOURCES:
        raise ValueError("歌单含无效曲目")
    clean = {"source": row["source"]}
    for key in ("songId", "albumId", "albumMid", "mediaMid", "hash", "copyrightId"):
        value = row.get(key)
        if type(value) is int and 0 < value < 2**53:
            clean[key] = value
        elif isinstance(value, str) and ID.fullmatch(value):
            clean[key] = value
    for key, limit in (("name", 300), ("singer", 300), ("album", 300), ("duration", 16)):
        value = row.get(key)
        if isinstance(value, str):
            clean[key] = value.strip()[:limit]
    if not clean.get("songId") or not clean.get("name"):
        raise ValueError("歌单含无效曲目")
    if row["source"] == "qishui" and not str(clean["songId"]).isdigit():
        raise ValueError("汽水曲目编号无效")
    if type(row.get("numericId")) is int and 0 < row["numericId"] < 2**53:
        clean["numericId"] = row["numericId"]
    cover = row.get("cover")
    if isinstance(cover, str) and len(cover) <= 1024 and re.fullmatch(
        r"https://[A-Za-z0-9.-]+/[^\s\\]*", cover
    ):
        clean["cover"] = cover
    qualities = row.get("qualities")
    if isinstance(qualities, dict):
        clean["qualities"] = {
            quality: value for quality, value in qualities.items()
            if quality in QUALITY and (value is True or isinstance(value, str) and ID.fullmatch(value))
        }
    return clean


def exchange(payload, db=DB, now=None):
    if not isinstance(payload, dict):
        raise ValueError("分享请求无效")
    now = int(time.time()) if now is None else now
    action = payload.get("action")
    if action == "create":
        code_length = payload.get("codeLength", LEGACY_CODE_LENGTH)
        if type(code_length) is not int or code_length not in (SHORT_CODE_LENGTH, LEGACY_CODE_LENGTH):
            raise ValueError("分享码长度无效")
        title, tracks = payload.get("title"), payload.get("tracks")
        if not isinstance(title, str) or not title.strip() or not isinstance(tracks, list) or not 1 <= len(tracks) <= MAX_TRACKS:
            raise ValueError("请输入歌单名并选择 1 至 500 首可分享歌曲")
        content = {"title": title.strip()[:120], "tracks": [clean_track(row) for row in tracks]}
        data = json.dumps(content, ensure_ascii=False, separators=(",", ":"))
        if len(data.encode()) > MAX_BODY:
            raise ValueError("歌单内容过长")
    elif action == "extract":
        code = payload.get("code")
        if not isinstance(code, str) or not CODE.fullmatch(code):
            raise ValueError("分享码格式无效")
    else:
        raise ValueError("分享请求无效")

    with closing(sqlite3.connect(db, timeout=5)) as conn, conn:
        conn.execute("CREATE TABLE IF NOT EXISTS share (code TEXT PRIMARY KEY, expires INTEGER NOT NULL, data TEXT NOT NULL)")
        if action == "extract":
            short = len(code) == SHORT_CODE_LENGTH
            # One shared budget also limits distributed guessing without trusting proxy headers.
            with short_code_lock if short else nullcontext():
                checked_at = time.monotonic()
                if short:
                    while short_code_misses and short_code_misses[0] <= checked_at - 60:
                        short_code_misses.popleft()
                    if len(short_code_misses) >= SHORT_CODE_MISSES_PER_MINUTE:
                        return 429, {"error": "尝试次数过多，请稍后再试"}
                row = conn.execute("SELECT data, expires FROM share WHERE code = ? AND expires > ?", (code, now)).fetchone()
                if row:
                    result = json.loads(row[0])
                    if short:
                        result["expires"] = row[1]
                    return 200, result
                if short:
                    short_code_misses.append(checked_at)
                return 404, {"error": "分享码不存在或已过期"}
        conn.execute("DELETE FROM share WHERE expires <= ?", (now,))
        if conn.execute("SELECT count(*) FROM share").fetchone()[0] >= 512:
            return 503, {"error": "分享服务繁忙，请稍后重试"}
        while True:
            code = "".join(secrets.choice(ALPHABET) for _ in range(code_length))
            if conn.execute("INSERT OR IGNORE INTO share VALUES (?, ?, ?)", (code, now + LIFETIME, data)).rowcount:
                return 200, {"code": code, "expires": now + LIFETIME}


def handle_playlist_share(handler):
    if urlsplit(handler.path).path != ROUTE:
        return False
    try:
        if handler.command == "GET":
            status, result = 200, {"enabled": True}
        elif handler.command == "POST":
            size = int(handler.headers.get("Content-Length", "0"))
            if not 2 <= size <= MAX_BODY or handler.headers.get_content_type() != "application/json":
                raise ValueError("分享请求大小或格式无效")
            status, result = exchange(json.loads(handler.rfile.read(size)))
        else:
            status, result = 405, {"error": "请求方式不支持"}
    except (ValueError, TypeError, UnicodeError):
        status, result = 400, {"error": "歌单分享数据或分享码无效"}
    except sqlite3.Error:
        status, result = 503, {"error": "分享服务暂不可用"}
    data = json.dumps(result, ensure_ascii=False).encode("utf-8")
    handler.send_response(status)
    handler.security_headers()
    handler.send_header("Cache-Control", "no-store")
    handler.send_header("Content-Type", "application/json; charset=utf-8")
    handler.send_header("Content-Length", str(len(data)))
    handler.end_headers()
    handler.wfile.write(data)
    return True
