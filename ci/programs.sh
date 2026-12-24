#!/bin/bash
# Builds both programs, which checks all their proofs, and then runs them. It needs what toolchain.sh installs.
set -euo pipefail
cd "$(dirname "$0")/.."

bazel build //...
ci/origin.sh protect
ci/origin.sh restore
ci/damage.py bazel-bin/protect/protect bazel-bin/restore/restore
