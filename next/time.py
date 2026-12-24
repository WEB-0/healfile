#!/usr/bin/env python3
"""How long the new restore takes: next/time.py PROTECT RESTORE. For a while only, like the rest of this folder."""

import concurrent.futures
import random
import subprocess
import sys
import time

protect, restore = sys.argv[1:3]
rng = random.Random(5)
SIZE = 5_000_000


def sparse(part, fill=0):
    file = bytearray([fill]) * SIZE
    for _ in range(int(SIZE * part)):
        file[rng.randrange(SIZE)] = rng.randrange(256)
    return bytes(file)


def lose(stored, count=1):
    at = len(stored) // 3
    return stored[:at] + stored[at + count :]


def spoil(stored, part):
    at, length = len(stored) // 3, int(len(stored) * part)
    return stored[:at] + rng.randbytes(length) + stored[at + length :]


files = {
    "random": rng.randbytes(SIZE),
    "zeros": sparse(0),
    "zeros, 1 % others": sparse(0.01),
    "zeros, 4 % others": sparse(0.04),
    "zeros, 10 % others": sparse(0.1),
    "0xff, 1 % others": sparse(0.01, 255),
    "ones": sparse(0, 1),
    "blocks": b"".join(rng.choice((bytes(4096), rng.randbytes(4096), b"\xff" * 4096)) for _ in range(SIZE // 4096)),
}
damage = {
    "none": lambda stored: stored,
    "one byte lost": lose,
    "3 % lost": lambda stored: lose(stored, len(stored) // 255 * 8),
    "6.5 % overwritten": lambda stored: spoil(stored, 0.065),
    "10 % cut off": lambda stored: stored[: len(stored) * 9 // 10],
}


def attempt(job):
    name, file, how, data = job
    start = time.monotonic()
    try:
        done = subprocess.run([restore], input=data, stdout=subprocess.PIPE, timeout=60)
        result = "right" if done.stdout == file else f"status {done.returncode}" if not done.stdout else "WRONG"
    except subprocess.TimeoutExpired:
        result = "stopped"
    return f"{name:20} {how:20} {time.monotonic() - start:6.1f} s  {result}"


jobs = []
for name, file in files.items():
    stored = subprocess.run([protect], input=file, stdout=subprocess.PIPE, check=True).stdout
    jobs += [(name, file, how, change(stored)) for how, change in damage.items()]
with concurrent.futures.ThreadPoolExecutor(4) as pool:
    for line in pool.map(attempt, jobs):
        print(line, flush=True)
