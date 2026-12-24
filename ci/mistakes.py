#!/usr/bin/env python3
"""Plants mistakes in the programs, one at a time. Fails unless the proofs refuse every one.

It changes the source files, and puts them back each time.
"""

import pathlib
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent

PROTECT = "protect/src/main.rt"
RESTORE = "restore/src/main.rt"
LIBRARY = "healfile/src/lib.rt"

# The file, what is wrong with it, the right text and the wrong text.
MISTAKES = [
    (PROTECT, "writes no bytes for repair", "write_output(&healfile::protect(&file))", "write_output(&file)"),
    (PROTECT, "hides a failed read", "return cli::CALL_FAILED", "return 0"),
    (RESTORE, "hides that there was too much damage", "return cli::INVALID", "return 0"),
    (RESTORE, "promises less", "Exits (Restores result)", "Exits (λ _ _. ⊤)"),
    (LIBRARY, "marks the end of the file with a 2", "body.push(1)", "body.push(2)"),
    (LIBRARY, "leaves the bytes for repair out of the words", "word.extend_from_bytes(&repair);", ""),
    (LIBRARY, "puts neighbors into the same word", "at += n;", "at += 1;"),
    (LIBRARY, "repairs 15 bytes in a word, and not 16", "mend::mend(&torn, CHECKS)", "mend::mend(&torn, 30)"),
    (LIBRARY, "gives a file that is too short for the words", "file.len() / SIZE + 1 != n", "n == 0"),
]

# What Rattle prints when a proof is missing, or when one of ours no longer fits.
# Any other error, such as a wrong type, would say nothing about the proofs.
REFUSALS = ("has goals that its tactic doesn't prove", "/proofs/")


def build(package):
    """Whether the package and its proofs pass, and what was printed."""
    command = ["bazel", "build", "--noshow_progress", f"//{package}"]
    run = subprocess.run(command, cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    return run.returncode == 0, run.stdout


def main():
    accepted = 0
    for name, what, right, wrong in MISTAKES:
        path, package = ROOT / name, name.split("/")[0]
        source = path.read_text(encoding="utf-8")
        if source.count(right) != 1:
            sys.exit(f"{path} should have this once: {right}")
        try:
            path.write_text(source.replace(right, wrong), encoding="utf-8")
            passed, output = build(package)
        finally:
            path.write_text(source, encoding="utf-8")
        reasons = [line.strip() for line in output.splitlines() if any(words in line for words in REFUSALS)]
        if not passed and not reasons:
            sys.exit(f"{name} that {what} failed for another reason:\n{output}")
        print(f"{'ACCEPTED' if passed else 'refused'}: {name} that {what}", *reasons[:2], sep="\n    ", flush=True)
        accepted += passed
    if accepted:
        sys.exit(f"the proofs accepted {accepted} of {len(MISTAKES)} mistakes")


if __name__ == "__main__":
    main()
