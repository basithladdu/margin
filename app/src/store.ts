// Keeps the notebook in one JSON file, with a copy per day, and brings in marks
// made inside Claude Code.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { apply, fresh, MARKS, newId, pageFor, type ChatRef, type Item, type Op, type State } from './model'

const isState = (x: any): x is State => x?.v === 1 && Array.isArray(x.books)

export class Store {
  state: State
  rev = 1
  notice = ''
  private timer: ReturnType<typeof setTimeout> | null = null
  constructor(readonly dir: string) {
    mkdirSync(join(dir, 'backups'), { recursive: true })
    this.state = this.load()
  }
  get file() {
    return join(this.dir, 'notebook.json')
  }
  private backups() {
    return readdirSync(join(this.dir, 'backups')).filter(f => /^notebook-\d{4}-\d\d-\d\d\.json$/.test(f)).sort()
  }
  private load(): State {
    if (!existsSync(this.file)) return fresh()
    try {
      const s = JSON.parse(readFileSync(this.file, 'utf8'))
      if (isState(s)) return { ...s, seen: s.seen ?? {} }
    } catch {}
    // Never write over a file that could not be read: set it aside, use the last good copy.
    const aside = `notebook.unreadable-${Date.now()}.json`
    renameSync(this.file, join(this.dir, aside))
    for (const b of this.backups().reverse()) {
      try {
        const s = JSON.parse(readFileSync(join(this.dir, 'backups', b), 'utf8'))
        if (isState(s)) {
          this.notice = `The notebook file could not be read, so this is the copy from ${b.slice(9, 19)}. The damaged file is kept as ${aside}.`
          return s
        }
      } catch {}
    }
    this.notice = `The notebook file could not be read and there is no earlier copy. The damaged file is kept as ${aside}.`
    return fresh()
  }
  change(o: Op) {
    apply(this.state, o)
    this.touch()
  }
  touch() {
    this.rev++
    this.timer ??= setTimeout(() => this.flush(), 300)
  }
  private copied = 0
  flush(last = false) {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    const s = JSON.stringify(this.state)
    const put = (f: string) => {
      writeFileSync(f + '.tmp', s)
      renameSync(f + '.tmp', f)
    }
    put(this.file)
    // The day's copy does not need every keystroke.
    if (!last && Date.now() - this.copied < 120_000) return
    this.copied = Date.now()
    put(join(this.dir, 'backups', `notebook-${new Date().toISOString().slice(0, 10)}.json`))
    for (const b of this.backups().slice(0, -14)) rmSync(join(this.dir, 'backups', b))
  }
}

/** Where marks made in Claude Code are: the store Claude Code keeps for the Margin plugin. Read only. */
export function markFiles(home: string): string[] {
  const store = join(home, '.claude/plugins/store')
  return existsSync(store) ? readdirSync(store).filter(f => /^margin_.*\.json$/.test(f)).map(f => join(store, f)) : []
}

export const stampOf = (files: string[]) =>
  files.map(f => {
    try {
      const s = statSync(f)
      return `${f}:${s.mtimeMs}:${s.size}`
    } catch {
      return f
    }
  }).join('|')

const clean = (s: unknown) => (typeof s === 'string' ? s : '')

/** Adds marks not seen before. Returns how many things changed. */
export function bringIn(s: State, raw: any, chat: (session: string, where: string) => ChatRef): number {
  const d = raw?.['margin-v1'] ?? raw
  if (!d || typeof d !== 'object') return 0
  let n = 0
  const at = (v: unknown) => (Number.isFinite(v) ? (v as number) : Date.now())
  const all: Item[] = []
  for (const b of s.books) for (const c of b.sections) for (const p of c.pages) all.push(...p.items)
  const bySrc = new Map(all.flatMap(x => (x.k !== 'tx' && x.src ? [[x.src, x] as const] : [])))

  const highlights = Object.values(d.highlights ?? {}).flat() as any[]
  highlights.sort((a, b) => at(a?.at) - at(b?.at))
  const present = new Set<string>()
  for (const h of highlights) {
    if (!clean(h?.id) || !clean(h?.text)) continue
    present.add(h.id)
    const color = MARKS.includes(h.color) ? h.color : 'yellow'
    const have = bySrc.get(h.id)
    if (have?.k === 'hl' && !have.edited && (have.color !== color || (have.why ?? '') !== clean(h.note))) {
      have.color = color
      have.why = clean(h.note)
      n++
    }
    if (s.seen[h.id]) continue
    const c = chat(clean(h.session), clean(h.where))
    pageFor(s, c).items.push({ id: newId(), k: 'hl', text: h.text, color, ...(clean(h.note) ? { why: h.note } : {}), app: 'claude', chat: c.id, at: at(h.at), src: h.id })
    s.seen[h.id] = 1
    n++
  }
  for (const k of (Array.isArray(d.sketches) ? d.sketches : []) as any[]) {
    if (!clean(k?.id)) continue
    present.add(k.id)
    if (s.seen[k.id] || !Array.isArray(k.strokes)) continue
    const c = chat(clean(k.session), clean(k.where))
    const strokes = k.strokes.filter((x: any) => Array.isArray(x) && x.every(Number.isFinite))
    const colors = Array.isArray(k.colors) ? k.colors.map((x: any) => (/^#[0-9a-f]{6}$/i.test(x) ? x : '#17263f')) : undefined
    pageFor(s, c).items.push({ id: newId(), k: 'sk', strokes, ...(colors ? { colors } : {}), w: Number(k.w) || 100, h: Number(k.h) || 50, app: 'claude', chat: c.id, at: at(k.at), src: k.id })
    s.seen[k.id] = 1
    n++
  }
  // Erased in Claude Code, said so by name: take it off here too, unless it was changed here.
  const removed = new Set((Array.isArray(d.removed) ? d.removed : []).filter((x: any) => !present.has(x)))
  if (removed.size)
    for (const b of s.books) for (const c of b.sections) for (const p of c.pages) {
      const keep = p.items.filter(x => x.k === 'tx' || !x.src || !removed.has(x.src) || (x.k === 'hl' && x.edited))
      if (keep.length !== p.items.length) {
        n += p.items.length - keep.length
        for (const x of p.items) if (x.k !== 'tx' && x.src && !keep.includes(x)) delete s.seen[x.src]
        p.items = keep
      }
    }
  return n
}
