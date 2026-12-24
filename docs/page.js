// Shows what worker.js answers. All words are in index.html, and the attributes of <html> decide which ones show:
// lang; data-result (same or refused); data-hit (what is damaged: the file, or only what healfile added to it, or nothing);
// data-busy, until the newest result is there; data-own, with a file that isn't the sample; data-moved, once the stretch
// was moved; data-problem, if the newest file can't be used. If it is too large or unreadable, or if it is the photo and
// can't be loaded, the file before it stays. If it is broken, the worker has failed, and nothing is shown.
const root = document.documentElement, state = root.dataset
const $ = id => document.getElementById(id)
const amount = $('amount'), place = $('place'), bar = $('bar')
const write = (name, text) => { for (const e of document.querySelectorAll(`[data-put=${name}]`)) if (e.textContent !== `${text}`) e.textContent = text }
const LARGEST = 20e6

let file // { name, bytes, type, kind: 'picture', 'text' or 'data' }
let total // how many bytes its protected copy has, once the worker has made that
let worker // null once it has failed
let waiting, moved, answer

// A slider has moved, or there is a new file. The worker gets one thing at a time, and then the newest.
function change () {
  draw()
  if (!worker) return
  state.busy = ''
  offer()
  moved = waiting
  if (waiting) return
  waiting = true
  const length = Math.round(amount.value / 100 * total)
  worker.postMessage({ from: Math.round(place.value / 100 * (total - length)), length })
}

function receive ({ data, target }) {
  if (target !== worker) return // It is about the file before.
  waiting = false
  if (data.total) {
    total = data.total
    return change()
  }
  answer = { file, ...data }
  if (moved) change()
  else {
    delete state.busy
    offer(data.damaged)
  }
  introduce()
  write('columns', (total / 255).toLocaleString('en'))
  root.style.setProperty('--size', file.bytes.length / total)
  state.result = data.same ? 'same' : 'refused'
  state.hit = data.mended ? 'file' : data.length ? 'added' : 'nothing'
  write('mended', data.mended.toLocaleString('en'))
  write('time', Math.max(1, Math.ceil(data.time)).toLocaleString('en'))
  write('worst', data.worst)
  root.style.setProperty('--worst', data.worst)
  paint()
}

// The damaged copy can be downloaded, but not while a newer one is on its way.
function offer (copy) {
  URL.revokeObjectURL($('download').href)
  if (copy) $('download').href = URL.createObjectURL(new Blob([copy]))
  else $('download').removeAttribute('href')
}

// Says which file it is. Until there is an answer about a new one, all of the page is about the one before.
function introduce () {
  if (file.name) state.own = ''
  else delete state.own
  const name = file.name ?? 'earth.jpg'
  write('name', name)
  write('size', file.bytes.length.toLocaleString('en'))
  write('ending', /\.\w+$/.exec(name) ?? '')
}

// Moves what is drawn below the pictures, at once. The rest of the arithmetic is in style.css.
let drawn
function draw () {
  drawn = [amount.value, place.value].join()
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
    const views = [['damaged', damaged?.subarray(0, file.bytes.length)], ['restored', restored]].map(async ([frame, bytes]) => {
      const view = !bytes ? null : file.kind === 'picture' ? await picture(bytes, file.type) : around(file, bytes, from, from + length)
      view?.setAttribute('aria-labelledby', frame + '-name')
      return () => {
        $(frame).replaceChildren(...view ? [view] : [])
        $(frame).hidden = !view // Then words show instead. WebKit can miss it with :empty.
      }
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
  if (!text) view.setAttribute('aria-hidden', 'true') // Nobody wants to hear 1,200 numbers.
  // In UTF-8, a character can take several bytes. This finds where the one at p begins.
  const whole = p => { while (text && p > 0 && p < end && file.bytes[p] >> 6 === 2) p--; return p }
  const read = (a, b) => text ? new TextDecoder().decode(bytes.subarray(a, b)) : Array.from(bytes.subarray(a, b), hex).join('')
  while (text && to > from && file.bytes[to] >> 6 === 2) to++ // The one that the stretch ends in is damaged, too.
  // Only this much of the file is shown. If the stretch lies behind the file, that is its beginning.
  const start = from < end ? whole(Math.max(0, from - 48)) : 0, stop = whole(Math.min(end, start + 1200))
  from = Math.min(whole(from), stop)
  to = Math.min(whole(to), stop)
  mark.textContent = read(from, to)
  view.append(read(start, from), mark, read(to, stop))
  return view
}
const hex = byte => byte.toString(16).padStart(2, '0') + ' '

function isText (bytes) {
  try { return !new TextDecoder('utf-8', { fatal: true }).decode(bytes).includes('\0') } catch { return false }
}

// Takes a file, or a promise of the photo, which has no name. The worker begins anew, and nothing of the file before is left.
let asked = 0, opened = 0
async function open (source) {
  if (!source) return
  const turn = ++asked, blob = await source
  let bytes, opens
  if (blob?.size <= LARGEST) bytes = await blob.arrayBuffer().then(buffer => new Uint8Array(buffer), () => null)
  if (bytes && blob.type.startsWith('image/')) opens = await picture(bytes, blob.type)
  if (turn < opened) return // One that was chosen later is already open.
  if (!bytes) {
    if (turn === asked) state.problem = !blob ? 'photo' : blob.size > LARGEST ? 'large' : 'unreadable'
    return
  }
  opened = turn
  file = { name: blob.name, bytes, type: blob.type, kind: opens ? 'picture' : isText(bytes) ? 'text' : 'data' }
  worker?.terminate()
  worker = new Worker('worker.js', { type: 'module' })
  worker.onmessage = receive
  worker.onerror = fail
  worker.postMessage({ file: bytes })
  waiting = true
  state.busy = ''
  offer()
  if (turn === asked) delete state.problem // Otherwise it is about one that was chosen later.
}
// If the photo can't be loaded, a server may send a page about that instead.
const photo = () => fetch('earth.jpg').then(answer => answer.blob()).then(blob => blob.type === 'image/jpeg' ? blob : null).catch(() => null)
const sample = () => open(photo())

// The worker can't be loaded, or memory has run out. Nothing of the file before may look like a result of this one.
function fail ({ target }) {
  if (target !== worker) return
  worker.terminate()
  worker = null
  state.problem = 'broken'
  for (const name of ['busy', 'result', 'hit']) delete state[name]
  introduce()
  offer()
  answer = {} // Both frames become empty.
  paint()
}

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

function slide () {
  if (finger) return
  if (place.value !== place.defaultValue) state.moved = ''
  if (worker) delete state.problem // The file before is still there.
  change()
}
amount.oninput = place.oninput = slide

// A finger that scrolls the page often begins on the bar or on the slider. So nothing that it does there shows until it has
// moved sideways, has gone up, or has stayed for a moment. If it scrolls, both go back to where they were.
let finger = null, before = [amount.value, place.value]
onpointerdown = event => {
  if (!event.isPrimary) return
  before = [amount.value, place.value]
  if (event.pointerType === 'mouse') return
  finger = event
  setTimeout(() => { if (finger === event) release() }, 200)
}
onpointermove = ({ clientX, clientY }) => {
  if (finger && Math.abs(clientX - finger.clientX) > Math.abs(clientY - finger.clientY) + 8) release()
}
onpointerup = release
onpointercancel = () => {
  [amount.value, place.value] = before
  release()
}
function release () {
  finger = null
  if (drawn !== [amount.value, place.value].join()) slide()
}

$('language').onclick = () => speak(root.lang === 'ko' ? 'en' : 'ko')
$('file').onclick = ({ target }) => { target.value = '' } // so that the same file can be chosen again
$('file').onchange = ({ target }) => open(target.files[0])
$('sample').onclick = () => { // This button disappears, so the one beside it gets the focus.
  $('file').value = ''
  $('file').focus({ preventScroll: true })
  sample()
}
ondragover = event => { event.preventDefault(); if (event.dataTransfer.types.includes('Files')) state.drop = '' }
ondragleave = event => { if (!event.relatedTarget) delete state.drop }
ondrop = event => {
  event.preventDefault()
  delete state.drop
  $('file').value = '' // It would still name the file before.
  open(event.dataTransfer.files[0])
}

draw()
sample()
