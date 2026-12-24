#!/usr/bin/env python3
"""Tries heal.py on random files with random damage, for 20 seconds."""

import os
import pathlib
import random
import subprocess
import sys
import tempfile
import time

import heal
from heal import protect, restore


def run(folder, *names, **options):
    command = [sys.executable, heal.__file__, *names]
    return subprocess.run(command, cwd=folder, stderr=subprocess.DEVNULL, **options).returncode


# It writes only a new file, and only one that fits.
with tempfile.TemporaryDirectory() as name:
    folder = pathlib.Path(name)
    file = os.urandom(5000)
    (folder / "photo").write_bytes(file)
    assert run(folder, "protect", "photo", "stored") == 0
    assert run(folder, "restore", "stored", "again") == 0 and (folder / "again").read_bytes() == file
    assert run(folder, "restore", "stored", "photo") == 1 and (folder / "photo").read_bytes() == file
    (folder / "stored").write_bytes(os.urandom(255 * 23))
    assert run(folder, "restore", "stored", "photo") == 2 and (folder / "photo").read_bytes() == file
    assert run(folder, "restore", "stored", "new") == 2 and not (folder / "new").exists()
    # It leaves no half file. Files of more than 4 KB fail here, as if the disk were full.
    if os.name == "posix":
        import resource
        limit = lambda: resource.setrlimit(resource.RLIMIT_FSIZE, (4096, 4096))
        assert run(folder, "protect", "photo", "new", preexec_fn=limit) == 1 and not (folder / "new").exists()

rng = random.Random(int(sys.argv[1]) if len(sys.argv) > 1 else 1)
end = time.monotonic() + 20
files = refused = 0
while time.monotonic() < end:
    file = os.urandom(rng.choice([0, 1, 218, 219, 441, 442, rng.randrange(3000)]))
    stored = protect(file)
    n = len(stored) // 255
    assert stored[: len(file)] == file and restore(stored) == file

    # One run of up to 16 bytes for each word.
    at = rng.randrange(len(stored) - 16 * n + 1)
    assert restore(stored[:at] + os.urandom(16 * n) + stored[at + 16 * n :]) == file

    # One run of up to 8 bytes for each word is lost, or added, or replaced by one of another length.
    lost, added = rng.choice(((1, 0), (8 * n, 0), (0, 1), (0, 8 * n), (rng.randrange(8 * n), rng.randrange(8 * n))))
    at = rng.randrange(len(stored) - lost + 1)
    assert restore(stored[:at] + os.urandom(added) + stored[at + lost :]) == file

    # Any 16 bytes in every word, and then far more in one of them.
    damaged = bytearray(stored)
    for word in range(n):
        for place in rng.sample(range(255), 16):
            damaged[place * n + word] = rng.randrange(256)
    assert restore(bytes(damaged)) == file
    for place in rng.sample(range(255), 60):
        damaged[place * n] ^= rng.randrange(1, 256)
    other = restore(bytes(damaged))
    assert other != file
    refused += other is None
    files += 1
print(f"{files} random files came back after each kind of damage, and {refused} were refused after far too much")
