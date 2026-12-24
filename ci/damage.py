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

# The test values of FORMAT.md.
VALUES = {
    b"hello": "229a247b861946c6f33aa84a65b09778a85ecc6227fafa2335cfa638eca2d73d",
    bytes(range(223)): "4c33b62495418c62cebcfd9e03edce371b78f1f80fe13374a1d64d82f38d6290",
}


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

    for file, value in VALUES.items():
        status, stored = run(protect, file)
        assert (status, hashlib.sha256(stored).hexdigest()) == (0, value), "a test value of FORMAT.md"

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

    # Every word is valid, and still `protect` never writes this: a 2 after the file, zeros alone, or too many words.
    for body, n in ((b"hello\2" + bytes(217), 1), (bytes(223), 1), (b"hello\1" + bytes(440), 2)):
        assert run(restore, heal.with_repair(body, n)) == (2, b""), "no protected file"
    assert run(restore, b"") == (2, b""), "nothing at all"

    # The README warns of this: `hello` and `jello` differ in 33 places once they are protected. So with 17 of these
    # changed, one more than the limit, the bytes are nearer to the other file.
    hello, jello = heal.protect(b"hello"), heal.protect(b"jello")
    places = [place for place in range(255) if hello[place] != jello[place]]
    for changed, file in ((16, b"hello"), (17, b"jello")):
        damaged = bytearray(hello)
        for place in places[:changed]:
            damaged[place] = jello[place]
        assert run(restore, bytes(damaged)) == (0, file), "hello or jello"

    # A folder can't be read, and /dev/full can't be written. Then the status has to be 1.
    for program, data in ((protect, b"hello"), (restore, heal.protect(b"hello"))):
        with open("/dev/full", "wb") as full:
            assert subprocess.run([program], input=data, stdout=full).returncode == 1, "a failed write"
        folder = os.open(ROOT, os.O_RDONLY)
        failed = subprocess.run([program], stdin=folder, stdout=subprocess.PIPE)
        os.close(folder)
        assert (failed.returncode, failed.stdout) == (1, b""), "a failed read"

    file = rng.randbytes(20_000_000)
    start = time.monotonic()
    status, stored = run(protect, file)
    times = [time.monotonic() - start]
    for damaged in (stored, overwrite(rng, stored, len(stored) // 255 * 16)):
        start = time.monotonic()
        assert run(restore, damaged) == (0, file), "a larger file"
        times.append(time.monotonic() - start)
    print("20 MB: protect took {:.2f} s, and restore {:.2f} s, or {:.2f} s with 6 % overwritten".format(*times))


if __name__ == "__main__":
    main()
