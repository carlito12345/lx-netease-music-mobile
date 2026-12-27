"""Record font file references from the approved wordshub/free-font tree."""

import base64
import hashlib
import json
from pathlib import Path
import re
import sys
from urllib.parse import urlsplit


COMMIT = "8de624069342f03a78e83e81636126e37c9c7ac9"
CATALOGUE_SHA256 = "32604277dc6b100c6486a287984b5af311f2bb43fe46ece0b6ce2a647d903c7a"
LICENSE_LABELS = {"商免", "OFL-1.1", "OPL-1.1", "GPL-2.0", "GPL-3.0", "IPA-1.0"}
LICENCE_PAGE = f"https://github.com/wordshub/free-font/blob/{COMMIT}/README.md#关于授权"


def main():
    catalogue_path, tree_path, output_path = [Path(arg) for arg in sys.argv[1:]]
    catalogue_bytes = catalogue_path.read_bytes()
    if hashlib.sha256(catalogue_bytes).hexdigest() != CATALOGUE_SHA256:
        raise SystemExit("The font attribution differs from the reviewed catalogue.")
    catalogue = json.loads(base64.b64decode(json.loads(catalogue_bytes)["payload"], validate=True))
    tree = json.loads(tree_path.read_text(encoding="utf-8"))
    if tree["commit"] != COMMIT or tree["truncated"]:
        raise SystemExit("The font tree must describe the pinned upstream commit in full.")
    blobs = {item["path"]: item for item in tree["tree"] if item["type"] == "blob"}

    fonts = {}
    for entry in catalogue["plugins"]:
        if (entry["kind"] != "font" or entry.get("requiresAuthorization") is not False
                or entry.get("license") not in LICENSE_LABELS):
            continue
        path = entry.get("sourcePath", "")
        source = urlsplit(entry.get("sourceUrl", ""))
        plugin_id = entry["id"]
        blob = blobs.get(path)
        if not (blob and path.startswith("assets/font/") and Path(path).suffix.lower() in {".ttf", ".otf"}
                and re.fullmatch(r"font\.ff\.[0-9a-f]{20}", plugin_id)
                and plugin_id.endswith(hashlib.sha256(path.encode("utf-8")).hexdigest()[:20])
                and 0 < blob["size"] <= 96 * 1024 * 1024 and re.fullmatch(r"[0-9a-f]{40}", blob["sha"])):
            continue
        attribution = source.geturl() if source.scheme == "https" and source.hostname and not source.username else LICENCE_PAGE
        fonts[plugin_id] = {
            "id": plugin_id, "name": entry["name"], "kind": "font", "sdk": 1,
            "version": entry["version"], "minHost": entry["minHost"], "bytes": blob["size"],
            "license": entry["license"], "sourceUrl": attribution, "sourcePath": path,
            "declaredSource": source.geturl(),
            "category": entry["category"], "gitBlob": blob["sha"], "directFont": True,
        }
    if not fonts:
        raise SystemExit("No verified font references were found.")
    output_path.parent.mkdir(parents=True, exist_ok=True)
    document = json.dumps({"commit": COMMIT, "fonts": fonts}, ensure_ascii=False, indent=2)
    output_path.write_text(document + "\n", encoding="utf-8", newline="\n")
    print(f"Referenced {len(fonts)} original font files at {COMMIT}.")


if __name__ == "__main__":
    main()
