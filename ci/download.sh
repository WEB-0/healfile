#!/bin/bash
# Does what README.md says about the download, and then tests the programs in it. This needs no Rattle.
# Before a release there is nothing to download. With an archive from pack.sh it tries only the commands for that.
set -euo pipefail
cd "$(dirname "$0")/.."

# The other pages have to say the same.
commands() { grep -E "^($1)" "$2"; }
diff <(commands 'curl |tar |healfile-|python3 |gh ' README.md) <(commands 'curl |tar |healfile-|python3 |gh ' README.ko.md)
diff <(commands 'curl |tar |healfile-|python3 ' README.md) <(commands 'curl |tar |healfile-|python3 ' ci/notes.md)

work=$(mktemp --directory)
cp LICENSE "$work/photo.jpg"

# Runs these lines of README.md. They have to bring the photo back.
follow() {
  commands "$1" README.md | (cd "$work" && bash -euxo pipefail)
  cmp "$work/photo.jpg" "$work/photo-again.jpg"
  rm "$work/photo.heal" "$work/photo-again.jpg"
}
if [ $# = 1 ]; then
  cp "$1" "$work"
  follow 'tar |healfile-'
  follow 'python3 '
else
  follow 'curl |tar |healfile-|gh '
  follow 'python3 '
  ci/damage.py "$work"/healfile-*/protect "$work"/healfile-*/restore
fi
