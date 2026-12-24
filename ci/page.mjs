#!/usr/bin/env node
// Tries the demo page in one browser: ci/page.mjs chromium|firefox|webkit. It needs Playwright and that browser.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { protect, restore } from '../docs/heal.js'

const DOCS = new URL('../docs/', import.meta.url)
const TYPES = { html: 'text/html', css: 'text/css', js: 'text/javascript', jpg: 'image/jpeg', svg: 'image/svg+xml' }
let missed = false
const server = createServer(async (request, response) => {
  // The same page is also at /broken/, where its worker is missing, at /slow/, where the photo takes a second, and at /lost/,
  // where the photo is missing at first, and then the connection breaks.
  const [, fault, name] = /^\/(?:(broken|slow|lost)\/)?(.*)/.exec(new URL(request.url, 'http://localhost').pathname.replace(/\/$/, '/index.html'))
  try {
    assert(fault !== 'broken' || name !== 'worker.js')
    if (fault === 'lost' && name === 'earth.jpg') {
      if (missed) return request.socket.destroy()
      missed = true
      throw new Error()
    }
    if (fault === 'slow' && name === 'earth.jpg') await new Promise(done => setTimeout(done, 1000))
    const body = await readFile(new URL(name, DOCS))
    response.writeHead(200, { 'content-type': TYPES[name.split('.').pop()] }).end(body)
  } catch {
    response.writeHead(404, { 'content-type': TYPES.html }).end('<!doctype html><h1>File not found</h1>')
  }
})
await new Promise(ready => server.listen(0, '127.0.0.1', ready))
const home = `http://127.0.0.1:${server.address().port}/`

const browser = await createRequire(import.meta.url)('playwright')[process.argv[2]].launch()
const complaints = []
async function open (locale, width, path = '') {
  const page = await browser.newPage({ locale, viewport: { width, height: 700 } })
  page.setDefaultTimeout(20_000)
  page.on('pageerror', error => complaints.push(error.message))
  if (path !== 'broken/' && path !== 'lost/') {
    // Firefox reports damaged pictures, and here they are meant to be damaged.
    page.on('console', message => message.type() === 'error' && !/Image corrupt or truncated/.test(message.text()) && complaints.push(message.text()))
    page.on('request', request => /^(blob:)?http:\/\/127\.0\.0\.1:/.test(request.url()) || complaints.push(`asks for ${request.url()}`))
  }
  await page.goto(home + path)
  return page
}

// Moves a slider, over another value first, and compares the result with the one that has to come. The newest value counts.
async function move (page, slider, value, result) {
  const old = await page.locator('#' + slider).evaluate((input, value) => {
    for (const step of [10, value]) {
      input.value = step
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }
    return document.querySelector('#download').getAttribute('href')
  }, String(value))
  assert.equal(old, null, 'a copy with other damage is still on offer')
  await done(page)
  if (result) assert.equal(await page.evaluate(() => document.documentElement.dataset.result), result, `${slider} at ${value}`)
}
const done = page => page.waitForFunction(() => 'result' in document.documentElement.dataset && !('busy' in document.documentElement.dataset))

// Waits until all of the page is about a new file.
async function about (page, what, text) {
  await page.waitForFunction(([what, text]) => document.querySelector(`[data-put=${what}]`).textContent === text, [what, text])
  await done(page)
}

// Drops a file on the page.
async function drop (page, name, bytes) {
  const dataTransfer = await page.evaluateHandle(([name, bytes]) => {
    const transfer = new DataTransfer()
    transfer.items.add(new File([typeof bytes === 'string' ? bytes : new Uint8Array(bytes)], name))
    return transfer
  }, [name, bytes])
  await page.dispatchEvent('main', 'drop', { dataTransfer })
}

// Drags with the mouse, faster than the page can follow. The numbers are parts of the width, which this returns.
async function drag (page, what, from, to) {
  await page.locator(what).scrollIntoViewIfNeeded()
  const { x, y, width, height } = await page.locator(what).boundingBox()
  await page.mouse.move(x + from * width, y + height / 2)
  await page.mouse.down()
  await page.mouse.move(x + to * width, y + height / 2, { steps: 25 })
  await page.mouse.up()
  await done(page)
  return width
}

// Takes the damaged copy that the page offers. All that the page says and shows about it has to be true. (Chromium ignores a
// download after ten others in quick succession, so no page is checked more often.)
async function check (page, original) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator('#download').click()])
  const copy = new Uint8Array(await readFile(await file.path())), stored = protect(original), restored = restore(copy)
  const wrong = [...copy.keys()].filter(p => copy[p] !== stored[p]), inFile = wrong.filter(p => p < original.length).length
  await page.waitForFunction(refused => document.querySelector('#restored').childElementCount === (refused ? 0 : 1), !restored)
  const shown = await page.evaluate(() => {
    const text = name => document.querySelector(`[data-put=${name}]`).textContent
    const style = name => +document.documentElement.style.getPropertyValue(name)
    return { says: document.querySelector('.result [role=status]').innerText.trim(), more: document.querySelector('.result').innerText,
      amount: +document.querySelector('#amount').value, percent: +text('percent'), mended: text('mended'), worst: +text('worst'),
      from: style('--from'), to: style('--to'),
      frames: [...document.querySelectorAll('.frame')].map(({ children: [file, words] }) => [file.childElementCount > 0, words.offsetHeight > 0]) }
  })
  assert(restored === null || original.equals(restored))
  assert.equal(shown.says, restored ? 'Identical to the original, byte for byte.' : 'Too much damage.')
  for (const [file, words] of shown.frames) assert.notEqual(file, words) // Words show if and only if there is no file.
  assert.equal(shown.mended, inFile.toLocaleString('en'))
  assert.equal(/ is whole\./.test(shown.more), !inFile && wrong.length > 0)
  // The stretch that is drawn is the one that is overwritten.
  const { length } = stored, words = length / 255, inWord = new Array(words).fill(0)
  for (const p of wrong) inWord[p % words]++
  assert.equal(shown.worst, Math.max(...inWord))
  assert.equal(shown.percent, shown.amount)
  assert(wrong.length >= shown.amount / 100 * length * .97 - 3, `${wrong.length} of ${length} bytes are wrong at ${shown.amount} %`)
  assert(wrong.every(p => p > shown.from * length - 2 && p < shown.to * length + 2))
}

// How much of the picture in a frame looks different from the photo, and how much of it is empty, in percent.
const compare = (page, frame) => page.evaluate(async frame => {
  const photo = new Image()
  photo.src = 'earth.jpg'
  await photo.decode()
  const [a, b] = [photo, document.querySelector(`#${frame} img`)].map(image => {
    const canvas = document.createElement('canvas'), paper = canvas.getContext('2d')
    canvas.width = 120
    canvas.height = 90
    if (image) paper.drawImage(image, 0, 0, 120, 90)
    return paper.getImageData(0, 0, 120, 90).data
  })
  let different = 0, empty = 0
  for (let i = 0; i < a.length; i += 4) {
    if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 30) different++
    if (b[i + 3] === 0) empty++
  }
  return { different: Math.round(different / a.length * 400), empty: Math.round(empty / a.length * 400) }
}, frame)

const earth = await readFile(new URL('earth.jpg', DOCS))
const text = Buffer.from('Every line of this file is the same.\n'.repeat(500))

async function dragging () {
  const page = await open('en-US', 1280), value = slider => page.locator('#' + slider).inputValue().then(Number)
  await done(page)
  await page.evaluate(() => {
    window.changes = []
    new MutationObserver(() => changes.push(performance.now())).observe(document.querySelector('#damaged'), { childList: true })
  })
  for (const [from, to] of [[.5, .8], [.8, .4], [.4, .9], [.9, .5]]) {
    const width = await drag(page, '#amount', from, to), thumb = 44, stands = await value('amount')
    assert(Math.abs(stands / 10 - (to * width - thumb / 2) / (width - thumb)) < .02, `the slider stands at ${stands} %`)
    await check(page, earth)
  }
  const share = await value('amount') / 100, stretch = async () => await value('place') / 100 * (1 - share)
  for (const [from, to] of [[.26, .7], [.7, 0], [.01, .4], [.4, 1]]) { // The stretch moves as far as the mouse.
    const place = Math.min(1 - share, Math.max(0, await stretch() + to - from))
    await drag(page, '#bar', from, to)
    const begins = await stretch()
    assert(Math.abs(begins - place) < .01, `the stretch begins at ${begins} instead of ${place}`)
    await check(page, earth)
  }
  // More than three flashes in a second can cause seizures, and one is two changes.
  const gaps = await page.evaluate(() => changes.slice(1).map((time, i) => time - changes[i]))
  assert(gaps.length > 5 && Math.min(...gaps) > 200, `the damaged picture changes after ${gaps.map(Math.round)} ms`)
}
await dragging() // before the others, because Firefox ends a drag as soon as another window is in use

await Promise.all([
  async function sample () {
    const page = await open('en-US', 1280)
    await done(page)
    await page.waitForSelector('#damaged img')
    const damaged = await compare(page, 'damaged'), restored = await compare(page, 'restored')
    console.log(`damaged picture: ${damaged.different} % looks different, ${damaged.empty} % is empty`)
    assert(damaged.different > 20 && damaged.empty < 5)
    assert.deepEqual(restored, { different: 0, empty: 0 })
    for (const [amount, result] of [[6.2, 'same'], [6.3, 'refused']]) {
      await move(page, 'amount', amount, result)
      for (const place of [0, 50, 90, 100]) {
        await move(page, 'place', place, result)
        await check(page, earth)
      }
    }
    // A finger that scrolls the page may begin on a slider. What it does there shows only if it stays, and then goes back.
    const touch = (type, value) => page.evaluate(([type, value]) => {
      dispatchEvent(new PointerEvent(type, { isPrimary: true, pointerType: 'touch' }))
      const slider = document.querySelector('#amount')
      if (value) {
        slider.value = value
        slider.dispatchEvent(new Event('input', { bubbles: true }))
      }
      return [slider.value, document.querySelector('[data-put=percent]').textContent]
    }, [type, value])
    for (const stay of [0, 500]) {
      assert.deepEqual(await touch('pointerdown', '1'), ['1', '6.3'])
      await page.waitForTimeout(stay)
      if (stay) assert.equal(await page.locator('[data-put=percent]').first().textContent(), '1.0')
      assert.deepEqual(await touch('pointercancel'), ['6.3', '6.3'])
      await done(page)
    }
    await move(page, 'amount', 0, 'same')
    await check(page, earth)
  },
  async function ownFiles () {
    const page = await open('en-US', 1280, 'slow/') // The first file comes before the photo, which must not replace it.
    for (const file of [text, Buffer.alloc(0), Buffer.from('x'), earth.subarray(0, 5000)]) {
      await page.locator('#file').setInputFiles({ name: 'own.jpg', mimeType: 'image/jpeg', buffer: file })
      await about(page, 'size', file.length.toLocaleString('en'))
      for (const [amount, place, result] of [[6.2, 25, 'same'], [10, 100, 'refused']]) {
        await move(page, 'place', place)
        await move(page, 'amount', amount, result)
        await check(page, file)
        const { length } = await page.locator('#damaged').innerText()
        assert(length < 4000, `${length} letters stand in the frame`)
      }
    }
    await drop(page, 'dropped.txt', String(text))
    await about(page, 'name', 'dropped.txt')
    await drop(page, 'large', 20_000_001) // The file before stays.
    await page.locator('.if-large').first().waitFor()
    await move(page, 'amount', 5, 'same')
    await check(page, text)
    // One that can't be used doesn't keep the photo away, and the words about it stay.
    const slow = await open('en-US', 1280, 'slow/')
    await drop(slow, 'large', 20_000_001)
    await slow.waitForSelector('#damaged img')
    assert(await slow.locator('.if-large').first().isVisible())
  },
  async function withoutPhoto () {
    // What the server sends instead isn't taken for the photo, and an own file works all the same.
    const page = await open('en-US', 1280, 'lost/'), lost = page.locator('.if-photo').first()
    await lost.waitFor()
    assert(!await page.locator('.if-same').first().isVisible() && await page.locator('#damaged').textContent() === '')
    const text = Buffer.from('My own words. '.repeat(300))
    await page.setInputFiles('#file', { name: 'words.txt', mimeType: 'text/plain', buffer: text })
    await page.locator('.if-same').first().waitFor()
    await page.locator('#sample').click()
    await lost.waitFor()
    await move(page, 'amount', 5, 'same')
    await check(page, text)
    assert(!await lost.isVisible())
  },
  async function languages () {
    for (const [locale, path, language] of [['ko-KR', '', 'ko'], ['en-US', '?lang=ko', 'ko'], ['fr-FR', '', 'en']]) {
      const page = await open(locale, 360, path), shown = () => page.evaluate(() => document.documentElement.lang)
      assert.equal(await shown(), language)
      for (const words of [await page.title(), await page.locator('h1').innerText()]) assert.equal(/[가-힣]/.test(words), language === 'ko')
      await page.locator('#language').click()
      assert.notEqual(await shown(), language)
      await move(page, 'place', 100, 'same') // The arrow beside the stretch must not make the page wider.
      const [wide, wrong] = await page.evaluate(() => [document.documentElement.scrollWidth, [...document.querySelectorAll('.en, .ko')]
        .filter(words => words.getClientRects().length && !words.classList.contains(document.documentElement.lang)).map(words => words.textContent)])
      assert(wide <= 360, `the page is ${wide} wide on a phone of 360`)
      assert.deepEqual(wrong, [])
      assert.deepEqual(await page.evaluate(() => { // Words that are in no language would show in both.
        const loose = [], walk = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT)
        while (walk.nextNode()) if (/\p{L}/u.test(walk.currentNode.data) && !walk.currentNode.parentElement.closest('.en, .ko, code, [data-put], noscript')) loose.push(walk.currentNode.data)
        return loose
      }), [])
    }
  },
  async function withoutWorker () {
    const page = await open('en-US', 1280, 'broken/')
    await page.locator('.if-broken').first().waitFor()
    await page.locator('#amount').press('ArrowRight')
    await page.waitForTimeout(500)
    assert(await page.locator('.if-broken').first().isVisible() && !await page.locator('.wait').isVisible())
    // The page can't send anything to another site. (This stands here because complaints don't count on this page.)
    assert.equal(await page.evaluate(() => new Promise(done => {
      addEventListener('securitypolicyviolation', event => done(event.effectiveDirective))
      fetch('http://localhost:9/', { method: 'POST', body: 'x' }).catch(() => setTimeout(done, 1000, 'nothing stopped it'))
    })), 'connect-src')
  }
].map(attempt => attempt()))
await browser.close()
server.close()
assert.deepEqual(complaints, [])
console.log(`${process.argv[2]}: the sample, own files and both languages work`)
