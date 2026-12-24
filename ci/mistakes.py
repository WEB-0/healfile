#!/usr/bin/env python3
"""Plants mistakes in the programs, one at a time. Fails unless the proofs refuse every one.

It changes the source files, and puts them back each time.
"""

import pathlib
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent

# The program, what is wrong with it, the right text and the wrong text.
MISTAKES = [
    ("passthrough", "writes nothing", "write_output(&input)", "write_output(&[])"),
    ("passthrough", "writes something else", "write_output(&input)", 'write_output(b"hello")'),
    ("passthrough", "hides a failed read", "return cli::CALL_FAILED", "return 0"),
    ("passthrough", "promises less", "(result ≡ 0) × (output ≡ input)", "(result ≡ 0)"),
]

# What Rattle prints when a proof is missing, or when one of ours no longer fits.
# Any other error, such as a wrong type, would say nothing about the proofs.
REFUSALS = ("has goals that its tactic doesn't prove", "/proofs/")


def build(program):
    """Whether the program and its proofs pass, and what was printed."""
    command = ["bazel", "build", "--noshow_progress", f"//{program}"]
    run = subprocess.run(command, cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    return run.returncode == 0, run.stdout


def main():
    accepted = 0
    for program, what, right, wrong in MISTAKES:
        path = ROOT / program / "src/main.rt"
        source = path.read_text(encoding="utf-8")
        if source.count(right) != 1:
            sys.exit(f"{path} should have this once: {right}")
        try:
            path.write_text(source.replace(right, wrong), encoding="utf-8")
            passed, output = build(program)
        finally:
            path.write_text(source, encoding="utf-8")
        reasons = [line.strip() for line in output.splitlines() if any(words in line for words in REFUSALS)]
        if not passed and not reasons:
            sys.exit(f"a {program} that {what} failed for another reason:\n{output}")
        print(f"{'ACCEPTED' if passed else 'refused'}: a {program} that {what}", *reasons[:2], sep="\n    ", flush=True)
        accepted += passed
    if accepted:
        sys.exit(f"the proofs accepted {accepted} of {len(MISTAKES)} mistakes")


if __name__ == "__main__":
    main()
