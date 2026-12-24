#!/bin/bash
# Checks the promises about the format once more, without the Rattle compiler. It needs antt and antt-core, built
# from ../rattle/antt. The second one checks everything again with a small kernel that is itself proved.
set -euo pipefail
cd "$(dirname "$0")/.."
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
theorem=Rattle.healfile.crate.proofs.Promises.any_one_run
antt check src | tail -n 1
antt-core --kernel proved --allow-native-ext nat --show "$theorem" "$ANTT_CACHE_DIR" | tail -n 1
