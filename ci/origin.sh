#!/bin/bash
# Fails unless PROGRAM is the file that the check of its proofs wrote, and unless they do without axioms.
# A build file can ask for less, and then a build still passes. This builds nothing, but asks Bazel what a build does.
set -euo pipefail
cd "$(dirname "$0")/.."
program=$1

origin=$(bazel aquery "mnemonic(RattlePublish, //$program)")
if [[ $origin != *"/$program/$program.verdict]"* ]]; then
  echo "$origin" >&2
  echo "error: //$program doesn't come from the check of its proofs" >&2
  exit 1
fi

# If there are any axioms, that check lists them in a file beside the program.
files=$(bazel cquery --output=files "//$program")
if [[ $files == *.axioms* ]]; then
  echo "error: the proofs of //$program assume axioms" >&2
  exit 1
fi
