#!/bin/bash
# Checks the promises about the format once more, without the Rattle compiler. It needs antt and antt-core, built
# from ../rattle/antt. The second one checks everything again with a small kernel that is itself proved.
#
# Nothing in the code rests on these theorems, so a build doesn't notice if one of them says less than before.
# So this also compares them, and every definition that they mention, with the hashes in promises.txt.
# After a change that you mean to make, let `ci/format.sh --update` write that file anew.
set -euo pipefail
cd "$(dirname "$0")/.."
repository=$PWD
work=$(mktemp -d)
trap 'rm -r "$work"' EXIT
export ANTT_CACHE_DIR=$work/cache
mkdir -p "$work"/src/{coilmend,healfile/crate/proofs} "$ANTT_CACHE_DIR"

# The names have to be those that they have in a build.
cp -r coilmend/specs "$work/src/coilmend/"
cp -r healfile/specs "$work/src/healfile/"
echo 'pub mod coilmend
pub mod healfile' > "$work/src/Lib.antt"
echo 'pub mod specs' > "$work/src/coilmend/Lib.antt"
echo 'pub mod specs
pub mod crate' > "$work/src/healfile/Lib.antt"
echo 'pub mod proofs' > "$work/src/healfile/crate/Lib.antt"
# Only a build has the goals of the code, so the modules about those are left out.
for file in healfile/proofs/*.antt; do
  if ! grep -q RattleGenerated "$file"; then
    cp "$file" "$work/src/healfile/crate/proofs/"
    echo "pub mod $(basename "$file" .antt)" >> "$work/src/healfile/crate/proofs/Lib.antt"
  fi
done
library=$(realpath ../rattle/antt/lib)
echo '{"name": "Rattle", "src": "src", "native-extensions": ["nat"],
  "mounts": {"std": "'"$library"'", "native": "'"$library"'/native"}}' > "$work/antt-project.json"

cd "$work"
antt check src &> checked || { cat checked; exit 1; }
tail -n 1 checked
theorems=()
for name in any_one_run any_one_splice comes_back one_lost_byte original_first unharmed; do
  theorems+=(--show "Rattle.healfile.crate.proofs.Promises.$name")
done
antt-core --kernel proved --allow-native-ext nat --hashes "${theorems[@]}" "$ANTT_CACHE_DIR" &> result || { cat result; exit 1; }
tail -n 1 result

# AnTT's own library is left out here, since toolchain.env says which one it is.
grep '^-- content hash of .*"Rattle\.' result | LC_ALL=C sort -u > promises.txt
if [ "${1:-}" = --update ]; then
  cp promises.txt "$repository/ci/promises.txt"
elif ! diff "$repository/ci/promises.txt" promises.txt; then
  echo "error: a promise or a definition that it mentions has changed, or is gone" >&2
  exit 1
fi
