#!/bin/bash
# Builds both programs, which checks all their proofs, and then runs them. It needs what toolchain.sh installs.
set -euo pipefail
cd "$(dirname "$0")/.."

# With one of these words, a program could be built without its proofs, or rest on something that nobody proved.
if grep -rnE 'axioms|unproved|proved|proves_on_build|cc_deps|rust_deps' --include='BUILD*' --include='*.bzl' .; then
  echo "error: a build file may not skip proofs" >&2
  exit 1
fi

bazel build //...

# Whatever the build files say, each program has to be the file that the check of its proofs wrote.
for program in protect restore; do
  origin=$(bazel aquery "mnemonic(RattlePublish, //$program)")
  if [[ $origin != *"/$program/$program.verdict]"* ]]; then
    echo "error: //$program doesn't come from the check of its proofs" >&2
    echo "$origin" >&2
    exit 1
  fi
done

programs=$(bazel info bazel-bin)
ci/damage.py "$programs/protect/protect" "$programs/restore/restore"
