// The work behind the page: protects a file, overwrites a stretch of the protected copy, restores it, and compares.
// It runs beside the page, so that the sliders never stall.
import { protect, restore } from './heal.js'

// What a stretch is overwritten with: random values, but always the same ones for the same place. 255 isn't among them.
// In a JPEG it begins a mark, browsers stop drawing there, and all that follows would only be grey.
const noise = new Uint8Array(65521)
for (let i = 0, x = 1; i < noise.length; i++) {
  x = Math.imul(x, 48271) >>> 0
  noise[i] = (x >>> 8) % 255
}

let file, stored
onmessage = ({ data }) => {
  if (data.file) {
    file = data.file
    stored = protect(file)
    postMessage({ total: stored.length })
    return
  }
  const { from, length } = data, words = stored.length / 255
  const damaged = stored.slice(), wrong = new Uint8Array(words)
  for (let p = from; p < from + length; p++) {
    damaged[p] = noise[p % noise.length]
    if (damaged[p] !== stored[p]) wrong[p % words]++
  }
  const start = performance.now()
  const restored = restore(damaged)
  const time = performance.now() - start
  const same = restored !== null && restored.length === file.length && restored.every((byte, p) => byte === file[p])
  const mended = wrong.reduce((a, b) => a + b, 0), worst = wrong.reduce((a, b) => Math.max(a, b), 0)
  postMessage({ from, length, damaged, restored, same, time, mended, worst })
}
