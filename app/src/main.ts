import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import page from '../dist/index.html' with { type: 'text' }
import { version } from '../package.json'
import { Places } from './places'
import { Library } from './readers'
import { addMark, serve } from './server'
import { bringIn, markFiles, stampOf, Store } from './store'
import { alertBox, install, installed, onShortcut, openChat, openWindow, uninstall } from './windows'

const has = (a: string) => process.argv.includes(a)
const failed = (e: unknown) => {
  const why = String((e as Error)?.message ?? e)
  console.error(why)
  if (!has('--no-window')) alertBox(`Margin could not start.\n\n${why}`)
  process.exit(1)
}
process.on('uncaughtException', failed)
process.on('unhandledRejection', failed)

if (has('--version')) {
  console.log(version)
  process.exit()
}
if (has('--uninstall')) {
  const left = uninstall()
  const said = (left ? `Margin is off the Start menu. To finish, delete this file: ${left}` : 'Margin is removed.') + '\n\nYour notebook is still in the .margin folder in your user folder.'
  console.log(said)
  if (!has('--no-window')) alertBox(said)
  process.exit()
}
const home = process.env.MARGIN_HOME || homedir()
const dir = join(home, '.margin')
const lock = join(dir, 'running.json')
const show = async (url: string) => {
  if (has('--no-window')) console.log(url)
  else await openWindow(url).exited
}

// Already open: use that one, so two copies never write the same notebook.
try {
  const r = JSON.parse(readFileSync(lock, 'utf8'))
  const ok = await fetch(`http://127.0.0.1:${r.port}/api/state?rev=0`, { headers: { 'x-margin-key': r.key }, signal: AbortSignal.timeout(1500) })
  const old = ok.ok && (await ok.json()).version !== version
  if (old) {
    await fetch(`http://127.0.0.1:${r.port}/api/quit`, { method: 'POST', headers: { 'x-margin-key': r.key } })
    for (let i = 0; i < 50 && existsSync(lock); i++) await Bun.sleep(100)
    await Bun.sleep(400)
  } else if (ok.ok) {
    await show(`http://127.0.0.1:${r.port}/#k=${r.key}`)
    process.exit()
  }
} catch {}

const store = new Store(dir)
const cacheFile = join(dir, 'chats.json')
let last: any = {}
try {
  if (existsSync(cacheFile)) last = JSON.parse(readFileSync(cacheFile, 'utf8'))
} catch {}
const places = new Places(home, join(dir, 'settings.json'), process.env.MARGIN_HOME ? {} : process.env)
const library = last.v === 2 ? new Library(places, last.files, last.rows, last.spots) : new Library(places)
let saved = ''
const remember = () => {
  const s = JSON.stringify({ v: 2, files: library.cache, rows: [...library.rows.values()], spots: library.lines.spots })
  if (s === saved) return
  writeFileSync(cacheFile + '.tmp', (saved = s))
  renameSync(cacheFile + '.tmp', cacheFile)
}
const key = Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString('hex')

let shortcut = { name: '', stop() {} }
const listen = () => onShortcut(async text => {
  try {
    await library.refresh() // the chat may be newer than the last look
    const hit = await library.locate(text)
    if (!hit) return app.tell({ error: text.trim() ? 'That copied text is not in a recent chat.' : 'Copy some text from a chat first.' })
    app.tell(addMark({ store, library }, hit.chat.app, hit.chat.id, { text: text.trim(), color: 'yellow', msg: hit.msg.id }))
  } catch (e) {
    app.tell({ error: String((e as Error).message) })
  }
})
const app = serve({ store, library, places, page: page as unknown as string, key, version, openChat: (a, id, cwd) => openChat(a, id, cwd, places.one('claude').how === 'chosen' ? { CLAUDE_CONFIG_DIR: places.root('claude') } : {}), shortcut: () => shortcut.name, quit: () => stop() })
writeFileSync(lock, JSON.stringify({ port: app.server.port, key, pid: process.pid }))
void show(app.url)
shortcut = listen()

// Opening a downloaded Margin.exe puts it in place and on the Start menu.
if (!installed() && !has('--portable')) void install().catch(e => app.tell({ error: `Margin works, but could not add itself to the Start menu: ${e.message}` }))

let stamp = ''
const marks = () => {
  const files = markFiles(places.root('claude'))
  const now = stampOf(files)
  if (now === stamp) return
  const chats = new Map(library.chats().filter(c => c.app === 'claude').map(c => [c.id, c]))
  let n = 0
  for (const f of files) {
    try {
      n += bringIn(store.state, JSON.parse(readFileSync(f, 'utf8')), (id, where) => ({ app: 'claude', id, title: chats.get(id)?.title ?? 'Claude Code chat', project: chats.get(id)?.project || where }))
    } catch {
      return // half written: look again on the next round
    }
  }
  stamp = now
  if (n) store.touch()
}

const stop = () => {
  shortcut.stop()
  store.flush(true)
  if (library.ready) remember()
  try {
    if (JSON.parse(readFileSync(lock, 'utf8')).key === key) rmSync(lock)
  } catch {}
  process.exit()
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)

await library.refresh()
remember()
marks()
setInterval(marks, 2500)
// Once the list is up, learn where the messages are, so opening and searching is quick.
void Bun.sleep(400).then(() => library.refresh()).then(() => library.learn()).then(remember).catch(() => {})
// The page asks for news every few seconds. When it is closed, Margin closes too.
let tick = Date.now()
setInterval(() => {
  if (Date.now() - tick > 40_000) app.touch() // the computer was asleep
  tick = Date.now()
  if (app.idle() > 150_000 && !has('--stay')) stop()
}, 10_000)
