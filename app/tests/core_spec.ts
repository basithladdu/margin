import { expect, setDefaultTimeout, test } from 'bun:test'
import { appendFileSync, existsSync, mkdirSync, symlinkSync, readdirSync, renameSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { apply, chatKey, find, fresh, newId, page, pageFor, toMarkdown, type Op } from '../src/model'
import { Lines } from '../src/lines'
import { Places } from '../src/places'
import { Library } from '../src/readers'
import { bringIn, markFiles, Store } from '../src/store'
import { AG, CLAUDE, CODEX, home, T3 } from './fixture'

setDefaultTimeout(30000) // a busy disk is not a failure

test('reads the chats of all four apps and leaves helper and duplicate chats out', async () => {
  const lib = new Library(home())
  await lib.refresh()
  expect(Object.fromEntries(lib.chats().map(c => [c.app, [c.id, c.title, c.project]]))).toEqual({
    claude: [CLAUDE, 'Route data on the phone', 'bus-tracker'], codex: [CODEX, 'Arrival time accuracy', 'bus-tracker'],
    t3: [T3, 'Map tiles', 'maps'], antigravity: [AG, 'Stop names overflow', ''],
  })
  expect(lib.chats().length).toBe(4)
  expect((await lib.read('claude', CLAUDE))!.map(m => m.text)[0]).toBe('What should we keep on the phone?')
  expect((await lib.read('claude', CLAUDE))!.length).toBe(2)
  expect((await lib.read('codex', CODEX))!.map(m => m.who)).toEqual(['me', 'bot'])
  expect((await lib.read('t3', T3))![0]!.text).toContain('40 MB')
  expect((await lib.read('antigravity', AG))!.map(m => m.text)).toEqual(['Stop names overflow', 'Let the name wrap to two lines first.'])
  expect(await lib.read('claude', '../../secret')).toBeNull()
})
test('a computer with none of the apps gives an empty list', async () => {
  const lib = new Library(join(home(), 'nobody'))
  await lib.refresh()
  expect(lib.chats()).toEqual([])
})
test('finds where copied text came from, ignoring Markdown marks', async () => {
  const lib = new Library(home())
  await lib.refresh()
  expect((await lib.locate('Cache the route shapes\non the phone'))?.chat.app).toBe('claude')
  expect(await lib.locate('words that are in no chat at all')).toBeNull()
})
test('every change can be undone, and a bad batch changes nothing', () => {
  const s = fresh(), sec = s.books[1]!.sections[0]!, p = sec.pages[0]!, before = JSON.stringify(s)
  const x = { id: newId(), k: 'tx', text: 'hello', at: 1 }
  const steps: Op[] = [
    { op: 'add', kind: 'item', in: p.id, value: x }, { op: 'set', kind: 'item', id: x.id, patch: { text: 'bye' } },
    { op: 'add', kind: 'page', in: sec.id, value: page('Second') }, { op: 'move', id: p.id, to: sec.id },
    { op: 'batch', ops: [{ op: 'set', kind: 'page', id: p.id, patch: { sub: true } }, { op: 'del', kind: 'page', id: p.id }] },
  ]
  const back = steps.map(o => apply(s, o)).reverse()
  expect(find(s, 'page', p.id)).toBeNull()
  for (const o of back) apply(s, o)
  expect(JSON.parse(JSON.stringify(s))).toEqual(JSON.parse(before))
  expect(() => apply(s, { op: 'batch', ops: [{ op: 'del', kind: 'page', id: p.id }, { op: 'del', kind: 'page', id: 'nope' }] })).toThrow()
  expect(JSON.parse(JSON.stringify(s))).toEqual(JSON.parse(before))
  expect(() => apply(s, { op: 'set', kind: 'book', id: s.books[0]!.id, patch: { color: 'red;background:url(x)' } })).toThrow()
  expect(() => apply(s, { op: 'set', kind: 'book', id: s.books[0]!.id, patch: { id: 'x' } })).toThrow()
})
test('Margin 0.4 marks carry over once, with notes and sketches', () => {
  const h = home(), s = fresh(), raw = JSON.parse(readFileSync(markFiles(join(h, '.claude'))[0]!, 'utf8'))
  const chat = (id: string, where: string) => ({ app: 'claude' as const, id, title: 'Route data on the phone', project: where })
  expect(bringIn(s, raw, chat)).toBe(2)
  expect(bringIn(s, raw, chat)).toBe(0)
  const p = pageFor(s, chat(CLAUDE, 'bus-tracker'))
  expect(p.items.map(x => x.k)).toEqual(['hl', 'sk'])
  expect(toMarkdown(p)).toContain('Check the size #maps')
  // Deleting it here is final; erasing it in Claude Code removes it only when named.
  bringIn(s, { highlights: {}, sketches: [] }, chat)
  expect(p.items.length).toBe(2)
  bringIn(s, { highlights: {}, sketches: raw['margin-v1'].sketches, removed: ['h1'] }, chat)
  expect(p.items.map(x => x.k)).toEqual(['sk'])
  expect(chatKey('claude', CLAUDE)).toBe(p.chat!)
})
test('a damaged notebook is set aside and yesterday’s copy is used', () => {
  const dir = join(home(), '.margin'), a = new Store(dir)
  a.change({ op: 'set', kind: 'book', id: a.state.books[1]!.id, patch: { name: 'Kept' } })
  a.flush()
  writeFileSync(a.file, '{"v":1,"boo')
  const b = new Store(dir)
  expect(b.state.books[1]!.name).toBe('Kept')
  expect(b.notice).toContain('could not be read')
  expect(readdirSync(dir).some(f => f.startsWith('notebook.unreadable'))).toBe(true)
  expect(existsSync(b.file)).toBe(false)
})

test('a chat file is read once, then only its new end; a rewritten file is read again', async () => {
  const f = join(home(), 'chat.jsonl')
  const row = (n: number | string) => JSON.stringify({ m: n }) + '\n'
  const rule = { keep: (l: Buffer) => l.includes('"m"'), has: (r: any) => !!r?.m }
  const lines = new Lines()
  const all = async () => (await lines.read(f, rule)).map(r => r.m)
  writeFileSync(f, row(1) + '{"tool":"' + 'x'.repeat(9_000_000) + '"}\n' + row('é2') + '{"m":3')
  expect(await all()).toEqual([1, 'é2'])
  const done = lines.spots[f]!.done
  appendFileSync(f, '}')
  expect(await all()).toEqual([1, 'é2', 3]) // finished, but no line break yet
  appendFileSync(f, '\n' + row(4))
  expect(await all()).toEqual([1, 'é2', 3, 4])
  expect(lines.spots[f]!.done).toBeGreaterThan(done)
  expect(JSON.stringify(lines.spots)).not.toContain('tool')
  writeFileSync(f, row('a') + row('b'.repeat(200)) + row('c'))
  expect((await all()).length).toBe(3)
  // Kept between runs, and two readers at once agree.
  const again = new Lines(JSON.parse(JSON.stringify(lines.spots)))
  const [x, y] = await Promise.all([again.read(f, rule), again.read(f, rule)])
  expect(x).toEqual(y)
  expect(again.changed).toBe(false)
})

test('undo of something that was not set before survives being sent as JSON', () => {
  const s = fresh()
  const p = s.books[1]!.sections[0]!.pages[0]!
  const sent = (o: Op): Op => JSON.parse(JSON.stringify(o))
  const back = apply(s, { op: 'set', kind: 'page', id: p.id, patch: { sub: true } })
  const redo = apply(s, sent(back))
  expect('sub' in p).toBe(false)
  apply(s, sent(redo))
  expect(p.sub).toBe(true)
  expect(() => apply(s, { op: 'set', kind: 'page', id: p.id, patch: {}, unset: ['id'] })).toThrow()
})

test('a moved folder is followed by the app setting, or by telling Margin', async () => {
  const h = home()
  const away = join(h, 'elsewhere')
  mkdirSync(away)
  renameSync(join(h, '.claude'), join(away, 'my-claude'))
  renameSync(join(h, '.codex'), join(away, '.codex'))
  const file = join(h, 'settings.json')
  // Claude Code says where it is; an app setting that points nowhere is ignored.
  const places = new Places(h, file, { CLAUDE_CONFIG_DIR: join(away, 'my-claude'), T3CODE_HOME: join(h, 'nowhere') })
  const lib = new Library(places)
  await lib.refresh()
  expect(lib.chats().map(c => c.app).sort()).toEqual(['antigravity', 'claude', 't3'])
  expect(places.one('codex').found).toBe(false)
  expect(() => places.choose('codex', 'elsewhere')).toThrow(/whole path/)
  expect(() => places.choose('codex', join(h, 'nowhere'))).toThrow(/does not exist/)
  expect(() => places.choose('codex', join(away, 'my-claude', 'projects'))).toThrow(/no Codex chats/)
  // The folder above it, in quotes as Windows copies it, is close enough.
  places.choose('codex', `"${away}"`)
  await lib.again()
  expect(lib.chats().length).toBe(4)
  expect((await lib.read('codex', CODEX))!.length).toBeGreaterThan(0)
  expect(new Places(h, file).one('codex')).toMatchObject({ how: 'chosen', found: true, path: join(away, '.codex') })
  places.choose('codex', '')
  expect(places.one('codex').how).toBe('usual')
})

test('a project folder moved to another drive with a link left behind is still read, and a lost drive loses nothing', async () => {
  const h = home()
  const root = join(h, '.claude/projects')
  const name = readdirSync(root)[0]!
  const drive = join(h, 'other-drive')
  renameSync(join(root, name), drive)
  symlinkSync(drive, join(root, name), 'junction')
  const lib = new Library(new Places(h))
  await lib.refresh()
  expect(lib.chats().filter(c => c.app === 'claude').length).toBe(1)
  renameSync(drive, drive + '-unplugged')
  await lib.refresh()
  expect(lib.chats().filter(c => c.app === 'claude').length).toBe(0)
  expect(lib.chats().length).toBe(3)
  renameSync(drive + '-unplugged', drive)
  await lib.refresh()
  expect((await lib.read('claude', CLAUDE))!.length).toBe(2)
})
