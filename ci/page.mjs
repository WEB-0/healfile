#!/usr/bin/env node
// Tries the demo page in one browser: ci/page.mjs chromium|firefox|webkit. It needs Playwright and that browser.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { restore } from '../docs/heal.js'

const DOCS = new URL('../docs/', import.meta.url)
const TYPES = { html: 'text/html', css: 'text/css', js: 'text/javascript', jpg: 'image/jpeg', svg: 'image/svg+xml' }
const server = createServer(async (request, response) => {
  const name = new URL(request.url, 'http://localhost').pathname.slice(1) || 'index.html'
  try {
    const body = await readFile(new URL(name, DOCS))
    response.writeHead(200, { 'content-type': TYPES[name.split('.').pop()] }).end(body)
  } catch {
    response.writeHead(404).end()
  }
})
await new Promise(ready => server.listen(0, '127.0.0.1', ready))
const home = `http://127.0.0.1:${server.address().port}/`

const browser = await createRequire(import.meta.url)('playwright')[process.argv[2]].launch()
const complaints = []
async function open (locale, width, path = '') {
  const page = await browser.newPage({ locale, viewport: { width, height: 700 } })
  page.setDefaultTimeout(20_000)
  // Firefox reports damaged pictures, and here they are meant to be damaged.
  page.on('console', message => message.type() === 'error' && !/Image corrupt or truncated/.test(message.text()) && complaints.push(message.text()))
  page.on('pageerror', error => complaints.push(error.message))
  page.on('request', request => /^(blob:)?http:\/\/127\.0\.0\.1:/.test(request.url()) || complaints.push(`asks for ${request.url()}`))
  await page.goto(home + path)
  return page
}

// Moves a slider, and compares the result with the one that has to come.
async function move (page, slider, value, result) {
  await page.locator('#' + slider).evaluate((input, value) => {
    input.value = value
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }, String(value))
  await done(page)
  assert.equal(await page.evaluate(() => document.documentElement.dataset.result), result, `${slider} at ${value}`)
}
const done = page => page.waitForFunction(() => 'result' in document.documentElement.dataset && !('busy' in document.documentElement.dataset))

// Restores the damaged copy that the page offers, and says whether that gives the original.
async function downloadGives (page, original) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator('#download').click()])
  const restored = restore(new Uint8Array(await readFile(await file.path())))
  return original === null ? restored === null : restored !== null && original.equals(restored)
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
await Promise.all([
  async function sample () {
    const page = await open('en-US', 1280)
    await done(page)
    await page.waitForSelector('#damaged img')
    const damaged = await compare(page, 'damaged'), restored = await compare(page, 'restored')
    console.log(`damaged picture: ${damaged.different} % looks different, ${damaged.empty} % is empty`)
    assert(damaged.different > 20 && damaged.empty < 5)
    assert.deepEqual(restored, { different: 0, empty: 0 })
    await move(page, 'amount', 6.2, 'same')
    assert(await downloadGives(page, earth))
    await move(page, 'amount', 6.3, 'refused')
    assert(await downloadGives(page, null))
    for (const place of [0, 50, 100]) await move(page, 'place', place, 'refused')
    await move(page, 'amount', 6.2, 'same')
    for (const place of [0, 50, 100]) await move(page, 'place', place, 'same')
    await move(page, 'amount', 0, 'same')
  },
  async function ownFiles () {
    const page = await open('en-US', 1280)
    for (const file of [text, Buffer.alloc(0), Buffer.from('x'), earth.subarray(0, 5000)]) {
      await page.locator('#file').setInputFiles({ name: 'own.jpg', mimeType: 'image/jpeg', buffer: file })
      await done(page)
      await move(page, 'amount', 6.2, 'same')
      assert(await downloadGives(page, file), `${file.length} bytes`)
      await move(page, 'amount', 10, 'refused')
    }
  },
  async function languages () {
    for (const [locale, path, language] of [['ko-KR', '', 'ko'], ['en-US', '?lang=ko', 'ko'], ['fr-FR', '', 'en']]) {
      const page = await open(locale, 360, path), shown = () => page.evaluate(() => document.documentElement.lang)
      assert.equal(await shown(), language)
      const korean = /[가-힣]/.test(await page.locator('h1').innerText())
      assert.equal(korean, language === 'ko')
      await page.locator('#language').click()
      assert.notEqual(await shown(), language)
      const wide = await page.evaluate(() => document.documentElement.scrollWidth)
      assert(wide <= 360, `the page is ${wide} wide on a phone of 360`)
    }
  }
].map(attempt => attempt()))
await browser.close()
server.close()
assert.deepEqual(complaints, [])
console.log(`${process.argv[2]}: the sample, own files and both languages work`)
