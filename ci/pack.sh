#!/bin/bash
# Packs both programs for download, as programs.sh has built them: dist/healfile-VERSION-x86_64-linux.tar.gz.
# The archive also has what it takes to get files back on other computers: heal.py, and the format in words.
set -euo pipefail
cd "$(dirname "$0")/.."
folder=healfile-$(git describe --tags --always) # the tag, or a commit without one

rm -rf dist
mkdir -p "dist/$folder/python"
install -m 755 bazel-bin/protect/protect bazel-bin/restore/restore "dist/$folder"
install -m 755 python/heal.py "dist/$folder/python"
install -m 644 README.md README.ko.md FORMAT.md LICENSE NOTICE "dist/$folder"

# The programs contain parts of Rattle's library, so its notices come along, and the licenses that they name.
(
  cd ../rattle
  find rattle/library rattle/third_party -type f \( -name 'LICENSE*' -o -name 'COPY*' -o -name UNLICENSE -o -name AUTHORS \) |
    LC_ALL=C sort | xargs tail --verbose --lines=+1 NOTICE rattle/NOTICE
) > "dist/$folder/THIRD_PARTY.txt"

# The same files always make the same archive.
cd dist
tar --create --sort=name --owner=0 --group=0 --numeric-owner --mtime="@$(git log -1 --format=%ct)" "$folder" |
  gzip --best --no-name > "$folder-x86_64-linux.tar.gz"
sha256sum "$folder"/{protect,restore} "$folder-x86_64-linux.tar.gz"
