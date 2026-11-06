#!/bin/sh
set -eu

base=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)
center=$(CDPATH='' cd -- "$base/../geely-auth" && pwd)
backup="$base/backup-$(date +%Y%m%d-%H%M%S)"
local_url=http://127.0.0.1:8791/geely-auth

curl -fsS --max-time 5 http://127.0.0.1:18796/v1/time >/dev/null
python3 "$base/source/integrate_geely.py" "$center"
sudo -v
python3 "$base/source/integrate_geely.py" "$center" --apply --backup "$backup"

healthy() {
    curl -fsS --max-time 3 "$local_url/health" >/dev/null &&
    curl -fsS --max-time 3 "$local_url/lx/v1/time" >/dev/null &&
    [ "$(curl -sS --max-time 3 -o /dev/null -w '%{http_code}' "$local_url/admin/api/lx/orders")" = 401 ]
}

if sudo /bin/systemctl restart geely-auth; then
    for attempt in 1 2 3 4 5; do
        if healthy; then
            echo "LX vehicle orders are enabled in the Geely authorization center."
            exit 0
        fi
        sleep 1
    done
fi

echo "LX startup checks failed. Restoring the previous Geely authorization service." >&2
cp "$backup/server.py" "$center/server.py"
cp "$backup/static/index.html" "$center/static/index.html"
sudo /bin/systemctl restart geely-auth
exit 1
