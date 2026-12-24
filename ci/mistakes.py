#!/usr/bin/env python3
"""Plants mistakes, one at a time. Fails unless every one is refused, at the place given here.

This shows that a build checks the proofs, and checks them against the code as it is. It can't show that they cover
everything: for that, read what they promise. They also refuse many harmless changes, since they go through the code
step by step.

It changes the source files, and puts them back each time.
"""

import pathlib
import signal
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent

PROTECT = "protect/src/main.rt"
RESTORE = "restore/src/main.rt"
LIBRARY = "healfile/src/lib.rt"
CHECKSUM = "healfile/src/crc.rt"
FIELD = "coilmend/src/field.rt"

# Where the refusal has to come from, as Rattle prints it.
IN_PROTECT = "--> protect/proofs/Lib.antt:"
IN_RESTORE = "--> restore/proofs/Lib.antt:"
IN_LIBRARY = "--> healfile/proofs/Goals.antt:"
IN_CHECKSUM = "--> healfile/proofs/ChecksumGoals.antt:"
IN_TABLES = "--> coilmend/proofs/TableGoals.antt:"

# The file, what is wrong with it, the right text, the wrong text, and where that has to be refused.
MISTAKES = [
    (PROTECT, "writes no bytes for repair", "write_output(&healfile::protect(&file))", "write_output(&file)", IN_PROTECT),
    (PROTECT, "hides a failed read", "return cli::CALL_FAILED", "return 0", IN_PROTECT),
    (PROTECT, "may panic", "#![never_panics]\n", "", "--> protect/proofs/Guarantee.antt:"),
    (RESTORE, "hides that no file fits", "return cli::INVALID", "return 0", IN_RESTORE),
    (RESTORE, "promises less", "Exits (Restores result)", "Exits (λ _ _. ⊤)", IN_RESTORE),
    (RESTORE, "may panic", "#![never_panics]\n", "", "--> restore/proofs/Guarantee.antt:"),
    (LIBRARY, "marks the end of the file with a 2", "body.push(1)", "body.push(2)", IN_LIBRARY),
    (LIBRARY, "writes the bytes for repair of another code", "code::generator(CHECKS)", "code::generator(31)", IN_LIBRARY),
    (LIBRARY, "puts neighbors into the same word", "column.push(bytes[at]);\n        at += n;", "column.push(bytes[at]);\n        at += 1;", IN_LIBRARY),
    (LIBRARY, "calls a word valid that isn't quite", "is_codeword(&torn, CHECKS)", "is_codeword(&torn, 31)", IN_LIBRARY),
    (
        LIBRARY,
        "repairs 15 bytes in a word, and not 16",
        "mend::mend(&torn, CHECKS)",
        "mend::mend(&torn, 30)",
        "`nearest` has goals that its tactic doesn't prove",
    ),
    (LIBRARY, "counts the words wrongly at the end", "content.len() / SIZE + 1 != n", "content.len() / SIZE != n", IN_LIBRARY),
    (LIBRARY, "writes the checksum the wrong way round", "to_le_bytes()", "to_be_bytes()", IN_LIBRARY),
    (LIBRARY, "leaves out the last place where bytes may be lost", "PLACES: usize = 18;", "PLACES: usize = 17;", IN_LIBRARY),
    (
        LIBRARY,
        "also tries a number of words for which there are too many bytes",
        "(stored.len() + MOST - 1) / MOST",
        "stored.len() / MOST",
        "`moved` has goals that its tactic doesn't prove",
    ),
    (LIBRARY, "looks for lost words at the wrong place", "nearest(torn_word(stored, n, front, which))", "nearest(torn_word(stored, n, 0, which))", IN_LIBRARY),
    (LIBRARY, "takes two files of the same length for one", "other.as_slice() != file", "other.len() != file.len()", IN_LIBRARY),
    (LIBRARY, "moves the bytes behind the place by one too few", "stored[stored.len() - from_end]", "stored[stored.len() - from_end - 1]", IN_LIBRARY),
    (LIBRARY, "gives up on a file that ends with zeros", "return last == 1;", "return false;", IN_LIBRARY),
    (
        LIBRARY,
        "takes a word for empty that isn't quite",
        "let mut left = CHECKS / 2;",
        "let mut left = CHECKS / 2 + 1;",
        "`is_almost_empty` has goals that its tactic doesn't prove",
    ),
    (LIBRARY, "takes some wrong checksums for right", "if sum != wanted", "if sum > wanted", IN_CHECKSUM),
    (CHECKSUM, "has one wrong number in its table", "0x00000000, 0x77073096,", "0x00000000, 0x77073097,", IN_CHECKSUM),
    (FIELD, "has one wrong number in a table", "512, 0, 1, 25,", "512, 0, 1, 26,", IN_TABLES),
    # A build still passes with these two.
    (
        "protect/BUILD.bazel",
        "asks for no proofs",
        'name = "protect",',
        'name = "protect", proved = False,',
        "error: //protect doesn't come from the check of its proofs",
    ),
    (
        "restore/BUILD.bazel",
        "lets the proofs assume an axiom",
        'name = "restore",',
        'name = "restore", axioms = ["Prim.Axiom.lem"],',
        "error: the proofs of //restore assume axioms",
    ),
]


def check(name):
    """Whether the package of this file passes, and what was printed."""
    package = name.split("/")[0]
    if name.endswith("BUILD.bazel"):
        command = ["ci/origin.sh", package]
    else:
        command = ["bazel", "build", "--noshow_progress", f"//{package}"]
    run = subprocess.run(command, cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    return run.returncode == 0, run.stdout


def main():
    # So that the file is put back then too.
    for number in (signal.SIGTERM, signal.SIGHUP):
        signal.signal(number, lambda *_: sys.exit("stopped"))

    accepted = 0
    for name, what, right, wrong, place in MISTAKES:
        path = ROOT / name
        source = path.read_text(encoding="utf-8")
        if source.count(right) != 1:
            sys.exit(f"{path} should have this once: {right}")
        try:
            path.write_text(source.replace(right, wrong), encoding="utf-8")
            passed, output = check(name)
        finally:
            path.write_text(source, encoding="utf-8")
        reasons = [line.strip() for line in output.splitlines() if place in line]
        if not passed and not reasons:
            sys.exit(f"{name} that {what} was refused, but not at {place}\n{output}")
        print(f"{'ACCEPTED' if passed else 'refused'}: {name} that {what}", *reasons[:1], sep="\n    ", flush=True)
        accepted += passed
    if accepted:
        sys.exit(f"{accepted} of {len(MISTAKES)} mistakes were accepted")


if __name__ == "__main__":
    main()
