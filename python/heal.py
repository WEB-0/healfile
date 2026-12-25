#!/usr/bin/env python3
"""protect / restore: a file that survives damage. It is tested against the proved programs, and has the format of ../FORMAT.md.

  python3 heal.py protect photo.jpg photo.heal
  python3 heal.py restore photo.heal photo-again.jpg      (exit 2 and no output if no file fits, or two do)

It never writes over a file that exists.

A word is 223 bytes of the file and 32 bytes for repair. There are n = (size + 4) // 223 + 1 words, side by side:
byte p of the output belongs to word p % n. After the file come its CRC-32, a byte 1 and zeros, up to 223 * n bytes.
The bytes for repair are a Reed-Solomon code over GF(256), polynomial 0x11d, with the roots 2^0 to 2^31.
So restore gives the file back if one run of up to 16 * n bytes was overwritten. It also does if up to 8 * n bytes were
lost or added in one place, unless by chance another file fits then too.
"""
import os
import sys
import zlib

SIZE, CHECKS = 223, 32
EXP, LOG, x = [0] * 510, [0] * 256, 1
for i in range(255):
    EXP[i] = EXP[i + 255] = x
    LOG[x] = i
    x = x << 1 ^ (0x11d if x > 127 else 0)
def mul(a, b): return EXP[LOG[a] + LOG[b]] if a and b else 0
def inv(a): return EXP[255 - LOG[a]]
TIMES = [bytes(mul(a, b) for b in range(256)) for a in range(256)]           # TIMES[a] maps b to a * b
POWERS = [bytes(EXP[-e * j % 255] for e in range(255)) for j in range(33)]    # 2^(-e * j)
IS_OTHER = b"\0" + b"\1" * 255                                                # maps 0 to 0, and all others to 1
def xor(a, b): return (int.from_bytes(a, "big") ^ int.from_bytes(b, "big")).to_bytes(len(a), "big")

def generator(checks):
    g = [1]
    for i in range(checks):
        g = [a ^ mul(b, EXP[i]) for a, b in zip(g + [0], [0] + g)]
    return g[1:]                                                              # highest first, the leading 1 left out

def with_repair(body, n, checks=CHECKS):
    """The first bytes of n words, and after them the bytes for repair."""
    g, state = generator(checks), [bytes(n)] * checks
    for at in range(0, len(body), n):                                         # one byte of every word at a time
        first = xor(state[0], body[at:at + n])
        state = [xor(s, first.translate(TIMES[c])) for s, c in zip(state[1:] + [bytes(n)], g)]
    return body + b"".join(state)

def sealed(file): return file + zlib.crc32(file).to_bytes(4, "little")        # the checksum of zip files

def protect(file, size=SIZE, checks=CHECKS):
    content = sealed(file)
    n = len(content) // size + 1
    return with_repair(content + b"\1" + bytes(size * n - len(content) - 1), n, checks)

def mend(height, S, checks):
    """The wrong places of a word and what to add there, or None. S: its values at the roots."""
    L, B, l, m, b = [1] + [0] * checks, [1] + [0] * checks, 0, 1, 1            # Berlekamp and Massey
    for i in range(checks):
        d = S[i]
        for j in range(1, l + 1): d ^= mul(L[j], S[i - j])
        if not d: m += 1; continue
        q, old = mul(d, inv(b)), L[:]
        for j in range(checks + 1 - m): L[j + m] ^= mul(q, B[j])
        if 2 * l <= i: l, B, b, m = i + 1 - l, old, d, 1
        else: m += 1
    if 2 * l > checks: return None
    at = bytes(255)                                                           # L at each 2^-e: the wrong places have a 0
    for a, powers in zip(L[:l + 1], POWERS): at = xor(at, powers.translate(TIMES[a]))
    places = [e for e in range(height) if not at[e]]                          # e: how many places before the last
    if len(places) != l: return None
    M = [[EXP[e * i % 255] for e in places] + [S[i]] for i in range(l)]        # sum of error * root^e = S
    for c in range(l):
        p = next((r for r in range(c, l) if M[r][c]), None)
        if p is None: return None
        M[c], M[p] = M[p], M[c]
        q = inv(M[c][c]); M[c] = [mul(q, a) for a in M[c]]
        for r in range(l):
            if r != c and M[r][c]:
                f = M[r][c]; M[r] = [a ^ mul(f, b) for a, b in zip(M[r], M[c])]
    fixes = [(height - 1 - e, M[k][l]) for k, e in enumerate(places)]
    for i in range(checks):                                                   # the mended word has to be valid
        v = S[i]
        for e, (_, a) in zip(places, fixes): v ^= mul(a, EXP[e * i % 255])
        if v: return None
    return fixes

def values_of(rows, checks):
    """The values of all words at the roots. A row has one byte of every word."""
    for i in range(checks):
        v = bytes(len(rows[0]))
        for row in rows: v = xor(v.translate(TIMES[EXP[i]]), row)
        yield v

def unmoved(stored, size, checks):
    """The file that fits the bytes as they are, or None."""
    height = size + checks
    n = len(stored) // height
    if n == 0 or len(stored) != n * height: return None
    values = list(values_of([stored[r * n:(r + 1) * n] for r in range(height)], checks))
    body = bytearray(stored[:size * n])
    for w in range(n):
        S = [v[w] for v in values]
        if any(S):
            fixes = mend(height, S, checks)
            if fixes is None: return None
            for place, add in fixes:
                if place < size: body[place * n + w] ^= add
    body = bytes(body).rstrip(b"\0")
    content = body[:-1]
    if body[-1:] != b"\1" or len(content) // size + 1 != n or sealed(content[:-4]) != content: return None
    return content[:-4]

def realigned(stored, long, at, start, stop):
    """The bytes from start to stop, once what is stored is made `long` bytes long at one place, `at`.

    There, zeros stand for what is missing, or what is too much is left out."""
    front, behind = stored[start:min(stop, at)], max(start, at)
    shift = len(stored) - long
    lost = min(max(at - behind - shift, 0), max(stop - behind, 0))
    return front.ljust(min(stop, at) - start, b"\0") + bytes(lost) + stored[behind + shift + lost:max(stop + shift, 0)]

def lasts(rows):
    """For each word, from the last to the first: its byte at place 222 once it is mended, or None."""
    others = sum(int.from_bytes(row.translate(IS_OTHER), "big") for row in rows).to_bytes(len(rows[0]), "big")
    values = None
    for w in reversed(range(len(rows[0]))):
        if others[w] <= CHECKS // 2:                                          # it is near a word of zeros
            yield 0
            continue
        values = values or list(values_of(rows, CHECKS))
        S = [v[w] for v in values]
        fixes = mend(255, S, CHECKS) if any(S) else []
        yield None if fixes is None else rows[SIZE - 1][w] ^ dict(fixes).get(SIZE - 1, 0)

def moved(stored):
    """The one file that fits after a run of bytes was lost or added, up to 8 of each word, or None.

    For each number of words that there may have been, one of 18 places is near enough. It is also None if two files fit,
    since nobody can tell which it was."""
    long, found = len(stored), None
    tries = [(n, r * n) for n in range(-(-long // 263), long // 247 + 1) if n * 255 != long for r in range(0, 256, 15)]
    words = lambda n, at, count: [realigned(stored, 255 * n, at, r * n - count, r * n) for r in range(1, 256)]
    for i in range(0, len(tries), 1024):
        some = tries[i:i + 1024]
        side_by_side = [b"".join(row) for row in zip(*(words(n, at, 1) for n, at in some))]
        for (n, at), last in zip(reversed(some), lasts(side_by_side)):
            # The padded file has to end with a 1 and at most 222 zeros. Most tries fail at the last word already.
            if last == 0: last = next((it for it in lasts(words(n, at, min(n, SIZE))) if it != 0), int(n < SIZE))
            if last != 1: continue
            whole = realigned(stored, 255 * n, at, 0, 255 * n)
            # In a file of little but ones, many words are valid. So 64 of them, from everywhere, and then every 100th are
            # looked at first.
            some_words = ([whole[r * n:(r + 1) * n:step] for r in range(255)] for step in (n // 64 + 1, 100))
            if any(None in lasts(rows) for rows in some_words): continue
            file = unmoved(whole, SIZE, CHECKS)
            if file is None: continue
            if found not in (None, file): return None
            found = file
    return found

def restore(stored, size=SIZE, checks=CHECKS):
    file = unmoved(stored, size, checks)
    return moved(stored) if file is None and (size, checks) == (SIZE, CHECKS) else file

if __name__ == "__main__":
    if len(sys.argv) != 4 or sys.argv[1] not in ("protect", "restore"): sys.exit(__doc__)
    if os.path.lexists(sys.argv[3]): sys.exit(f"{sys.argv[3]} exists already, and stays as it is") # before all the work
    try:
        with open(sys.argv[2], "rb") as file: data = file.read()
        out = protect(data) if sys.argv[1] == "protect" else restore(data)
        if out is None: print("too much damage, or not a protected file, or two files fit", file=sys.stderr); sys.exit(2)
        file = open(sys.argv[3], "xb")                                        # x: only if there is still no such file
        try:
            with file: file.write(out)
        except BaseException: os.remove(sys.argv[3]); raise                   # no half file, as from a full disk
    except OSError as error: sys.exit(str(error))
