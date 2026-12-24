// protect and restore in the format of ../FORMAT.md, for the page beside this file. This version isn't proved. It has to
// pass the same tests as the proved programs, in ../ci/damage.py.
//
// A word is 223 bytes of the file and 32 bytes for repair. n words lie side by side: byte p belongs to word p % n.
// The bytes for repair are a Reed-Solomon code over GF(256), polynomial 0x11d, with the roots 2^0 to 2^31.

const SIZE = 223, CHECKS = 32, HEIGHT = 255, LIMIT = 16

const EXP = new Uint8Array(510), LOG = new Uint8Array(256)
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = EXP[i + 255] = x
  LOG[x] = i
  x = x << 1 ^ (x > 127 ? 0x11d : 0)
}
const mul = (a, b) => a && b ? EXP[LOG[a] + LOG[b]] : 0

// For each byte, the generator times that byte, without its leading 1 and packed into 8 numbers.
const STEP = new Int32Array(256 * 8)
{
  let g = [1]
  for (let i = 0; i < CHECKS; i++) g = [...g, 0].map((a, j) => a ^ mul(g[j - 1] ?? 0, EXP[i]))
  for (let f = 0; f < 256; f++) for (let j = 0; j < CHECKS; j++) STEP[f * 8 + (j >> 2)] |= mul(f, g[j + 1]) << 24 - 8 * (j & 3)
}

const CRC = new Int32Array(256).map((_, c) => {
  for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xedb88320 : 0)
  return c
})
function crc32 (bytes) {
  let c = -1
  for (let i = 0; i < bytes.length; i++) c = c >>> 8 ^ CRC[(c ^ bytes[i]) & 255]
  return ~c >>> 0
}

// Puts what is left of word w after division by the generator into R, highest first. All of it is 0 if the word is valid.
const R = new Uint8Array(CHECKS), packed = new DataView(R.buffer)
function divide (bytes, n, w) {
  let a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0, h = 0
  for (let p = w, end = SIZE * n; p < end; p += n) {
    const s = (a >>> 24 ^ bytes[p]) << 3
    a = (a << 8 | b >>> 24) ^ STEP[s]
    b = (b << 8 | c >>> 24) ^ STEP[s + 1]
    c = (c << 8 | d >>> 24) ^ STEP[s + 2]
    d = (d << 8 | e >>> 24) ^ STEP[s + 3]
    e = (e << 8 | f >>> 24) ^ STEP[s + 4]
    f = (f << 8 | g >>> 24) ^ STEP[s + 5]
    g = (g << 8 | h >>> 24) ^ STEP[s + 6]
    h = h << 8 ^ STEP[s + 7]
  }
  packed.setInt32(0, a); packed.setInt32(4, b); packed.setInt32(8, c); packed.setInt32(12, d)
  packed.setInt32(16, e); packed.setInt32(20, f); packed.setInt32(24, g); packed.setInt32(28, h)
  let left = 0
  for (let j = 0, p = SIZE * n + w; j < CHECKS; j++, p += n) left |= R[j] ^= bytes[p]
  return left !== 0
}

export function protect (file) {
  const n = Math.floor((file.length + 4) / SIZE) + 1
  const stored = new Uint8Array(HEIGHT * n)
  stored.set(file)
  new DataView(stored.buffer).setUint32(file.length, crc32(file), true)
  stored[file.length + 4] = 1
  for (let w = 0; w < n; w++) {
    divide(stored, n, w)
    for (let j = 0; j < CHECKS; j++) stored[(SIZE + j) * n + w] = R[j]
  }
  return stored
}

// Mends word w of the body with what divide() left in R. False if no valid word is within 16 places.
const S = new Uint8Array(CHECKS), L = new Uint8Array(CHECKS + 1), B = new Uint8Array(CHECKS + 1), old = new Uint8Array(CHECKS + 1)
const places = new Uint8Array(LIMIT), over = new Uint8Array(LIMIT)
function mend (body, n, w) {
  // S: the values of the word at the roots.
  for (let i = 0; i < CHECKS; i++) {
    let v = 0
    for (let j = 0; j < CHECKS; j++) v = (v && EXP[LOG[v] + i]) ^ R[j]
    S[i] = v
  }
  // L: the polynomial that is 0 at the inverse of each wrong place (Berlekamp and Massey). Its degree is l.
  L.fill(0); B.fill(0)
  L[0] = B[0] = 1
  let l = 0
  for (let i = 0, m = 1, b = 1; i < CHECKS; i++, m++) {
    let d = 0
    for (let j = 0; j <= l; j++) d ^= mul(L[j], S[i - j])
    if (!d) continue
    const q = mul(d, EXP[255 - LOG[b]])
    old.set(L)
    for (let j = 0; j + m <= CHECKS; j++) L[j + m] ^= mul(q, B[j])
    if (2 * l <= i) { l = i + 1 - l; B.set(old); b = d; m = 0 }
  }
  if (l > LIMIT) return false
  // Try every place: e is how many places come after it.
  let found = 0
  for (let e = 0; e < HEIGHT; e++) {
    let v = 0
    for (let j = l; j >= 0; j--) v = (v && EXP[LOG[v] + 255 - e]) ^ L[j]
    if (v) continue
    if (found === l) return false
    places[found++] = e
  }
  if (found !== l) return false
  // What to add there (Forney).
  for (let i = 0; i < l; i++) {
    over[i] = 0
    for (let j = 0; j <= i; j++) over[i] ^= mul(L[j], S[i - j])
  }
  for (let k = 0; k < l; k++) {
    const e = places[k], place = HEIGHT - 1 - e
    if (place >= SIZE) continue
    let a = 0, b = 0
    for (let i = l - 1; i >= 0; i--) {
      a = (a && EXP[LOG[a] + 255 - e]) ^ over[i]
      b = (b && EXP[LOG[b] + 255 - e]) ^ (i & 1 ? 0 : L[i + 1])
    }
    body[place * n + w] ^= mul(mul(a, EXP[e]), EXP[255 - LOG[b]])
  }
  return true
}

// The file that fits the bytes as they are, or null.
export function unmoved (stored) {
  const n = stored.length / HEIGHT
  if (n < 1 || n % 1) return null
  const body = stored.slice(0, SIZE * n)
  for (let w = 0; w < n; w++) {
    if (divide(stored, n, w) && !mend(body, n, w)) return null
  }
  let end = body.length
  while (end && !body[end - 1]) end--
  const length = end - 5 // without the checksum and the 1
  if (length < 0 || body[end - 1] !== 1 || Math.floor((length + 4) / SIZE) + 1 !== n) return null
  const file = body.subarray(0, length)
  return new DataView(body.buffer).getUint32(length, true) === crc32(file) ? file : null
}

// Bytes w, w + step and so on of what is stored, once its length is set right at one place, `at`: there, zeros stand for
// what is missing, or what is too much is left out.
function realigned (stored, long, at, w = 0, step = 1) {
  const bytes = new Uint8Array(Math.ceil((long - w) / step))
  for (let i = 0, p = w; p < long; i++, p += step) {
    const q = p < at ? p : p + stored.length - long
    if (p < at || q >= at) bytes[i] = stored[q]
  }
  return bytes
}

// Mends a word of its own. False if no valid word is within 16 places.
function mendWord (word) {
  let others = 0
  for (let p = 0; p < HEIGHT; p++) if (word[p]) others++
  if (others > LIMIT) return !divide(word, 1, 0) || mend(word, 1, 0)
  word.fill(0) // this is quicker to see
  return true
}

// Whether the padded file can end as it has to, with a 1 and at most 222 zeros. Most tries fail at the first word here.
function mayEnd (stored, n, at) {
  for (let w = n - 1; w >= 0 && w >= n - SIZE; w--) {
    const word = realigned(stored, HEIGHT * n, at, w, n)
    if (!mendWord(word)) return false
    if (word[SIZE - 1]) return word[SIZE - 1] === 1
  }
  return n < SIZE
}

// Looks at 64 words that are spread over all of them, and then at every 100th. False if one of them has no valid word nearby.
// In a file of little but ones, a try can find many valid words before the first other one. This ends it soon.
function mayFit (stored, n, at) {
  for (const step of [Math.floor(n / 64) + 1, 100]) {
    for (let w = 0; w < n; w += step) if (!mendWord(realigned(stored, HEIGHT * n, at, w, n))) return false
  }
  return true
}

// The one file that fits after bytes were lost or added in one run, up to 8 of each word. For each number of words that
// there may have been, one of 18 places is near enough. Null also if two files fit, since nobody can tell which it was.
function moved (stored) {
  let found = null
  for (let n = Math.ceil(stored.length / 263); n <= stored.length / 247; n++) {
    if (n * HEIGHT === stored.length) continue
    for (let at = 0; at <= HEIGHT * n; at += 15 * n) {
      const file = mayEnd(stored, n, at) && mayFit(stored, n, at) && unmoved(realigned(stored, HEIGHT * n, at))
      if (!file) continue
      if (found && (found.length !== file.length || found.some((byte, p) => byte !== file[p]))) return null
      found = file
    }
  }
  return found
}

// The file that was protected. Null if none fits, or if two do after bytes were lost or added.
export const restore = stored => unmoved(stored) ?? moved(stored)
