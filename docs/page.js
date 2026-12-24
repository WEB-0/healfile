// Shows what worker.js answers. All words are in index.html, and the attributes of <html> decide which ones show:
// lang; data-result (same or refused); data-hit (what lies under the stretch: the file, or only what healfile added to it,
// or nothing); data-busy, until the newest result is there; data-own, with a file that isn't the sample; data-problem, if
// the newest file can't be used (large, unreadable or broken). Then the last one stays.
const root = document.documentElement, state = root.dataset
const $ = id => document.getElementById(id)
const amount = $('amount'), place = $('place'), bar = $('bar')
const write = (name, text) => { for (const e of document.querySelectorAll(`[data-put=${name}]`)) e.textContent = text }
const LARGEST = 20e6

let file // { bytes, type, kind: 'picture', 'text' or 'data' }
let total // how many bytes its protected copy has, once the worker has made that
let worker, waiting, moved, answer

// A slider has moved, or there is a new file. The worker gets one thing at a time, and then the newest.
function change () {
  draw()
  delete state.problem
  state.busy = ''
  moved = waiting
  if (waiting) return
  waiting = true
  const length = Math.round(amount.value / 100 * total)
  worker.postMessage({ from: Math.round(place.value / 100 * (total - length)), length })
}

function receive ({ data, target }) {
  if (target !== worker) return // It is about the last file.
  waiting = false
  if (data.total) {
    total = data.total
    root.style.setProperty('--size', file.bytes.length / total)
    return change()
  }
  answer = { file, ...data }
  if (moved) change()
  else delete state.busy
  state.result = data.same ? 'same' : 'refused'
  state.hit = !data.length ? 'nothing' : data.from < file.bytes.length ? 'file' : 'added'
  write('length', data.length.toLocaleString('en'))
  write('time', Math.ceil(data.time).toLocaleString('en'))
  write('worst', data.worst)
  root.style.setProperty('--worst', data.worst)
  URL.revokeObjectURL($('download').href)
  $('download').href = URL.createObjectURL(new Blob([data.damaged]))
  paint()
}

// Moves what is drawn below the pictures, at once. The rest of the arithmetic is in style.css.
function draw () {
  const share = amount.value / 100, from = place.value / 100 * (1 - share), to = from + share
  const begin = Math.floor(from * 255), last = Math.floor(to * 255)
  const values = { from, to, share, begin, last, first: from * 255 - begin, end: to * 255 - last }
  for (const name in values) root.style.setProperty('--' + name, values[name].toFixed(5))
  write('percent', (+amount.value).toFixed(1))
}

// Shows the newest answer in both frames. The colours of a damaged picture change completely each time, and flashes can
// cause seizures. So this waits a quarter of a second between two of them.
let painted, painting = false
async function paint () {
  if (painting) return
  painting = true
  while (painted !== answer) {
    painted = answer
    const { file, from, length, damaged, restored } = painted
    const views = [['damaged', damaged.subarray(0, file.bytes.length)], ['restored', restored]].map(async ([frame, bytes]) => {
      const view = !bytes ? null : file.kind === 'picture' ? await picture(bytes, file.type) : around(file, bytes, from, from + length)
      view?.setAttribute('aria-labelledby', frame + '-name')
      return () => $(frame).replaceChildren(...view ? [view] : [])
    })
    for (const show of await Promise.all(views)) show()
    await new Promise(done => setTimeout(done, 250))
  }
  painting = false
}

// A picture of the bytes, ready to be shown, or null if the browser can't open them.
async function picture (bytes, type) {
  const image = new Image()
  image.src = URL.createObjectURL(new Blob([bytes], { type }))
  const opens = await new Promise(done => { image.onload = () => done(image.naturalWidth > 0); image.onerror = () => done(false) })
  if (opens) await image.decode().catch(() => {}) // Browsers may call a damaged picture an error, and draw it all the same.
  URL.revokeObjectURL(image.src)
  return opens ? image : null
}

// For all other files: what stands around the beginning of the stretch, with the stretch marked.
function around (file, bytes, from, to) {
  const view = document.createElement('pre'), mark = document.createElement('mark'), end = bytes.length
  const text = file.kind === 'text'
  // In UTF-8, a character can take several bytes. This finds where the one at p begins.
  const whole = p => { while (text && p > 0 && p < end && file.bytes[p] >> 6 === 2) p--; return p }
  const read = (a, b) => text ? new TextDecoder().decode(bytes.subarray(a, b)) : Array.from(bytes.subarray(a, b), hex).join('')
  from = Math.min(whole(from), end)
  to = Math.min(whole(to), end)
  const start = from < end ? whole(Math.max(0, from - 48)) : 0, stop = whole(Math.min(end, start + 1200))
  mark.textContent = read(from, Math.min(to, stop))
  view.append(read(start, from), mark, read(Math.min(to, stop), stop))
  return view
}
const hex = byte => byte.toString(16).padStart(2, '0') + ' '

function isText (bytes) {
  try { return !new TextDecoder('utf-8', { fatal: true }).decode(bytes).includes('\0') } catch { return false }
}

// Takes a file, or the sample, which has no name. The worker begins anew, so that nothing is left of the last file.
let newest
async function open (blob) {
  if (!blob) return
  newest = blob
  let bytes, opens
  if (blob.size <= LARGEST) bytes = await blob.arrayBuffer().then(buffer => new Uint8Array(buffer), () => null)
  if (bytes && blob.type.startsWith('image/')) opens = await picture(bytes, blob.type)
  if (newest !== blob) return
  if (!bytes) { state.problem = blob.size > LARGEST ? 'large' : 'unreadable'; return }
  file = { bytes, type: blob.type, kind: opens ? 'picture' : isText(bytes) ? 'text' : 'data' }
  worker?.terminate()
  worker = new Worker('worker.js', { type: 'module' })
  worker.onmessage = receive
  worker.onerror = () => { state.problem = 'broken'; delete state.busy }
  worker.postMessage({ file: bytes })
  waiting = true
  state.busy = ''
  if (blob.name) state.own = ''
  else delete state.own
  const name = blob.name ?? 'earth.jpg'
  write('name', name)
  write('size', bytes.length.toLocaleString('en'))
  write('ending', /\.\w+$/.exec(name) ?? '')
}
const sample = async () => open(await (await fetch('earth.jpg')).blob())

// Noise for whatever is overwritten: dark and light cells, over the colour of damage.
const tile = document.createElement('canvas'), cells = tile.getContext('2d')
tile.width = tile.height = 128
for (let i = 0, x = 1; i < 1024; i++) {
  x = Math.imul(x, 48271) >>> 0
  cells.fillStyle = ['#0009', '#fffc', '#0000', '#fff5'][x >>> 28 & 3]
  cells.fillRect(i % 32 * 4, (i >> 5) * 4, 4, 4)
}
tile.toBlob(blob => root.style.setProperty('--noise', `url(${URL.createObjectURL(blob)})`))

// The stretch can be grabbed, or put elsewhere with a tap. A finger that moves up or down still scrolls the page.
let grip
function drag (event) {
  const { left, width } = bar.getBoundingClientRect(), share = amount.value / 100, x = event.clientX - left
  if (event.type === 'pointerdown') {
    const at = x - place.value / 100 * (1 - share) * width
    grip = at > -24 && at < share * width + 24 ? at : share * width / 2
    bar.setPointerCapture(event.pointerId)
  } else if (bar.hasPointerCapture(event.pointerId)) {
    place.value = (x - grip) / (width - share * width) * 100
    place.oninput()
  }
}
bar.onpointerdown = bar.onpointermove = bar.onpointerup = drag

amount.oninput = change
place.oninput = () => { state.moved = ''; change() }
$('language').onclick = () => { root.lang = root.lang === 'ko' ? 'en' : 'ko' }
$('file').onchange = ({ target }) => { open(target.files[0]); target.value = '' }
$('sample').onclick = sample
ondragover = event => { event.preventDefault(); state.drop = '' }
ondragleave = event => { if (!event.relatedTarget) delete state.drop }
ondrop = event => { event.preventDefault(); delete state.drop; open(event.dataTransfer.files[0]) }

waiting = true
draw()
sample()
