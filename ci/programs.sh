#!/bin/bash
# Builds both programs, which checks all their proofs, and then runs them. It needs what toolchain.sh installs.
set -euo pipefail
cd "$(dirname "$0")/.."

# With one of these words, a program could be built without its proofs.
if grep -rnE 'axioms|unproved|proved|proves_on_build|cc_deps|rust_deps' --include='BUILD*' --include='*.bzl' .; then
  echo "error: a build file may not skip proofs" >&2
  exit 1
fi

bazel build //...
programs=$(bazel info bazel-bin)
ci/damage.py "$programs/protect/protect" "$programs/restore/restore"
