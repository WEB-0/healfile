#!/bin/bash
# Does what README.md says about the download, and then tests the programs in it. This needs no Rattle.
set -euo pipefail
cd "$(dirname "$0")/.."
diff <(grep -E '^(curl|tar|gh) ' README.md) <(grep -E '^(curl|tar|gh) ' README.ko.md)
root=$PWD

# Runs the lines of README.md that begin like this. They get a photo back.
follow() {
  grep -E "^($1)" "$root/README.md" | bash -euxo pipefail
  cmp photo.jpg photo-again.jpg
}

cd "$(mktemp --directory)"
cp "$root/LICENSE" photo.jpg
follow 'curl |tar |gh |healfile-'
rm photo.heal photo-again.jpg
follow 'python3 '
"$root/ci/damage.py" healfile-*/protect healfile-*/restore
