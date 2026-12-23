// The notebook's shape and every way it can change. Used by the page and by the
// local server, so both apply the same change. apply() returns the change that
// undoes it.
export const MARKS = ['yellow', 'green', 'pink', 'blue', 'orange', 'underline', 'strike'] as const
export type Mark = (typeof MARKS)[number]
export type AppId = 'claude' | 'codex' | 't3' | 'antigravity'
export const APP_NAME: Record<AppId, string> = { claude: 'Claude Code', codex: 'Codex', t3: 'T3 Code', antigravity: 'Antigravity' }

export type Item =
  | { id: string; k: 'hl'; text: string; color: Mark; why?: string; app: AppId; chat: string; msg?: string; at: number; src?: string; edited?: boolean }
  | { id: string; k: 'tx'; text: string; doc?: unknown; at: number }
  | { id: string; k: 'sk'; strokes: number[][]; colors?: string[]; w: number; h: number; app: AppId; chat: string; at: number; src?: string }
/** x is from the text column's left edge, y from the top of the line `a` (or the page). */
export type Sticky = { id: string; a: string | null; x: number; y: number; color: Mark; text: string; at: number }
export type Stroke = { id: string; a: string | null; pts: number[][]; size: number; c: string; hi?: boolean; at: number }
export type Page = { id: string; title: string; sub?: boolean; chat?: string; items: Item[]; stickies: Sticky[]; strokes: Stroke[] }
export type Section = { id: string; name: string; color: string; pages: Page[] }
export type Book = { id: string; name: string; color: string; auto?: boolean; sections: Section[] }
export type State = { v: 1; books: Book[]; seen: Record<string, 1> }

export type Kind = 'book' | 'section' | 'page' | 'item' | 'sticky' | 'stroke'
export type Op =
  | { op: 'add'; kind: Kind; in: string | null; value: any; i?: number }
  | { op: 'del'; kind: Kind; id: string }
  | { op: 'set'; kind: Kind; id: string; patch: Record<string, unknown>; unset?: string[] }
  | { op: 'move'; id: string; to: string; i?: number }
  | { op: 'batch'; ops: Op[] }

export const newId = () => crypto.randomUUID().slice(0, 13)
export const page = (title: string, extra: Partial<Page> = {}): Page => ({ id: newId(), title, items: [], stickies: [], strokes: [], ...extra })
export const COVERS = ['#2f7f86', '#b8455f', '#d08a1d', '#5b6fb5', '#5f8f4e']
export const TABS = ['#ffd24a', '#9ad0a0', '#f5a9b8', '#a9d3ee', '#ffc37a', '#cfc4f2']

export function fresh(): State {
  return {
    v: 1,
    seen: {},
    books: [
      { id: 'highlights', name: 'Highlights', color: COVERS[0]!, auto: true, sections: [] },
      { id: newId(), name: 'Personal', color: COVERS[1]!, sections: [{ id: newId(), name: 'Notes', color: TABS[0]!, pages: [page('First page')] }] },
    ],
  }
}

const LISTS: Record<Kind, string> = { book: 'books', section: 'sections', page: 'pages', item: 'items', sticky: 'stickies', stroke: 'strokes' }
const PARENT: Partial<Record<Kind, Kind>> = { section: 'book', page: 'section', item: 'page', sticky: 'page', stroke: 'page' }
const KEYS: Record<Kind, string[]> = {
  book: ['name', 'color'],
  section: ['name', 'color'],
  page: ['title', 'sub'],
  item: ['text', 'doc', 'why', 'color', 'edited'],
  sticky: ['a', 'x', 'y', 'color', 'text'],
  stroke: ['a', 'pts'],
}

type Hit = { list: any[]; i: number; parent: string | null }
export function find(s: State, kind: Kind, id: string): Hit | null {
  const scan = (list: any[], parent: string | null): Hit | null => {
    const i = list.findIndex(x => x.id === id)
    return i < 0 ? null : { list, i, parent }
  }
  if (kind === 'book') return scan(s.books, null)
  for (const b of s.books) {
    if (kind === 'section') {
      const h = scan(b.sections, b.id)
      if (h) return h
      continue
    }
    for (const c of b.sections) {
      const h = kind === 'page' ? scan(c.pages, c.id) : null
      if (h) return h
      if (kind !== 'page')
        for (const p of c.pages) {
          const q = scan((p as any)[LISTS[kind]], p.id)
          if (q) return q
        }
    }
  }
  return null
}
const get = (s: State, kind: Kind, id: string) => {
  const h = find(s, kind, id)
  if (!h) throw new Error(`No ${kind} ${id}`)
  return h
}

const ID = /^[\w-]{1,80}$/
const COLOR = /^#[0-9a-f]{6}$/i
/** Refuses values that would break the page or the file, wherever they came from. */
function check(kind: Kind, v: any) {
  const bad = (why: string) => {
    throw new Error(`Refused ${kind}: ${why}`)
  }
  if (!v || typeof v !== 'object') bad('not an object')
  for (const k of ['name', 'title', 'text', 'why']) if (k in v && v[k] !== undefined && typeof v[k] !== 'string') bad(k)
  if ('color' in v && !(kind === 'book' || kind === 'section' ? COLOR.test(v.color) : MARKS.includes(v.color))) bad('color')
  if ('c' in v && !(COLOR.test(v.c) || MARKS.includes(v.c))) bad('ink')
  for (const k of ['x', 'y', 'at', 'size', 'w', 'h']) if (k in v && !Number.isFinite(v[k])) bad(k)
  if ('pts' in v && !(Array.isArray(v.pts) && v.pts.length < 20000 && v.pts.every((p: any) => Array.isArray(p) && p.every(Number.isFinite)))) bad('pts')
  for (const k of ['sections', 'pages', 'items', 'stickies', 'strokes']) if (k in v && !Array.isArray(v[k])) bad(k)
}
const CHILDREN: Partial<Record<Kind, [string, Kind][]>> = {
  book: [['sections', 'section']],
  section: [['pages', 'page']],
  page: [['items', 'item'], ['stickies', 'sticky'], ['strokes', 'stroke']],
}
function checkDeep(kind: Kind, v: any) {
  check(kind, v)
  if (typeof v.id !== 'string' || !ID.test(v.id)) throw new Error(`Refused ${kind}: id`)
  for (const [key, child] of CHILDREN[kind] ?? []) {
    if (!Array.isArray(v[key])) throw new Error(`Refused ${kind}: ${key}`)
    for (const c of v[key]) checkDeep(child, c)
  }
}

export function apply(s: State, o: Op): Op {
  switch (o.op) {
    case 'add': {
      if (!LISTS[o.kind]) throw new Error('Unknown kind')
      checkDeep(o.kind, o.value)
      if (find(s, o.kind, o.value.id)) throw new Error(`${o.kind} ${o.value.id} is already there`)
      const parent = PARENT[o.kind]
      const list = parent ? get(s, parent, o.in!) : null
      const into: any[] = list ? list.list[list.i][LISTS[o.kind]] : s.books
      into.splice(Math.max(0, Math.min(o.i ?? into.length, into.length)), 0, structuredClone(o.value))
      return { op: 'del', kind: o.kind, id: o.value.id }
    }
    case 'del': {
      const h = get(s, o.kind, o.id)
      const [value] = h.list.splice(h.i, 1)
      return { op: 'add', kind: o.kind, in: h.parent, value, i: h.i }
    }
    case 'set': {
      const h = get(s, o.kind, o.id)
      check(o.kind, o.patch)
      const was: Record<string, unknown> = {}
      // What was not there before is named, because JSON leaves out a value of undefined.
      const unset: string[] = []
      for (const k of [...Object.keys(o.patch), ...(o.unset ?? [])]) if (!KEYS[o.kind].includes(k)) throw new Error(`Refused ${o.kind}: ${k}`)
      const keepOld = (k: string) => (h.list[h.i][k] === undefined ? unset.push(k) : (was[k] = h.list[h.i][k]))
      for (const [k, v] of Object.entries(o.patch)) {
        keepOld(k)
        h.list[h.i][k] = v
      }
      for (const k of o.unset ?? []) {
        keepOld(k)
        delete h.list[h.i][k]
      }
      return { op: 'set', kind: o.kind, id: o.id, patch: was, ...(unset.length ? { unset } : {}) }
    }
    case 'move': {
      const h = get(s, 'page', o.id)
      const to = get(s, 'section', o.to)
      const [p] = h.list.splice(h.i, 1)
      const pages = to.list[to.i].pages
      pages.splice(Math.min(o.i ?? pages.length, pages.length), 0, p)
      return { op: 'move', id: o.id, to: h.parent!, i: h.i }
    }
    case 'batch': {
      const back: Op[] = []
      try {
        for (const x of o.ops) back.unshift(apply(s, x))
      } catch (e) {
        for (const x of back) apply(s, x)
        throw e
      }
      return { op: 'batch', ops: back }
    }
  }
  throw new Error('Unknown change')
}

export type ChatRef = { app: AppId; id: string; title: string; project: string }
export const chatKey = (app: AppId, id: string) => `${app}:${id}`

/** Each chat gets one page, filed under its project. Moving the page is remembered. */
export function pageFor(s: State, c: ChatRef): Page {
  const key = chatKey(c.app, c.id)
  for (const b of s.books) for (const x of b.sections) for (const p of x.pages) if (p.chat === key) return p
  let book = s.books.find(b => b.auto)
  if (!book) s.books.unshift((book = { id: newId(), name: 'Highlights', color: COVERS[0]!, auto: true, sections: [] }))
  const name = c.project || APP_NAME[c.app]
  let sec = book.sections.find(x => x.name === name)
  if (!sec) book.sections.push((sec = { id: newId(), name, color: TABS[book.sections.length % TABS.length]!, pages: [] }))
  const p = page(c.title || 'Untitled chat', { chat: key })
  sec.pages.unshift(p)
  return p
}

export function toMarkdown(p: Page): string {
  const out = [`# ${p.title}`]
  for (const x of p.items) {
    if (x.k === 'hl') out.push(x.text.replace(/^/gm, '> ') + (x.why ? `\n\n${x.why}` : '') + `\n\n${APP_NAME[x.app]}, ${new Date(x.at).toISOString().slice(0, 10)}`)
    else if (x.k === 'tx' && x.text.trim()) out.push(x.text.trim())
  }
  for (const s of p.stickies) if (s.text.trim()) out.push(`Sticky note: ${s.text.trim()}`)
  return out.join('\n\n') + '\n'
}
