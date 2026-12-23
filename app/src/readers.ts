// Reads each app's own chat history on this computer. Read only: files are opened
// for reading and databases in read-only mode. Nothing is sent anywhere.
import { Database } from 'bun:sqlite'
import { existsSync } from 'node:fs'
import { open, readdir, readFile, stat } from 'node:fs/promises'
import { basename, join } from 'node:path'
import type { AppId } from './model'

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
    return await readdir(d, { withFileTypes: true })
  } catch {
    return []
  }
}
async function inFours<T, R>(xs: T[], f: (x: T) => Promise<R | null>): Promise<R[]> {
  const out: R[] = []
  for (let i = 0; i < xs.length; i += 4) for (const r of await Promise.all(xs.slice(i, i + 4).map(x => f(x).catch(() => null)))) if (r) out.push(r)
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
    if ((l.type !== 'user' && l.type !== 'assistant') || l.isMeta || l.isSidechain || l.isCompactSummary) continue
    const raw = plain(l.message?.content)
    const text = l.type === 'user' ? typed(raw) : raw.trim()
    if (text) out.push({ id: String(l.uuid ?? out.length), who: l.type === 'user' ? 'me' : 'bot', text, at: time(l.timestamp) })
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
    const p = l.payload
    if (l.type !== 'response_item' || p?.type !== 'message' || (p.role !== 'user' && p.role !== 'assistant')) continue
    const text = p.role === 'user' ? (Array.isArray(p.content) ? p.content : []).map((c: any) => typed(String(c?.text ?? ''))).filter(Boolean).join('\n\n') : plain(p.content).trim()
    if (text) out.push({ id: String(p.id ?? `l${out.length}`), who: p.role === 'user' ? 'me' : 'bot', text, at: time(l.timestamp) })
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
  private running: Promise<void> | null = null
  constructor(private home: string, public cache: Cache = {}) {}

  private t3db() {
    return join(this.home, '.t3/userdata/statev2.sqlite')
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

  private async scan() {
    const next: Cache = {}
    const rows: Row[] = []

    // T3 Code runs Codex underneath, so the same chat is on disk twice. Show T3's copy.
    const build = () => {
      const map = new Map<string, Row>()
      for (const r of rows) if (r.hide !== 'sub' && !(r.hide === 't3' && t3.length)) map.set(`${r.app}:${r.id}`, r)
      return map
    }
    const show = () => {
      if (!this.ready) this.rows = build()
    }

    const t3 = readDb(this.t3db(), d => {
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
    rows.push(...t3)
    show()

    const codex: string[] = []
    const walk = async (d: string, depth: number) => {
      for (const e of await list(d)) {
        if (e.isDirectory() && depth) await walk(join(d, e.name), depth - 1)
        else if (e.isFile() && e.name.endsWith('.jsonl')) codex.push(join(d, e.name))
      }
    }
    await walk(join(this.home, '.codex/sessions'), 3)
    const names = new Map<string, string>()
    try {
      for (const l of parse(await readFile(join(this.home, '.codex/session_index.jsonl'), 'utf8'))) if (l.id && l.thread_name) names.set(l.id, l.thread_name)
    } catch {}
    const cx = await inFours(codex, p => this.cached(p, codexRow, next))
    rows.push(...cx.map(r => (names.has(r.id) ? { ...r, title: one(names.get(r.id)!) } : r)))
    show()

    const claude: string[] = []
    const root = join(this.home, '.claude/projects')
    for (const d of await list(root)) if (d.isDirectory()) for (const f of await list(join(root, d.name))) if (f.isFile() && f.name.endsWith('.jsonl')) claude.push(join(root, d.name, f.name))
    rows.push(...(await inFours(claude, p => this.cached(p, claudeRow, next))))
    show()

    for (const v of ['antigravity', 'antigravity-ide', 'antigravity-cli']) {
      const base = join(this.home, '.gemini', v)
      const info = new Map<string, any>(readDb(join(base, 'conversation_summaries.db'), d => d.query('select conversation_id id, title, workspace_uris w, parent_conversation_id p from conversation_summaries').all().map((x: any) => [x.id, x] as const), []))
      const found = (await list(join(base, 'brain'))).filter(d => d.isDirectory()).map(d => join(base, 'brain', d.name, '.system_generated/logs/transcript.jsonl')).filter(p => existsSync(p))
      const got = await inFours(found, p =>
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
    const rows = parse(await readFile(row.path, 'utf8'))
    return app === 'claude' ? claudeMsgs(rows) : app === 'codex' ? codexMsgs(rows) : agMsgs(rows)
  }

  /** Finds the reply a copied passage came from, newest chats first. */
  async locate(text: string, limit = 24): Promise<{ chat: Chat; msg: Msg } | null> {
    const squash = (s: string) => s.replace(/[\s*_`#>|~-]+/g, '')
    const want = squash(text)
    if (want.length < 8) return null
    for (const c of this.chats().slice(0, limit)) {
      const msgs = (await this.read(c.app, c.id).catch(() => null)) ?? []
      const msg = msgs.findLast(m => m.who === 'bot' && squash(m.text).includes(want))
      if (msg) return { chat: c, msg }
    }
    return null
  }
}
