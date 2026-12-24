#!/usr/bin/env python3
"""Runs the proved programs on files that it damages, and compares each output with python/heal.py.

  ci/damage.py PROTECT RESTORE [SEED]

The proofs already cover every file and all damage. This looks for a gap between what they say and what happens.
Both are commands, so that this can also try the version of the demo page, which has no proofs: see heal.mjs.
"""

import hashlib
import os
import pathlib
import random
import shlex
import subprocess
import sys
import time

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "python"))
import heal  # noqa: E402

# The test values of FORMAT.md.
VALUES = {
    b"hello": "7850bd3de321fcfb371aec532d3f6c709915972036a7ff4154d0c0e6efa4f7f6",
    bytes(range(223)): "1567c4888b519bbf0d69314f7ba3ce80fc0ff059b325c6a1005bf7901be78702",
}


def run(program, data):
    """The status and the output."""
    done = subprocess.run(program, input=data, stdout=subprocess.PIPE, timeout=600)
    return done.returncode, done.stdout


def overwrite(rng, stored, length):
    """One run of random bytes over the stored ones."""
    at = rng.randrange(len(stored) - length + 1)
    return stored[:at] + rng.randbytes(length) + stored[at + length :]


def splice(rng, stored, lost, added):
    """One run of `lost` bytes is gone, and `added` random ones stand in its place."""
    at = rng.randrange(len(stored) - lost + 1)
    return stored[:at] + rng.randbytes(added) + stored[at + lost :]


def flip(rng, stored, each):
    """Changes `each` bytes of every word."""
    n, damaged = len(stored) // 255, bytearray(stored)
    for word in range(n):
        for place in rng.sample(range(255), each):
            damaged[place * n + word] ^= rng.randrange(1, 256)
    return bytes(damaged)


def main():
    protect, restore = map(shlex.split, sys.argv[1:3])
    rng = random.Random(int(sys.argv[3]) if len(sys.argv) > 3 else 1)

    def expect(file, damaged, what):
        """The program has to give this file, or refuse if it is None. So does heal.py."""
        assert heal.restore(damaged) == file, f"heal.py: {what}"
        assert run(restore, damaged) == ((2, b"") if file is None else (0, file)), what

    for file, value in VALUES.items():
        status, stored = run(protect, file)
        assert (status, hashlib.sha256(stored).hexdigest()) == (0, value), "a test value of FORMAT.md"

    files = [rng.randbytes(size) for size in (0, 1, 218, 219, 220, 441, 442, 5000, 60000)]
    files += [bytes(700), b"\1" * 223, bytes(222) + b"\1", (ROOT / "LICENSE").read_bytes()]
    files += [b"g"]  # its checksum ends with a 1
    healed = refused = 0
    for file in files:
        stored = heal.protect(file)
        assert run(protect, file) == (0, stored), "protect"
        assert stored[: len(file)] == file, "the original comes first"
        n = len(stored) // 255
        for damaged in (stored, overwrite(rng, stored, 16 * n), overwrite(rng, stored, 16 * n), flip(rng, stored, 16)):
            assert run(restore, damaged) == (0, file), "restore"
            healed += 1
        # Bytes that were lost or added in one run, up to 8 for each word.
        most = 8 * n
        for lost, added in ((1, 0), (0, 1), (most, 0), (0, most), (most, most), (rng.randrange(most), rng.randrange(most))):
            assert run(restore, splice(rng, stored, lost, added)) == (0, file), "lost or added"
            healed += 1
        for damaged in (stored[1:], stored[:-1], stored[most:], stored[:-most], bytes(most) + stored, stored + bytes(most)):
            assert run(restore, damaged) == (0, file), "lost or added at an end"
            healed += 1
        # Beyond the limit, and what is no protected file at all.
        beyond = [flip(rng, stored, 17), flip(rng, stored, 200), stored + bytes(255), stored[: 9 * len(stored) // 10], file]
        for damaged in (*beyond, splice(rng, stored, 9 * n, 0), splice(rng, stored, 0, 12 * n), splice(rng, stored, 1, 17 * n)):
            expected = heal.restore(damaged)
            assert run(restore, damaged) == ((2, b"") if expected is None else (0, expected)), "too much damage"
            refused += expected is None
    print(f"{len(files)} files: restored after {healed} kinds of damage, and refused {refused} inputs with too much")

    # Every word is valid, and still `protect` never writes this.
    sealed = heal.sealed(b"hello")
    contents = [
        (sealed + b"\2", 1),  # a 2 at the end
        (sealed + b"\1\2", 1),  # a 2 behind the 1
        (b"", 1),  # only zeros
        (sealed + b"\1", 2),  # too many words
        (b"hello\1", 1),  # no checksum
        (b"\1", 1),  # nothing before the 1
        (b"\0\0\0\1", 1),  # too few bytes for a checksum
    ]
    for bit in range(32):  # one wrong bit in the checksum
        wrong = int.from_bytes(sealed[5:], "little") ^ 1 << bit
        contents.append((b"hello" + wrong.to_bytes(4, "little") + b"\1", 1))
    for content, n in contents:
        expect(None, heal.with_repair(content + bytes(223 * n - len(content)), n), "no protected file")
    expect(None, b"", "nothing at all")

    # A word that isn't valid, but is 0 at 31 of the 32 roots.
    expect(None, heal.with_repair(sealed + b"\1" + bytes(213) + b"\5", 1, 31), "not quite a valid word")

    # `hello` and `jello` differ in 37 places once they are protected. With only 16 of these left, the bytes are the
    # other file with little damage.
    hello, jello = heal.protect(b"hello"), heal.protect(b"jello")
    places = [place for place in range(255) if hello[place] != jello[place]]
    for changed, file in ((16, b"hello"), (17, None), (20, None), (21, b"jello")):
        damaged = bytearray(hello)
        for place in places[:changed]:
            damaged[place] = jello[place]
        expect(file, bytes(damaged), "hello or jello")

    # The front of `hello` and the end of `jello`, with a few bytes too many. From 5 on, both files fit once the length is
    # set right, and nobody can tell which it was.
    for more in range(9):
        expect(b"hello" if more < 5 else None, hello[:239] + jello[239 - more :], "hello and jello")

    # A protected file that is protected once more. If a byte is lost, the file inside must not come out, or count as a
    # second one.
    stored = heal.protect(hello)
    for place in range(0, len(stored), 17):
        expect(hello, stored[:place] + stored[place + 1 :], "protected twice")

    # With 222 zeros behind the file, its end is as far from the end of the last word as it can be.
    for n in (222, 223, 224):
        file = rng.randbytes(223 * (n - 1) - 4)
        expect(file, splice(rng, heal.protect(file), 1, 0), "many zeros at the end")

    # Zeros stand for lost bytes. If zeros were lost, nothing is wrong there, and 16 other bytes of each word may be. The same
    # goes for bytes that were only added at the end.
    file = b"\7" * 1500 + bytes(80) + b"\7" * 645
    stored = heal.protect(file)
    expect(file, bytes(160) + stored[160:1500] + stored[1580:], "zeros were lost")
    expect(file, bytes(160) + stored[160:] + b"\7" * 80, "bytes were added at the end")

    # The last word has only the 1 at the end, and 16 of its bytes for repair are 0 now. With the 17 that are left, it isn't
    # near a word of zeros. The word before it has more, and it ends with a byte of the checksum.
    file = bytes(58) + b"\7" + bytes(2166)
    expect(file, heal.protect(file)[1:-160] + bytes(160), "a word with little but zeros")

    # What the checksum is for. If a file has little but zeros, and more zeros than the limit are written over its end,
    # then its words are often near to others. Without the checksum, about half of these files come back wrong.
    refused = 0
    for _ in range(100):
        file = bytearray(20000)
        for place in rng.sample(range(20000), 5):
            file[place] = rng.randrange(1, 256)
        stored = heal.protect(file)
        n = len(stored) // 255
        lost = rng.randrange(16 * n + 1, 17 * n + 1)
        result = run(restore, stored[:-lost] + bytes(lost))
        assert result in ((0, file), (2, b"")), "zeros over zeros"
        refused += result[0] == 2
    print(f"100 files of zeros with the end lost: {refused} refused, and none came back wrong")

    # Up to 3 edits anywhere, often beyond the limit. The format says what comes out then too.
    healed = 0
    for _ in range(300):
        file = rng.randbytes(rng.randrange(700))
        damaged = heal.protect(file)
        for _ in range(rng.randrange(1, 4)):
            damaged = splice(rng, damaged, rng.randrange(50), rng.randrange(50))
        expected = heal.restore(damaged)
        assert run(restore, damaged) == ((2, b"") if expected is None else (0, expected)), "up to 3 edits"
        healed += expected == file
    print(f"300 small files with up to 3 edits: {healed} came back, and all as the format says")

    # A folder can't be read, and /dev/full can't be written. Then the status has to be 1.
    for program, data in ((protect, b"hello"), (restore, heal.protect(b"hello"))):
        with open("/dev/full", "wb") as full:
            assert subprocess.run(program, input=data, stdout=full).returncode == 1, "a failed write"
        folder = os.open(ROOT, os.O_RDONLY)
        failed = subprocess.run(program, stdin=folder, stdout=subprocess.PIPE)
        os.close(folder)
        assert (failed.returncode, failed.stdout) == (1, b""), "a failed read"

    file = rng.randbytes(20_000_000)
    start = time.monotonic()
    status, stored = run(protect, file)
    times = [time.monotonic() - start]
    assert (status, stored) == (0, heal.protect(file)), "a larger file"
    for damaged in (stored, overwrite(rng, stored, len(stored) // 255 * 16), splice(rng, stored, 1, 0)):
        start = time.monotonic()
        assert run(restore, damaged) == (0, file), "a larger file"
        times.append(time.monotonic() - start)
    print("20 MB: protect took {:.2f} s, and restore {:.2f} s".format(*times))
    print("20 MB: with 6 % overwritten restore took {:.2f} s, and with one byte lost {:.2f} s".format(*times[2:]))


if __name__ == "__main__":
    main()
