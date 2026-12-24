#!/bin/bash
# Puts the toolchain of toolchain.env next to this repository, in ../rattle.
# With the word "source", it gets only the official source, and no compiler.
# Adapted from https://github.com/iluebbe/coilmend (Apache-2.0).
set -euo pipefail
cd "$(dirname "$0")/.."
source ci/toolchain.env
rattle=$(realpath -m ../rattle)

if [ ! -e "$rattle" ]; then
  git init --quiet "$rattle"
  git -C "$rattle" fetch --quiet --depth 1 https://github.com/anthropics/rattle.git "$RATTLE_COMMIT"
  git -C "$rattle" checkout --quiet --detach FETCH_HEAD
fi
if [ "$(git -C "$rattle" rev-parse HEAD)" != "$RATTLE_COMMIT" ]; then
  echo "error: $rattle is not at commit $RATTLE_COMMIT" >&2
  exit 1
fi
[ "${1:-}" != source ] || exit 0

# Downloads URL, unpacks it with a command, and keeps it as FILE only if its hash is right.
get() {
  local url=$1 unpack=$2 sha256=$3 file=$4
  if [ ! -e "$file" ]; then
    mkdir -p "$(dirname "$file")"
    curl --fail --silent --show-error --location "$url" | $unpack > "$file.new"
    echo "$sha256  $file.new" | sha256sum --check --quiet
    chmod +x "$file.new"
    mv "$file.new" "$file"
  fi
  echo "$sha256  $file" | sha256sum --check --quiet
}
get "$RATTLE_URL" "zstd --decompress --quiet" "$RATTLE_SHA256" "$rattle/rattle/build/rattle"

# GitHub's machines have a bazel command already, but not always the same one.
if [ "${GITHUB_PATH:-}" ] || ! command -v bazel > /dev/null; then
  get "$BAZELISK_URL" cat "$BAZELISK_SHA256" "$rattle/bin/bazel"
  if [ "${GITHUB_PATH:-}" ]; then
    echo "$rattle/bin" >> "$GITHUB_PATH"
  else
    echo "Add $rattle/bin to your PATH."
  fi
fi

echo "common --override_module=rattle=$rattle/rattle" > user.bazelrc
