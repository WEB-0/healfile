"""Random trials of heal.py, and a comparison with the examples that the proof checker computed (../math/src/Example.antt)."""
import os, random, re, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from heal import protect, restore
random.seed(int(sys.argv[1]) if len(sys.argv) > 1 else 1)
s = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../math/src/Example.antt"), encoding="utf-8").read()
nums = lambda t: bytes(int(v) for v in t.split(",")) if t.strip() else b""
files = {k: nums(v or "") for k, v in re.findall(r"\n(file\d) = \[ ?([\d, ]*)\]", s)}
files.update({k: b"" for k in re.findall(r"\n(file\d) = \[\]", s)})
same = sum(protect(files[f], int(a), int(b)) == nums(o) for a, b, f, o in re.findall(r": protect (\d+) (\d+) (file\d) ≡ \[ ([\d, ]+) \]", s))
back = sum(restore(nums(i), int(a), int(b)) == files[f] for a, b, i, f in re.findall(r": restore (\d+) (\d+) \[ ([\d, ]+) \] ≡ some (file\d)", s))
none = sum(restore(nums(i), int(a), int(b)) is None for a, b, i in re.findall(r": restore (\d+) (\d+) \[ ([\d, ]+) \] ≡ none", s))
print(f"examples from the proof: written the same {same} of {len(files)}, restored the same {back} of {len(files)}, refused the same {none} of 2")
ok = run = no = wrong = 0; end = time.time() + 20; trials = 0
while time.time() < end:
    trials += 1; x = os.urandom(random.choice([0, 1, 222, 223, 224, random.randrange(3000)])); p = protect(x); n = len(p) // 255
    assert p[:len(x)] == x and restore(p) == x
    at = random.randrange(len(p) - 16 * n + 1); d = bytearray(p); d[at:at + 16 * n] = os.urandom(16 * n); run += restore(bytes(d)) == x
    d = bytearray(p)
    for w in range(n):
        for r in random.sample(range(255), 16): d[r * n + w] = random.randrange(256)
    ok += restore(bytes(d)) == x
    for r in random.sample(range(255), 60): d[r * n] ^= random.randrange(1, 256)
    y = restore(bytes(d)); no += y is None; wrong += y is not None and y != x
print(f"{trials} random files: one run of 6.27 % overwritten, restored {run}; 16 wrong bytes in every word, restored {ok}; far more damage, refused {no}, wrong file {wrong}")
