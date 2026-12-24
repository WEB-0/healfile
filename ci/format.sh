#!/bin/bash
# Checks the proofs about the format, and tests the Python version. It needs antt and antt-core, built from
# ../rattle/antt. The second one checks everything again with a small kernel that is itself proved.
set -euo pipefail
cd "$(dirname "$0")/../math"
ANTT_CACHE_DIR=$(mktemp -d)
export ANTT_CACHE_DIR
trap 'rm -r "$ANTT_CACHE_DIR"' EXIT

antt check src | tail -n 1
antt-core --kernel proved --allow-native-ext nat --show Rattle.HealProofs.any_one_run "$ANTT_CACHE_DIR" | tail -n 1
python3 ../python/try.py
