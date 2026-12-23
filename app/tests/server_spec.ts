import { afterAll, beforeAll, expect, setDefaultTimeout, test } from 'bun:test'
import { join } from 'node:path'
import { Library } from '../src/readers'
import { Places } from '../src/places'
import { serve } from '../src/server'
import { Store } from '../src/store'
import { openCommand } from '../src/windows'
import { CLAUDE, CODEX, home } from './fixture'

setDefaultTimeout(30000)
const key = 'k'.repeat(48)
let app: ReturnType<typeof serve>, store: Store, base = ''
const opened: string[][] = []
const call = (path: string, body?: unknown, headers: Record<string, string> = { 'x-margin-key': key }) => fetch(base + path, { method: body ? 'POST' : 'GET', headers, ...(body ? { body: JSON.stringify(body) } : {}) })

beforeAll(async () => {
  const h = home()
  const places = new Places(h, join(h, 'settings.json'))
  const library = new Library(places)
  await library.refresh()
  store = new Store(join(h, '.margin'))
  app = serve({ store, library, places, page: '<p>page', key, version: 'x', openChat: (...a) => void opened.push(a), shortcut: () => '' })
  base = `http://127.0.0.1:${app.server.port}`
})
afterAll(() => {
  store.flush()
  app.server.stop(true)
})

test('nothing is given out without the key', async () => {
  for (const headers of [{}, { 'x-margin-key': 'wrong' }] as Record<string, string>[])
    for (const p of ['/api/state', '/api/chats', `/api/chat?app=claude&id=${CLAUDE}`]) {
      const r = await call(p, undefined, headers)
      expect(r.status).toBe(403)
      expect(await r.text()).not.toContain('route')
    }
  expect((await call('/')).headers.get('content-security-policy')).toContain("default-src 'none'")
})
test('a web address pointed at this computer is refused', async () => {
  expect((await call('/', undefined, { host: 'evil.example' })).status).toBe(421)
  expect((await call('/api/state', undefined, { host: 'evil.example', 'x-margin-key': key })).status).toBe(421)
})
test('a highlight from Codex and one from Claude Code land in the same notebook', async () => {
  for (const [a, id, text] of [['codex', CODEX, 'Show a range'], ['claude', CLAUDE, 'Cache the route shapes']]) expect((await call('/api/mark', { app: a, id, text, color: 'yellow' })).status).toBe(200)
  const s = (await (await call('/api/state?rev=0')).json()).state
  const sec = s.books[0].sections.find((x: any) => x.name === 'bus-tracker')
  expect(sec.pages.map((p: any) => p.items[0].app).sort()).toEqual(['claude', 'codex'])
})
test('Margin stays open while a window is, and knows when it closes', async () => {
  const c = new AbortController()
  const r = await fetch(base + '/api/hold', { headers: { 'x-margin-key': key }, signal: c.signal })
  await r.body!.getReader().read()
  await Bun.sleep(60)
  expect(app.idle()).toBe(0)
  c.abort()
  await Bun.sleep(400)
  expect(app.idle()).toBeGreaterThan(0)
})
test('bad requests change nothing', async () => {
  const rev = store.rev
  expect((await call('/api/mark', { app: 'claude', id: 'nope', text: 'x', color: 'yellow' })).status).toBe(400)
  expect((await call('/api/mark', { app: 'claude', id: CLAUDE, text: 'x', color: 'red' })).status).toBe(400)
  expect((await call('/api/op', { op: 'add', kind: 'page', in: 'nope', value: {} })).status).toBe(400)
  expect((await call('/api/open', { app: 'claude', id: 'a & calc.exe' })).status).toBe(404)
  expect(store.rev).toBe(rev)
  expect(opened).toEqual([])
})
test('chat links are exact and never take odd ids', () => {
  expect(openCommand('codex', CODEX)).toContain(`codex://threads/${CODEX}`)
  const cmd = openCommand('claude', CLAUDE, () => 'C:\\tools\\claude.exe')
  expect(cmd.slice(-3)).toEqual(['C:\\tools\\claude.exe', '--resume', CLAUDE])
  // Full paths, so a claude.cmd or cmd.exe inside a project is never the one that runs.
  for (const exe of [cmd[0]!, cmd[4]!]) expect(exe).toMatch(/[\\/]System32[\\/]cmd\.exe$/)
  expect(() => openCommand('claude', 'x & calc.exe')).toThrow()
})

test('a wrong folder is refused with a reason, and nothing changes', async () => {
  const before = await (await call('/api/places')).json()
  expect(before.places.every((p: any) => p.found)).toBe(true)
  const r = await call('/api/places', { app: 'codex', path: 'C:/Windows' })
  expect([r.status, (await r.json()).error]).toEqual([400, 'There are no Codex chats in that folder. Look for the one with "sessions" inside it.'])
  expect(await (await call('/api/places')).json()).toEqual(before)
  const same = await (await call('/api/places', { app: 'codex', path: before.places.find((p: any) => p.app === 'codex').path })).json()
  expect(same.chats.filter((c: any) => c.app === 'codex').length).toBe(1)
})
