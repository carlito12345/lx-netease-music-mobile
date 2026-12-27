from collections import deque
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from playlist_share import CODE, LIFETIME, SHORT_CODE_MISSES_PER_MINUTE, exchange


class PlaylistShareTest(unittest.TestCase):
    def test_reusable_code_ignores_private_fields_and_expires(self):
        with tempfile.TemporaryDirectory() as directory:
            db = Path(directory) / "share.sqlite3"
            status, published = exchange({"action": "create", "title": "混合歌单", "tracks": [
                {"source": "wy", "songId": "100", "name": "测试歌曲", "qualities": {"flac": True}, "filePath": "/music/private.flac"},
                {"source": "qishui", "songId": "7146240707408168993", "name": "汽水歌曲", "accountId": "private"},
            ]}, db, now=10)
            self.assertEqual(status, 200)
            self.assertRegex(published["code"], CODE)
            self.assertEqual(len(published["code"]), 10)
            request = {"action": "extract", "code": published["code"]}
            for now in (11, 12):
                status, playlist = exchange(request, db, now=now)
                self.assertEqual(status, 200)
                self.assertEqual(playlist, {"title": "混合歌单", "tracks": [
                    {"source": "wy", "songId": "100", "name": "测试歌曲", "qualities": {"flac": True}},
                    {"source": "qishui", "songId": "7146240707408168993", "name": "汽水歌曲"},
                ]})
            self.assertEqual(exchange(request, db, now=10 + LIFETIME)[0], 404)
            with self.assertRaises(ValueError):
                exchange({"action": "create", "title": "本地歌单", "tracks": [{"source": "local"}]}, db)

    def test_short_code_lookup_and_guess_limit(self):
        with tempfile.TemporaryDirectory() as directory, patch("playlist_share.short_code_misses", deque()), \
                patch("playlist_share.time.monotonic", return_value=100) as clock:
            db = Path(directory) / "share.sqlite3"
            status, published = exchange({
                "action": "create", "codeLength": 6, "title": "短码歌单",
                "tracks": [{"source": "wy", "songId": 100, "name": "测试歌曲"}],
            }, db, now=10)
            self.assertEqual(status, 200)
            self.assertEqual(len(published["code"]), 6)
            request = {"action": "extract", "code": published["code"]}
            self.assertEqual(exchange(request, db, now=11)[1]["expires"], published["expires"])
            other = "222222" if published["code"] != "222222" else "222223"
            for _ in range(SHORT_CODE_MISSES_PER_MINUTE):
                self.assertEqual(exchange({"action": "extract", "code": other}, db, now=11)[0], 404)
            self.assertEqual(exchange(request, db, now=11)[0], 429)
            clock.return_value = 160
            self.assertEqual(exchange(request, db, now=71)[0], 200)
