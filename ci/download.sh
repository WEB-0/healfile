#!/bin/bash
# Does what README.md says about the download, and then tests the programs in it. This needs no Rattle.
# Before a release there is nothing to download, so it can take an archive from pack.sh in place of that.
set -euo pipefail
cd "$(dirname "$0")/.."

# The other pages have to say the same.
commands() { grep -E "^($1)" "$2"; }
diff <(commands 'curl |tar |healfile-|python3 |gh ' README.md) <(commands 'curl |tar |healfile-|python3 |gh ' README.ko.md)
diff <(commands 'curl |tar |healfile-|python3 ' README.md) <(commands 'curl |tar |healfile-|python3 ' ci/notes.md)

work=$(mktemp --directory)
cp LICENSE "$work/photo.jpg"
if [ $# = 0 ]; then
  steps='curl |tar |healfile-|gh '
else
  cp "$1" "$work"
  steps='tar |healfile-'
fi

# Runs these lines of README.md. They have to bring the photo back.
follow() {
  commands "$1" README.md | (cd "$work" && bash -euxo pipefail)
  cmp "$work/photo.jpg" "$work/photo-again.jpg"
  rm "$work/photo.heal" "$work/photo-again.jpg"
}
follow "$steps"
follow 'python3 '
ci/damage.py "$work"/healfile-*/protect "$work"/healfile-*/restore
