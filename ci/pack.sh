#!/bin/bash
# Packs both programs for download, as programs.sh has built them: dist/healfile-VERSION-x86_64-linux.tar.gz.
# The archive also has what it takes to get files back on other computers: heal.py, and the format in words.
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(sed -n 's#^curl .*/releases/download/\([^/]*\)/.*#\1#p' README.md) # the one that README.md offers
folder=healfile-$version

# No page may speak of another version.
if grep -noE 'v?[0-9]+\.[0-9]+\.[0-9]+' README.md README.ko.md FORMAT.md ci/notes.md docs/index.html | grep -vE ":v?${version#v}$"; then
  echo "error: this isn't $version" >&2
  exit 1
fi

rm -rf dist
mkdir -p "dist/$folder/python"
install -m 755 bazel-bin/protect/protect bazel-bin/restore/restore "dist/$folder"
install -m 755 python/heal.py "dist/$folder/python"
install -m 644 README.md README.ko.md FORMAT.md LICENSE NOTICE "dist/$folder"

# The archive has no source code, so the links to it lead to GitHub.
sed --in-place --regexp-extended \
  "s#\]\((ci|coilmend|healfile|protect|restore)\b#](https://github.com/WEB-0/healfile/blob/$version/\1#g" \
  "dist/$folder"/*.md

# Both programs have to run without any other file on the computer.
for program in protect restore; do
  kind=$(file --brief "dist/$folder/$program")
  echo "$program is $kind"
  [[ $kind == *static* ]]
done

# They contain parts of Rattle's library, so its notices come along, and the licenses that these name.
{
  echo "The programs protect and restore are under the license in the file LICENSE. They contain parts of Rattle's library,"
  echo "https://github.com/anthropics/rattle, so here are the notices and licenses that come with that library. They are"
  echo "also about code that isn't in these two programs. Each part begins with its path in Rattle's repository."
  echo
  cd ../rattle
  find rattle/library rattle/third_party -type f \( -name 'LICENSE*' -o -name 'COPY*' -o -name UNLICENSE -o -name AUTHORS \) |
    LC_ALL=C sort | xargs tail --verbose --lines=+1 NOTICE rattle/NOTICE
  cd "$OLDPWD"
} > "dist/$folder/THIRD_PARTY.txt"

# The same commit always makes the same archive.
cd dist
tar --create --sort=name --owner=0 --group=0 --numeric-owner --mode=go+u,go-w \
  --mtime="@$(git log -1 --format=%ct)" "$folder" | gzip --best --no-name > "$folder-x86_64-linux.tar.gz"
sha256sum "$folder"/{protect,restore} "$folder-x86_64-linux.tar.gz"
