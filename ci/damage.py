#!/usr/bin/env python3
"""Runs the proved programs on files that it damages, and compares each output with python/heal.py.

  ci/damage.py PROTECT RESTORE [SEED]

The proofs already cover every file and all damage. This looks for a gap between what they say and what happens.
"""

import hashlib
import os
import pathlib
import random
import subprocess
import sys
import time

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "python"))
import heal  # noqa: E402

# From FORMAT.md.
HELLO = "229a247b861946c6f33aa84a65b09778a85ecc6227fafa2335cfa638eca2d73d"


def run(program, data):
    """The status and the output."""
    done = subprocess.run([program], input=data, stdout=subprocess.PIPE, timeout=600)
    return done.returncode, done.stdout


def overwrite(rng, stored, length):
    """One run of random bytes over the stored ones."""
    at = rng.randrange(len(stored) - length + 1)
    return stored[:at] + rng.randbytes(length) + stored[at + length :]


def flip(rng, stored, each):
    """Changes `each` bytes of every word."""
    n, damaged = len(stored) // 255, bytearray(stored)
    for word in range(n):
        for place in rng.sample(range(255), each):
            damaged[place * n + word] ^= rng.randrange(1, 256)
    return bytes(damaged)


def main():
    protect, restore = (os.path.abspath(path) for path in sys.argv[1:3])
    rng = random.Random(int(sys.argv[3]) if len(sys.argv) > 3 else 1)

    status, stored = run(protect, b"hello")
    assert (status, hashlib.sha256(stored).hexdigest()) == (0, HELLO), "the test value of FORMAT.md"

    files = [rng.randbytes(size) for size in (0, 1, 222, 223, 224, 445, 446, 5000, 60000)]
    files += [bytes(700), b"\1" * 223, bytes(222) + b"\1", (ROOT / "LICENSE").read_bytes()]
    healed = refused = 0
    for file in files:
        stored = heal.protect(file)
        assert run(protect, file) == (0, stored), "protect"
        assert stored[: len(file)] == file, "the original comes first"
        n = len(stored) // 255
        for damaged in (stored, overwrite(rng, stored, 16 * n), overwrite(rng, stored, 16 * n), flip(rng, stored, 16)):
            assert run(restore, damaged) == (0, file), "restore"
            healed += 1
        # Beyond the limit, and what is no protected file at all.
        for damaged in (flip(rng, stored, 17), flip(rng, stored, 200), stored[:-1], stored + b"\0", stored + bytes(255), file):
            expected = heal.restore(damaged)
            assert run(restore, damaged) == ((2, b"") if expected is None else (0, expected)), "too much damage"
            refused += expected is None
    print(f"{len(files)} files: restored after {healed} kinds of damage, and refused {refused} inputs with too much")

    # A folder can't be read, and /dev/full can't be written. Then the status has to be 1.
    for program, data in ((protect, b"hello"), (restore, heal.protect(b"hello"))):
        with open("/dev/full", "wb") as full:
            assert subprocess.run([program], input=data, stdout=full).returncode == 1, "a failed write"
        folder = os.open(ROOT, os.O_RDONLY)
        failed = subprocess.run([program], stdin=folder, stdout=subprocess.PIPE)
        os.close(folder)
        assert (failed.returncode, failed.stdout) == (1, b""), "a failed read"

    file = rng.randbytes(1_000_000)
    start = time.monotonic()
    status, stored = run(protect, file)
    written = time.monotonic()
    damaged = overwrite(rng, stored, len(stored) // 255 * 16)
    assert run(restore, damaged) == (0, file), "a megabyte"
    print(f"1 MB: protect took {written - start:.2f} s, and restore {time.monotonic() - written:.2f} s with 6 % overwritten")


if __name__ == "__main__":
    main()
