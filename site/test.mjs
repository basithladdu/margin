// Uses the website the way a visitor does, in Firefox and in WebKit, the engine inside Safari.
//   npm install --no-save --ignore-scripts playwright-core@1.66.1
//   npx playwright-core install firefox webkit
//   node site/test.mjs            the files in site/public
//   node site/test.mjs https://…  a live copy
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join } from 'node:path'
import { devices, firefox, webkit } from 'playwright-core'

const dir = join(import.meta.dirname, 'public')
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' }
const sha = f => readFile(join(dir, f)).then(b => createHash('sha256').update(b).digest('hex').slice(0, 8))
const html = await readFile(join(dir, 'index.html'), 'utf8')
for (const f of ['site.css', 'site.js']) assert.ok(html.includes(`"${f}?v=${await sha(f)}"`), `${f} changed. Browsers keep the old one until index.html says ${f}?v=${await sha(f)}`)
assert.ok((await readFile(join(dir, '404.html'), 'utf8')).includes(`/site.css?v=${await sha('site.css')}"`), '404.html needs the new site.css address too')
const csp = (await readFile(join(dir, '_headers'), 'utf8')).match(/Content-Security-Policy: (.*)/)[1].trim()
const server = createServer(async (q, r) => {
  const path = new URL(q.url, 'http://x').pathname
  const file = path === '/' ? '/index.html' : path
  try {
    const body = await readFile(join(dir, file))
    r.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'content-security-policy': csp }).end(body)
  } catch {
    r.writeHead(404).end()
  }
})
await new Promise(ok => server.listen(0, '127.0.0.1', ok))
const url = process.argv[2] ?? `http://127.0.0.1:${server.address().port}/`

const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:162.0) Gecko/20100101 Firefox/162.0'
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Safari/605.1.15'
const desk = { viewport: { width: 1280, height: 860 } }
const runs = [
  ['Firefox on Windows', firefox, { ...desk, userAgent: WINDOWS }, 'Download for Windows'],
  ['Firefox, less motion', firefox, { ...desk, userAgent: WINDOWS, reducedMotion: 'reduce' }, 'Download for Windows'],
  ['Safari on a Mac', webkit, { ...desk, userAgent: MAC }, 'Get the Claude Code mod'],
  ['Safari at iPhone size', webkit, devices['iPhone 13'], 'See how to install it'],
]

async function visit([name, engine, options, button]) {
  const browser = await engine.launch()
  const p = await (await browser.newContext(options)).newPage()
  const errors = [], outside = []
  p.on('pageerror', e => errors.push(String(e)))
  p.on('request', r => /^(data|blob):/.test(r.url()) || r.url().startsWith(new URL(url).origin) || outside.push(r.url()))
  const js = (f, a) => p.evaluate(f, a)
  const show = (sel, block = 'center') => js(([s, block]) => document.querySelector(s).scrollIntoView({ block, behavior: 'instant' }), [sel, block])
  await p.goto(url)
  assert.equal(await p.locator('#get').textContent(), button)

  // The film: a sentence lands in the notebook with a note under it.
  await show('#book')
  await p.waitForFunction(() => document.querySelector('#stage .why')?.textContent === 'Check the size on a cheap phone', null, { timeout: 20000 })
  assert.ok((await js(() => document.documentElement.scrollWidth - innerWidth)) <= 0, 'scrolls sideways')

  // A visitor's own highlight in the demo.
  await p.waitForFunction(() => document.querySelector('#again').textContent !== 'Stop')
  await p.locator('#stage [data-chat=claude] .s').nth(1).click()
  await p.locator('#row .green').click()
  await p.waitForFunction(() => document.querySelectorAll('#stage .line').length === 2)

  // Any words on the page go to Your page.
  const keep = async (sel, color, n) => {
    await show(sel)
    await js(sel => {
      const text = document.createTreeWalker(document.querySelector(sel), NodeFilter.SHOW_TEXT).nextNode()
      const range = document.createRange()
      range.setStart(text, 0)
      range.setEnd(text, 12)
      getSelection().removeAllRanges()
      getSelection().addRange(range)
      document.dispatchEvent(new PointerEvent('pointerup'))
    }, sel)
    await p.locator('#pop .' + color).click()
    await p.waitForFunction(n => document.querySelector('#count').textContent === String(n), n)
  }
  await keep('#notebook .say', 'pink', 1)
  await keep('#limits li', 'blue', 2)
  await p.locator('#lines .why').first().click()
  await p.keyboard.type('Good for notes')
  assert.equal(await p.locator('#lines .why').first().textContent(), 'Good for notes')

  // Draw, undo, remove.
  await show('#mine', 'end')
  await p.locator('[data-tool=pen]').click()
  const box = await p.locator('#mine').boundingBox()
  const x = box.x + box.width / 2, y = box.y + box.height - 120
  await p.mouse.move(x, y)
  await p.mouse.down()
  for (let i = 1; i < 12; i++) await p.mouse.move(x + i * 8, y - 10 * Math.sin(i))
  await p.mouse.up()
  assert.equal(await p.locator('#ink path').count(), 1)
  await p.locator('#undo').click()
  assert.equal(await p.locator('#ink path').count(), 0)
  await p.locator('[data-tool=type]').click()
  await p.locator('.drop').first().click()
  assert.equal(await p.locator('#count').textContent(), '1')

  assert.ok(await js(async () => {
    for (const i of document.images) (i.loading = 'eager'), await i.decode()
    return [...document.images].every(i => i.naturalWidth)
  }), 'a picture is missing')
  assert.deepEqual([errors, outside], [[], []])
  console.log('ok ', name)
  await browser.close()
}
// Two at a time: one Firefox and one WebKit.
await Promise.all([firefox, webkit].map(async engine => {
  for (const run of runs) if (run[1] === engine) await visit(run)
}))
server.close()
