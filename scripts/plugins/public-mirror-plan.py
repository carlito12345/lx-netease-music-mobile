"""Pin the owner's catalogue and inventory its authorized non-font packages."""

import base64
import hashlib
import json
from pathlib import Path
import re
from urllib.parse import urlsplit
import sys


CATALOGUE_SHA256 = "32604277dc6b100c6486a287984b5af311f2bb43fe46ece0b6ce2a647d903c7a"
OWNER = "carlito12345"
REPO = "lx-music-plugins"
KINDS = {"theme", "lyrics", "visual", "equalizer"}


def main():
    catalogue_file, plan_file = (Path(arg) for arg in sys.argv[1:])
    data = catalogue_file.read_bytes()
    if hashlib.sha256(data).hexdigest() != CATALOGUE_SHA256:
        raise SystemExit("The Gitee catalogue has changed. Review the new catalogue before mirroring it.")
    envelope = json.loads(data)
    catalogue = json.loads(base64.b64decode(envelope["payload"], validate=True))
    files = {}
    attribution = {}
    for entry in catalogue["plugins"]:
        if entry["kind"] not in KINDS or entry.get("requiresAuthorization"):
            continue
        group = []
        for part in entry.get("parts") or [entry]:
            url = urlsplit(part["url"])
            segments = url.path.strip("/").split("/")
            if (url.scheme != "https" or url.netloc not in {"gitee.com", "raw.giteeusercontent.com"}
                    or url.query or url.fragment or len(segments) < 5 or segments[:3] != [OWNER, REPO, "raw"]
                    or any(value in {".", ".."} or not re.fullmatch(r"[A-Za-z0-9_.-]+", value) for value in segments[3:])):
                raise SystemExit(f"Unexpected upstream path for {entry['id']}.")
            group.append({"repository": REPO, "ref": segments[3], "path": "/".join(segments[4:]),
                          "sha256": part["sha256"], "bytes": part["bytes"]})
        for file in group:
            key = file["ref"], file["path"]
            previous = files.setdefault(key, dict(file, plugins=[]))
            if any(previous[field] != value for field, value in file.items()):
                raise SystemExit(f"Conflicting data in the catalogue for {key!r}.")
            if entry["id"] not in previous["plugins"]:
                previous["plugins"].append(entry["id"])
        attribution[entry["id"]] = {"kind": entry["kind"], "license": entry.get("license"),
                                    "source": entry.get("sourceUrl")}
    plan = {"revision": catalogue["revision"], "catalogue_sha256": CATALOGUE_SHA256,
            "attribution": attribution, "files": list(files.values())}
    plan_file.write_text(json.dumps(plan, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Prepared {len(attribution)} non-font plugins and {len(files)} files.", flush=True)


if __name__ == "__main__":
    main()
