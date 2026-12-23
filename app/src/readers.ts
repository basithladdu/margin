// Reads each app's own chat history on this computer. Read only: files are opened
// for reading and databases in read-only mode. Nothing is sent anywhere.
import { Database } from 'bun:sqlite'
import { existsSync } from 'node:fs'
import { open, readdir, readFile, stat } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { Lines, type Rule, type Spots } from './lines'
import type { AppId } from './model'
import { Places } from './places'

export type Chat = { app: AppId; id: string; title: string; project: string; cwd: string; at: number }
export type Msg = { id: string; who: 'me' | 'bot'; text: string; at: number }
type Row = Chat & { path: string; hide?: 'sub' | 't3' }
export type Cache = Record<string, { m: number; s: number; row: Row }>

const HEAD = 64 * 1024 // enough for the title of nearly every chat; MORE is for the rest
const MORE = 512 * 1024
const TAIL = 48 * 1024
const one = (s: string, n = 90) => {
  const t = s.replace(/\s+/g, ' ').trim()
  return t.length > n ? t.slice(0, n - 1) + '…' : t
}
const folder = (p: string) => p.split(/[\\/]/).filter(Boolean).pop() ?? ''
const parse = (s: string): any[] =>
  s.split('\n').flatMap(l => {
    if (!l.trim()) return []
    try {
      return [JSON.parse(l)]
    } catch {
      return [] // a line still being written, or cut by the head/tail window
    }
  })
const time = (v: unknown) => (typeof v === 'number' ? v : Date.parse(String(v ?? '')) || 0)

async function ends(path: string, size: number, HEAD: number): Promise<{ head: any[]; tail: any[] }> {
  const h = await open(path, 'r')
  try {
    const read = async (at: number, n: number) => {
      const b = Buffer.alloc(n)
      const { bytesRead } = await h.read(b, 0, n, at)
      return parse(b.toString('utf8', 0, bytesRead))
    }
    return { head: await read(0, Math.min(HEAD, size)), tail: size > HEAD ? await read(Math.max(HEAD, size - TAIL), Math.min(TAIL, size - HEAD)) : [] }
  } finally {
    await h.close()
  }
}
const list = async (d: string) => {
  try {
    const all = await readdir(d, { withFileTypes: true })
    // A folder moved to another drive often leaves a link behind. Follow it.
    return await Promise.all(all.map(async e => {
      const to = e.isSymbolicLink() ? await stat(join(d, e.name)).catch(() => null) : null
      return { name: e.name, isDirectory: () => to?.isDirectory() ?? e.isDirectory(), isFile: () => to?.isFile() ?? e.isFile() }
    }))
  } catch {
    return []
  }
}
// Which lines can hold a message, judged from the raw bytes; then whether they do.
const N = (s: string) => Buffer.from(s)
const [USER, BOT, TEXT, TOOL, MESSAGE, AGU, AGB] = ['"type":"user"', '"type":"assistant"', '"type":"text"', '"type":"tool_result"', '"type":"message"', '"USER_INPUT"', '"PLANNER_RESPONSE"'].map(N) as [Buffer, Buffer, Buffer, Buffer, Buffer, Buffer, Buffer]
const RULES: Record<'claude' | 'codex' | 'antigravity', Rule> = {
  claude: { keep: l => (l.includes(BOT) ? l.includes(TEXT) : l.includes(USER) && (!l.includes(TOOL) || l.includes(TEXT))), has: r => claudeMsgs([r]).length > 0 },
  codex: { keep: l => l.includes(MESSAGE), has: r => codexMsgs([r]).length > 0 },
  antigravity: { keep: l => l.includes(AGB) || l.includes(AGU), has: r => agMsgs([r]).length > 0 },
}
const MSGS = { claude: claudeMsgs, codex: codexMsgs, antigravity: agMsgs }

async function inBatches<T, R>(xs: T[], f: (x: T) => Promise<R | null>): Promise<R[]> {
  const out: R[] = []
  const N = 24
  for (let i = 0; i < xs.length; i += N) for (const r of await Promise.all(xs.slice(i, i + N).map(x => f(x).catch(() => null)))) if (r) out.push(r)
  return out
}

// ---------------------------------------------------------------- Claude Code

const plain = (c: unknown): string =>
  typeof c === 'string' ? c : Array.isArray(c) ? c.filter(x => x && ['text', 'input_text', 'output_text'].includes(x.type)).map(x => String(x.text ?? '')).join('\n\n') : ''
/** What the person typed, without the notes the app adds around it. */
export function typed(s: string): string {
  const t = s.replace(/<(system-reminder|environment_context|user_instructions|INSTRUCTIONS|ADDITIONAL_METADATA|EPHEMERAL_MESSAGE)\b[^>]*>[\s\S]*?<\/\1>/g, '').replace(/<\/?USER_REQUEST>/g, '').trim()
  return /^(<[a-z][\w-]*[ >]|# AGENTS\.md|Caveat: |\[Request interrupted)/.test(t) ? '' : t
}

function claudeMsgs(rows: any[]): Msg[] {
  const out: Msg[] = []
  for (const l of rows) {
    if (!l) continue
    if ((l.type !== 'user' && l.type !== 'assistant') || l.isMeta || l.isSidechain || l.isCompactSummary) continue
    const raw = plain(l.message?.content)
    const text = l.type === 'user' ? typed(raw) : raw.trim()
    if (text) out.push({ id: String(l.uuid ?? l.timestamp), who: l.type === 'user' ? 'me' : 'bot', text, at: time(l.timestamp) })
  }
  return out
}

async function claudeRow(path: string, st: { mtimeMs: number; size: number }, n = HEAD): Promise<Row> {
  const { head, tail } = await ends(path, st.size, n)
  const all = [...head, ...tail]
  const last = (type: string, key: string) => all.filter(l => l.type === type && l[key]).pop()?.[key]
  const cwd = String(all.find(l => l.cwd)?.cwd ?? '')
  const first = claudeMsgs(head).find(m => m.who === 'me')?.text
  const title = last('custom-title', 'customTitle') ?? last('ai-title', 'aiTitle') ?? last('summary', 'summary') ?? first ?? ''
  if ((!title || !cwd) && n < MORE && st.size > n) return claudeRow(path, st, MORE)
  return { app: 'claude', id: basename(path, '.jsonl'), title: one(String(title)), project: folder(cwd), cwd, at: st.mtimeMs, path, ...(title ? {} : { hide: 'sub' as const }) }
}

// ---------------------------------------------------------------- Codex

function codexMsgs(rows: any[]): Msg[] {
  const out: Msg[] = []
  for (const l of rows) {
    if (!l) continue
    const p = l.payload
    if (l.type !== 'response_item' || p?.type !== 'message' || (p.role !== 'user' && p.role !== 'assistant')) continue
    const text = p.role === 'user' ? (Array.isArray(p.content) ? p.content : []).map((c: any) => typed(String(c?.text ?? ''))).filter(Boolean).join('\n\n') : plain(p.content).trim()
    if (text) out.push({ id: String(p.id ?? l.timestamp), who: p.role === 'user' ? 'me' : 'bot', text, at: time(l.timestamp) })
  }
  return out
}

async function codexRow(path: string, st: { mtimeMs: number; size: number }, n = HEAD): Promise<Row | null> {
  const { head } = await ends(path, st.size, n)
  const meta = head.find(l => l.type === 'session_meta')?.payload
  const id = String(meta?.id ?? path.match(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/)?.[0] ?? '')
  if (!id) return null
  const cwd = String(meta?.cwd ?? '')
  const first = codexMsgs(head).find(m => m.who === 'me')?.text ?? ''
  const known = meta?.source?.subagent || /^T3/.test(meta?.originator ?? '')
  if ((!meta || (!first && !known)) && n < MORE && st.size > n) return codexRow(path, st, MORE)
  const hide = meta?.source?.subagent || meta?.parent_thread_id ? ('sub' as const) : /^T3/.test(meta?.originator ?? '') ? ('t3' as const) : undefined
  return { app: 'codex', id, title: one(first), project: folder(cwd), cwd, at: st.mtimeMs, path, ...(hide ? { hide } : {}) }
}

// ---------------------------------------------------------------- Antigravity

function agMsgs(rows: any[]): Msg[] {
  const out: Msg[] = []
  for (const l of rows) {
    if (!l) continue
    const me = l.type === 'USER_INPUT'
    if ((!me && l.type !== 'PLANNER_RESPONSE') || !l.content) continue
    const text = me ? typed(String(l.content)) : String(l.content).trim()
    if (text) out.push({ id: `s${l.step_index}`, who: me ? 'me' : 'bot', text, at: time(l.created_at) })
  }
  return out
}

// ---------------------------------------------------------------- the library

function readDb<T>(path: string, f: (d: Database) => T, none: T): T {
  if (!existsSync(path)) return none
  let d: Database | undefined
  try {
    d = new Database(path, { readonly: true })
    d.run('pragma busy_timeout=1500')
    return f(d)
  } catch {
    return none
  } finally {
    d?.close()
  }
}
const json = (s: unknown) => {
  try {
    return JSON.parse(String(s))
  } catch {
    return {}
  }
}

export class Library {
  rows = new Map<string, Row>()
  ready = false
  private t3: { stamp: string; rows: Row[] } = { stamp: '', rows: [] }
  private read_ = new Map<string, { m: number; s: number; msgs: Msg[] }>()
  lines: Lines
  private running: Promise<void> | null = null
  /** `last` is the list from the previous run: shown at once, then checked. */
  private root: (app: AppId) => string
  constructor(home: string | Places, public cache: Cache = {}, last: Row[] = [], spots: Spots = {}) {
    this.lines = new Lines(spots)
    this.root = (typeof home === 'string' ? new Places(home) : home).root
    for (const r of last) this.rows.set(`${r.app}:${r.id}`, r)
  }

  private t3db() {
    return join(this.root('t3'), 'userdata/statev2.sqlite')
  }

  private async cached(path: string, make: (p: string, st: { mtimeMs: number; size: number }) => Promise<Row | null>, next: Cache) {
    const st = await stat(path)
    const old = this.cache[path]
    const row = old && old.m === st.mtimeMs && old.s === st.size ? old.row : await make(path, st)
    if (row) next[path] = { m: st.mtimeMs, s: st.size, row }
    return row
  }

  /** Looks for new and changed chats. Unchanged files are not opened again. */
  refresh() {
    return (this.running ??= this.scan().finally(() => (this.running = null)))
  }

  /** After a folder was changed: let a running look finish, then look again. */
  async again() {
    await this.running?.catch(() => {})
    await this.refresh()
  }

  private async scan() {
    const next: Cache = {}
    const rows: Row[] = []
    const known = this.rows.size > 0

    // T3 Code runs Codex underneath, so the same chat is on disk twice. Show T3's copy.
    const build = () => {
      const map = new Map<string, Row>()
      for (const r of rows) if (r.hide !== 'sub' && !(r.hide === 't3' && t3.length)) map.set(`${r.app}:${r.id}`, r)
      return map
    }
    const show = () => {
      if (!this.ready && !known) this.rows = build()
    }

    const stamp = (await Promise.all(['', '-wal'].map(x => stat(this.t3db() + x).then(s => `${s.mtimeMs}:${s.size}`, () => '')))).join('|') + this.t3db()
    const t3 = stamp === this.t3.stamp ? this.t3.rows : readDb(this.t3db(), d => {
      const projects = new Map(d.query('select project_id id, workspace_root w from projection_projects').all().map((x: any) => [x.id, String(x.w ?? '')]))
      return d
        .query('select thread_id id, title, project_id p, updated_at u, payload_json j from orchestration_v2_projection_threads where deleted_at is null')
        .all()
        .flatMap((x: any): Row[] => {
          const j = json(x.j)
          if (j.lineage?.relationshipToParent === 'subagent') return [] // work handed to a helper agent
          const cwd = j.worktreePath || projects.get(x.p) || ''
          return [{ app: 't3', id: x.id, title: one(x.title || 'Untitled chat'), project: folder(projects.get(x.p) ?? ''), cwd, at: time(x.u), path: '' }]
        })
    }, [] as Row[])
    this.t3 = { stamp, rows: t3 }
    rows.push(...t3)
    show()

    const codex: string[] = []
    const walk = async (d: string, depth: number) => {
      const es = await list(d)
      for (const e of es) if (e.isFile() && e.name.endsWith('.jsonl')) codex.push(join(d, e.name))
      if (depth) await Promise.all(es.filter(e => e.isDirectory()).map(e => walk(join(d, e.name), depth - 1)))
    }
    await walk(join(this.root('codex'), 'sessions'), 3)
    const names = new Map<string, string>()
    try {
      for (const l of parse(await readFile(join(this.root('codex'), 'session_index.jsonl'), 'utf8'))) if (l.id && l.thread_name) names.set(l.id, l.thread_name)
    } catch {}
    const cx = await inBatches(codex, p => this.cached(p, codexRow, next))
    rows.push(...cx.map(r => (names.has(r.id) ? { ...r, title: one(names.get(r.id)!) } : r)))
    show()

    const claude: string[] = []
    const root = join(this.root('claude'), 'projects')
    await Promise.all((await list(root)).filter(d => d.isDirectory()).map(async d => {
      for (const f of await list(join(root, d.name))) if (f.isFile() && f.name.endsWith('.jsonl')) claude.push(join(root, d.name, f.name))
    }))
    rows.push(...(await inBatches(claude, p => this.cached(p, claudeRow, next))))
    show()

    for (const v of ['antigravity', 'antigravity-ide', 'antigravity-cli']) {
      const base = join(this.root('antigravity'), v)
      const info = new Map<string, any>(readDb(join(base, 'conversation_summaries.db'), d => d.query('select conversation_id id, title, workspace_uris w, parent_conversation_id p from conversation_summaries').all().map((x: any) => [x.id, x] as const), []))
      const found = (await list(join(base, 'brain'))).filter(d => d.isDirectory()).map(d => join(base, 'brain', d.name, '.system_generated/logs/transcript.jsonl')).sort()
      const got = await inBatches(found, p =>
        this.cached(p, async (path, st) => {
          const { head } = await ends(path, st.size, MORE)
          const m = agMsgs(head)
          const first = m.find(x => x.who === 'me')?.text ?? ''
          return { app: 'antigravity', id: basename(join(path, '../../..')), title: one(first), project: '', cwd: '', at: st.mtimeMs, path, ...(m.length ? {} : { hide: 'sub' as const }) }
        }, next),
      )
      for (const r of got) {
        const x = info.get(r.id)
        if (x?.p) continue
        const uri = String(x?.w ?? '').match(/file:\/\/\/[^"\],\s]+/)?.[0]
        let cwd = ''
        try {
          if (uri) cwd = decodeURIComponent(uri.slice(8))
        } catch {}
        rows.push({ ...r, title: x?.title ? one(x.title) : r.title, cwd, project: folder(cwd) })
      }
    }

    const map = build()
    this.cache = next
    this.rows = map
    this.ready = true
  }

  chats(): Chat[] {
    return [...this.rows.values()].map(({ app, id, title, project, cwd, at }) => ({ app, id, title: title || 'Untitled chat', project, cwd, at })).sort((a, b) => b.at - a.at)
  }

  async read(app: AppId, id: string): Promise<Msg[] | null> {
    const row = this.rows.get(`${app}:${id}`)
    if (!row) return null
    if (app === 't3')
      return readDb(this.t3db(), d =>
        d.query('select message_id id, role, created_at c, payload_json j from orchestration_v2_projection_messages where thread_id = ? order by created_at, message_id').all(id).flatMap((x: any): Msg[] => {
          const raw = String(json(x.j).text ?? '')
          const text = x.role === 'user' ? typed(raw) : raw.trim()
          return text ? [{ id: x.id, who: x.role === 'user' ? 'me' : 'bot', text, at: time(x.c) }] : []
        }), [] as Msg[])
    const { mtimeMs: m, size: s } = await stat(row.path)
    const had = this.read_.get(row.path)
    if (had?.m === m && had.s === s) return had.msgs
    const msgs = MSGS[app](await this.lines.read(row.path, RULES[app]))
    this.read_.delete(row.path)
    this.read_.set(row.path, { m, s, msgs })
    if (this.read_.size > 6) this.read_.delete(this.read_.keys().next().value!)
    return msgs
  }

  /** The replies of one chat that hold every one of `words`, without reading the rest. */
  private async holding(c: Chat, words: string[]): Promise<Msg[]> {
    const row = this.rows.get(`${c.app}:${c.id}`)
    if (!row || !words.length) return (await this.read(c.app, c.id)) ?? []
    if (c.app === 't3')
      return readDb(this.t3db(), d =>
        d.query('select message_id id, created_at c, payload_json j from orchestration_v2_projection_messages where thread_id = ? and role = ? and instr(payload_json, ?) > 0 order by created_at, message_id').all(c.id, 'assistant', words[0]!).map((x: any): Msg => ({ id: x.id, who: 'bot', text: String(json(x.j).text ?? ''), at: time(x.c) })), [] as Msg[])
    const w = words.map(N)
    return MSGS[c.app](await this.lines.read(row.path, RULES[c.app], l => w.every(x => l.includes(x))))
  }

  /** Finds the reply a copied passage came from, newest chats first. */
  async locate(text: string, limit = 60): Promise<{ chat: Chat; msg: Msg } | null> {
    const squash = (s: string) => s.replace(/[\s*_`#>|~-]+/g, '')
    const want = squash(text)
    if (want.length < 8) return null
    // Plain words read the same in the file as on screen; the longest is the rarest.
    const words = [...new Set(text.match(/[A-Za-z0-9]{4,}/g) ?? [])].sort((a, b) => b.length - a.length).slice(0, 6)
    const chats = this.chats().slice(0, limit)
    for (let i = 0; i < chats.length; i += 4) {
      const hits = await Promise.all(chats.slice(i, i + 4).map(async chat => {
        const msgs = await this.holding(chat, words).catch(() => [] as Msg[])
        const msg = msgs.findLast(m => m.who === 'bot' && squash(m.text).includes(want))
        return msg ? { chat, msg } : null
      }))
      const hit = hits.find(Boolean)
      if (hit) return hit
    }
    return null
  }

  /** Goes through the chats once, newest first, so opening and searching them is quick later. */
  async learn(stop: () => boolean = () => false) {
    const rows = [...this.rows.values()].filter(r => r.path).sort((a, b) => b.at - a.at)
    for (const r of rows) {
      if (stop()) return
      await this.lines.read(r.path, RULES[r.app as 'claude'], () => false).catch(() => {})
    }
    this.lines.forget(new Set(rows.map(r => r.path)))
  }
}
