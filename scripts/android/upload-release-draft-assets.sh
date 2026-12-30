#!/usr/bin/env bash
set -euo pipefail

replace=false
if [[ "${1:-}" == --replace ]]; then
  replace=true
  shift
fi
release_tag=$1
release_id=$2
publish=$3
shift 3
[[ ${GITHUB_REPOSITORY:-} == 'carlito12345/lx-netease-music-mobile' ]]
[[ "$release_id" =~ ^[0-9]+$ && "$release_tag" =~ ^v[0-9]+\.[0-9]+\.[0-9]+-[0-9]+(-r[1-9][0-9]*)?$ ]]
release_api="repos/$GITHUB_REPOSITORY/releases/$release_id"

find_asset() {
  gh api --paginate "$release_api/assets?per_page=100" |
    jq -sc --arg name "$1" 'add | map(select(.name == $name)) | first // empty'
}

matches_file() {
  [[ -n "$1" ]] && jq -e --arg digest "$2" --argjson size "$3" \
    '.state == "uploaded" and .digest == $digest and .size == $size' <<< "$1" >/dev/null
}

for file in "$@"; do
  gh api "$release_api" | jq -e --arg tag "$release_tag" --argjson publish "$publish" \
    '.tag_name == $tag and .immutable != true and (.draft == true or $publish)' >/dev/null || {
    echo "Release $release_id is not editable for the requested operation on $release_tag" >&2
    exit 1
  }
  name=${file##*/}
  [[ "$name" =~ ^[A-Za-z0-9_.-]+$ ]]
  expected="sha256:$(sha256sum -- "$file" | cut -d' ' -f1)"
  size=$(wc -c < "$file")
  asset=$(find_asset "$name")
  if [[ "$replace" == true && -n "$asset" ]] && ! matches_file "$asset" "$expected" "$size"; then
    asset_id=$(jq -er '.id | numbers' <<< "$asset")
    [[ "$asset_id" =~ ^[0-9]+$ ]]
    gh api --method DELETE "repos/$GITHUB_REPOSITORY/releases/assets/$asset_id"
    asset=''
  fi
  if [[ -z "$asset" ]]; then
    echo "Uploading $name to Release $release_id"
    if ! asset=$(curl --silent --show-error --fail --proto '=https' --connect-timeout 15 --max-time 180 \
      --retry 3 --retry-connrefused -H "Authorization: Bearer $GH_TOKEN" \
      -H 'Accept: application/vnd.github+json' -H 'Content-Type: application/octet-stream' \
      -H 'X-GitHub-Api-Version: 2022-11-28' --data-binary "@$file" \
      "https://uploads.github.com/$release_api/assets?name=$name"); then
      asset=$(find_asset "$name")
    fi
  fi
  if ! matches_file "$asset" "$expected" "$size"; then
    echo "GitHub could not confirm the uploaded bytes for $name" >&2
    exit 1
  fi
  printf 'Verified Release asset %s (%s)\n' "$name" "$expected"
done
