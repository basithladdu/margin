// The notebook's page and data, served to this computer only. Every data request
// needs the key made at start-up, so other pages in the browser cannot read chats.
import { timingSafeEqual } from 'node:crypto'
import { APP_NAME, chatKey, MARKS, newId, pageFor, type AppId, type Mark, type Op } from './model'
import type { Places } from './places'
import type { Library } from './readers'
import type { Store } from './store'

export type Deps = { store: Store; library: Library; places: Places; page: string; key: string; version: string; openChat: (app: AppId, id: string, cwd: string) => void; shortcut: () => string; quit?: () => void }
const APPS = Object.keys(APP_NAME)

export function addMark(d: Pick<Deps, 'store' | 'library'>, app: AppId, id: string, m: { text: string; color: Mark; msg?: string }) {
  const c = d.library.chats().find(x => x.app === app && x.id === id)
  if (!c) throw new Error('That chat is not on this computer any more')
  const p = pageFor(d.store.state, c)
  const item = { id: newId(), k: 'hl' as const, text: m.text, color: m.color, app, chat: id, ...(m.msg ? { msg: m.msg } : {}), at: Date.now() }
  p.items.push(item)
  d.store.touch()
  return { page: p.id, title: p.title, item: item.id }
}

export function serve(d: Deps, port = 0) {
  const want = Buffer.from(d.key)
  let seen = Date.now()
  let windows = 0
  let captured: { title: string; page: string } | { error: string } | null = null
  const headers = {
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    'x-frame-options': 'DENY',
    'content-security-policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  }
  const json = (v: unknown, status = 200) => Response.json(v, { status, headers })
  const server = Bun.serve({
    hostname: '127.0.0.1',
    port,
    maxRequestBodySize: 24 * 1024 * 1024,
    async fetch(req, srv) {
      const url = new URL(req.url)
      if (req.headers.get('host') !== `127.0.0.1:${srv.port}`) return new Response('Not here', { status: 421 })
      if (req.method === 'GET' && url.pathname === '/') return new Response(d.page, { headers: { ...headers, 'content-type': 'text/html; charset=utf-8' } })
      if (!url.pathname.startsWith('/api/')) return new Response('Not found', { status: 404, headers })
      const got = Buffer.from(req.headers.get('x-margin-key') ?? '')
      if (got.length !== want.length || !timingSafeEqual(got, want)) return json({ error: 'Open Margin again from its icon.' }, 403)
      seen = Date.now()
      const q = url.searchParams
      try {
        switch (`${req.method} ${url.pathname}`) {
          case 'GET /api/state': {
            const news = captured
            captured = null
            const base = { rev: d.store.rev, ready: d.library.ready, captured: news }
            return json(Number(q.get('rev')) === d.store.rev ? base : { ...base, state: { ...d.store.state, seen: {} }, notice: d.store.notice, version: d.version, shortcut: d.shortcut() })
          }
          case 'GET /api/hold': // stays open as long as the window does, even when Edge puts it to sleep
            srv.timeout(req, 0)
            windows++
            req.signal.addEventListener('abort', () => {
              windows--
              seen = Date.now()
            })
            return new Response(new ReadableStream({ start: c => c.enqueue(new Uint8Array([32])) }), { headers })
          case 'POST /api/op':
            d.store.change((await req.json()) as Op)
            return json({ rev: d.store.rev })
          case 'GET /api/chats':
            await Promise.race([d.library.refresh(), Bun.sleep(q.has('now') ? 0 : 1500)])
            return json({ ready: d.library.ready, chats: d.library.chats() })
          case 'GET /api/places':
            return json({ places: d.places.list() })
          case 'POST /api/places': {
            const b = (await req.json()) as any
            d.places.choose(b.app, String(b.path ?? ''))
            await d.library.again()
            void d.library.learn().catch(() => {})
            return json({ places: d.places.list(), ready: d.library.ready, chats: d.library.chats() })
          }
          case 'GET /api/chat': {
            const app = q.get('app') as AppId
            const msgs = APPS.includes(app) ? await d.library.read(app, q.get('id') ?? '') : null
            return msgs ? json({ msgs }) : json({ error: 'That chat is not on this computer any more' }, 404)
          }
          case 'POST /api/mark': {
            const b = (await req.json()) as any
            if (typeof b.text !== 'string' || !b.text.trim() || b.text.length > 50000 || !MARKS.includes(b.color)) return json({ error: 'Nothing to highlight' }, 400)
            return json({ ...addMark(d, b.app, b.id, { text: b.text.trim(), color: b.color, msg: typeof b.msg === 'string' ? b.msg : undefined }), rev: d.store.rev })
          }
          case 'POST /api/quit': // a newer Margin is taking over
            if (d.quit) setTimeout(d.quit, 50)
            return json({ ok: true })
          case 'POST /api/open': {
            const b = (await req.json()) as any
            const c = d.library.chats().find(x => chatKey(x.app, x.id) === chatKey(b.app, b.id))
            if (!c) return json({ error: 'That chat is not on this computer any more' }, 404)
            d.openChat(c.app, c.id, c.cwd)
            return json({ ok: true })
          }
        }
      } catch (e) {
        return json({ error: String((e as Error).message ?? e) }, 400)
      }
      return json({ error: 'Not found' }, 404)
    },
  })
  return { server, url: `http://127.0.0.1:${server.port}/#k=${d.key}`, idle: () => (windows ? 0 : Date.now() - seen), touch: () => (seen = Date.now()), tell: (x: NonNullable<typeof captured>) => (captured = x) }
}
