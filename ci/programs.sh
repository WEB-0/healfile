#!/bin/bash
# Builds each program, which checks all its proofs, and then runs it. It needs what toolchain.sh installs.
set -euo pipefail
cd "$(dirname "$0")/.."

# With one of these words, a program could be built without its proofs.
if grep -rnE 'axioms|unproved|proved|proves_on_build|cc_deps|rust_deps' --include='BUILD*' --include='*.bzl' .; then
  echo "error: a build file may not skip proofs" >&2
  exit 1
fi

bazel build //...

passthrough=$(bazel info bazel-bin)/passthrough/passthrough
random=$(mktemp)
trap 'rm "$random"' EXIT
head -c 30000000 /dev/urandom > "$random"
for file in /dev/null LICENSE README.ko.md "$random"; do
  "$passthrough" < "$file" | cmp - "$file"
done

# A folder can't be read, and /dev/full can't be written. Then the status has to be 1.
status=0; "$passthrough" < . || status=$?
[ "$status" = 1 ]
status=0; "$passthrough" < LICENSE > /dev/full || status=$?
[ "$status" = 1 ]
echo "all programs are proved and ran as promised"
