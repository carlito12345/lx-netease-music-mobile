"""Copy the inventoried Gitee plugin bytes into the app repository."""

from concurrent.futures import ThreadPoolExecutor, as_completed
import hashlib
import json
from pathlib import Path
import re
import shutil
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlsplit
from urllib.request import Request, urlopen


ROOT = Path("plugins")
CATALOGUE_REPO = "lx-music-plugins"
GITEE = "https://raw.giteeusercontent.com/carlito12345"
HOSTS = {"gitee.com", "raw.giteeusercontent.com"}


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def still_valid(path, row):
    return path.is_file() and path.stat().st_size == row["bytes"] and digest(path) == row["sha256"]


def download(row):
    relative = [row["ref"], *row["path"].split("/")]
    if (row["repository"] != CATALOGUE_REPO or not 0 < row["bytes"] <= 100 * 1024 * 1024
            or not re.fullmatch(r"[0-9a-f]{64}", row["sha256"])
            or any(piece in {".", ".."} or not re.fullmatch(r"[A-Za-z0-9_.-]+", piece) for piece in relative)):
        raise ValueError("Invalid package address in the mirror inventory")
    target = ROOT.joinpath(*relative)
    if still_valid(target, row):
        return row["bytes"]
    target.parent.mkdir(parents=True, exist_ok=True)
    pending = target.with_suffix(target.suffix + ".pending")
    encoded = "/".join(quote(chunk, safe="") for chunk in relative[1:])
    url = f"{GITEE}/{CATALOGUE_REPO}/raw/{relative[0]}/{encoded}"
    request = Request(url, headers={"User-Agent": "LX-Music verified plugin mirror", "Accept-Encoding": "identity"})
    for attempt in range(3):
        try:
            total, checksum = 0, hashlib.sha256()
            with urlopen(request, timeout=25) as response, pending.open("wb") as stream:
                origin = urlsplit(response.geturl())
                if origin.scheme != "https" or origin.hostname not in HOSTS:
                    raise ValueError("Unexpected Gitee asset redirect")
                for chunk in iter(lambda: response.read(256 * 1024), b""):
                    total += len(chunk)
                    if total > row["bytes"]:
                        raise ValueError("Asset exceeds the signed catalogue size")
                    checksum.update(chunk)
                    stream.write(chunk)
            if total != row["bytes"] or checksum.hexdigest() != row["sha256"]:
                raise ValueError("Asset does not match the signed catalogue digest and size")
            pending.replace(target)
            return total
        except (TimeoutError, URLError, ConnectionError) as error:
            if attempt == 2 or isinstance(error, HTTPError) and error.code < 500 and error.code != 429:
                raise
            time.sleep(2 ** attempt)
        finally:
            pending.unlink(missing_ok=True)
    raise AssertionError("Download attempt did not complete")


def main():
    plan_path, catalogue_path = (Path(arg) for arg in sys.argv[1:])
    plan = json.loads(plan_path.read_text(encoding="utf-8"))
    if digest(catalogue_path) != plan["catalogue_sha256"]:
        raise SystemExit("The signed catalogue bytes differ from the mirror inventory.")
    rows = plan["files"]
    print(f"Syncing {len(rows)} files from Gitee", flush=True)
    errors = []
    with ThreadPoolExecutor(max_workers=3) as pool:
        transfers = {pool.submit(download, row): row["path"] for row in rows}
        for result in as_completed(transfers):
            try:
                result.result()
            except (OSError, ValueError) as error:
                errors.append(f"{transfers[result]} ({type(error).__name__})")
    if errors:
        raise SystemExit(f"{len(errors)} failed transfers\n" + "\n".join(errors[:8]))

    release_catalogue = ROOT / "master" / "catalog-v1.json"
    release_catalogue.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(catalogue_path, release_catalogue)
    shutil.copyfile(plan_path, ROOT / "manifest.json")
    print(f"Verified {len(rows)} files for catalogue {plan['revision']}.", flush=True)


if __name__ == "__main__":
    main()
