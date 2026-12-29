import { Editor } from '@tiptap/core'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { Placeholder } from '@tiptap/extensions'
import StarterKit from '@tiptap/starter-kit'
import getStroke from '../../hooks/vendor/perfect-freehand'
import { APP_NAME, apply, chatKey, COVERS, find, newId, page as newPage, TABS, toMarkdown, type AppId, type Book, type Item, type Mark, type Op, type Page, type Section, type State } from '../src/model'
import { esc, md, paint } from './md'

const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T
const $$ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[]
const HI: Mark[] = ['yellow', 'green', 'pink', 'blue', 'orange']
const INK: [string, string][] = [['#17263f', 'Black'], ['#1f49b6', 'Blue'], ['#d1344f', 'Red'], ['#1c7c4a', 'Green'], ['#c2620c', 'Orange']]
const NAMES: Record<string, string> = { '#2f7f86': 'Teal', '#b8455f': 'Red', '#d08a1d': 'Gold', '#5b6fb5': 'Blue', '#5f8f4e': 'Green', '#ffd24a': 'Yellow', '#9ad0a0': 'Green', '#f5a9b8': 'Pink', '#a9d3ee': 'Blue', '#ffc37a': 'Orange', '#cfc4f2': 'Purple' }
const day = (t: number) => new Date(t).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
type Chat = { app: AppId; id: string; title: string; project: string; at: number }
type Msg = { id: string; who: 'me' | 'bot'; text: string; at: number }

let S: State
let rev = 0
let shortcut = ''
const V = { mode: 'book' as 'book' | 'chats', page: '', sec: '', book: '', tool: 'type', hi: 'yellow' as Mark, ink: INK[1]![0], only: false, q: '', app: '' as AppId | '', chat: null as Chat | null, from: 0, focus: '' }
let chats: Chat[] = []
let msgs: Msg[] = []
let chatsReady = false

// ---------------------------------------------------------------- talking to Margin

const key = location.hash.match(/k=(\w+)/)?.[1] ?? ''
async function api(path: string, body?: unknown): Promise<any> {
  const r = await fetch(path, { method: body ? 'POST' : 'GET', headers: { 'x-margin-key': key }, ...(body ? { body: JSON.stringify(body), keepalive: JSON.stringify(body).length < 60000 } : {}) })
  const j = await r.json()
  if (!r.ok) throw new Error(j.error ?? 'Something went wrong')
  return j
}
let lost = false
const gone = (is: boolean) => {
  if (is === lost) return
  lost = is
  $('#gone').hidden = !is
}
const undoStack: Op[] = []
let queue: Promise<unknown> = Promise.resolve()
let waiting = 0
let made = 0
/** Changes the page at once, then saves the same change. */
function change(o: Op, keep = true) {
  const back = apply(S, o)
  if (keep) {
    undoStack.push(back)
    if (undoStack.length > 100) undoStack.shift()
  }
  waiting++
  made++
  queue = queue.then(async () => {
    try {
      const r = await api('/api/op', o)
      rev = r.rev === rev + 1 ? r.rev : 0 // something else changed too: fetch it all
    } catch (e) {
      if (e instanceof TypeError) gone(true)
      else toast(String((e as Error).message))
      rev = 0
    }
    waiting--
  })
  return back
}
function undo() {
  const o = undoStack.pop()
  if (!o) return
  try {
    change(o, false)
  } catch {
    toast('That was changed somewhere else, so it cannot be undone')
  }
  draw()
}

let asking = false
async function sync() {
  if (asking || waiting) return
  asking = true
  const before = made
  try {
    const r = await api(`/api/state?rev=${rev}`)
    gone(false)
    // An answer asked for before the latest edit is out of date: skip it, the next one has both.
    if (r.state && made === before && !(S && busy())) {
      const first = !S
      S = r.state
      rev = r.rev
      shortcut = r.shortcut
      if (first && r.notice) toast(r.notice, undefined, undefined, 15000)
      settle()
      draw()
    }
    if (r.captured) r.captured.error ? toast(r.captured.error) : toast(`Kept in ${r.captured.title}`, 'See it', () => go(r.captured.page, r.captured.item))
  } catch (e) {
    if (e instanceof TypeError) gone(true)
    else if (!S) $('#desk').innerHTML = `<p class="empty">${esc((e as Error).message)}</p>`
  } finally {
    asking = false
  }
}
let drawing = false
const busy = () => drawing || !!document.activeElement?.closest('[contenteditable=true]') || !$('#menu').hidden

// ---------------------------------------------------------------- where we are

const where = (id: string): { b: Book; s: Section; p: Page } | null => {
  for (const b of S.books) for (const s of b.sections) for (const p of s.pages) if (p.id === id) return { b, s, p }
  return null
}
const now = () => where(V.page)
/** Keeps the view on something that exists. */
function settle() {
  const w = now()
  if (w) return void ((V.sec = w.s.id), (V.book = w.b.id))
  const b = S.books.find(x => x.id === V.book) ?? S.books.find(x => x.sections.some(s => s.pages.length)) ?? S.books[0]
  const s = b?.sections.find(x => x.id === V.sec) ?? b?.sections.find(x => x.pages.length) ?? b?.sections[0]
  V.book = b?.id ?? ''
  V.sec = s?.id ?? ''
  V.page = s?.pages[0]?.id ?? ''
}
function go(pageId: string, focus = '') {
  Object.assign(V, { mode: 'book', page: pageId, focus, q: '' })
  if (now()) return settle(), draw()
  rev = 0
  void queue.then(sync).then(() => (settle(), draw()))
}

// ---------------------------------------------------------------- keyboard and screen readers

/** How to find a control again after its part of the window is redrawn. */
function trail(e: Element | null): string {
  if (!(e instanceof HTMLElement) || e.closest('[contenteditable=true],.rename')) return ''
  if (e.id) return '#' + e.id
  const box = e.closest('#rail,#top,#pages,#tray,#desk')
  const k = ['b', 's', 'p', 'k', 't', 'a', 'c', 'm'].find(k => e.dataset[k] !== undefined)
  return box && k ? `#${box.id} [data-${k}="${CSS.escape(e.dataset[k]!)}"]` : box && e.classList.length === 1 ? `#${box.id} .${e.className}` : ''
}
/** Redraws without losing the place of someone using the keyboard. */
function keep(f: () => void) {
  const was = trail(document.activeElement)
  f()
  if (was && document.activeElement === document.body) $(was)?.focus({ preventScroll: true })
}
/** One Tab stop for a list; arrow keys, Home and End move inside it. */
function rove(box: HTMLElement, sel: string, across = false) {
  const stop = (l: HTMLElement[], on?: HTMLElement) => l.forEach(e => (e.tabIndex = e === on ? 0 : -1))
  const l = $$(sel, box)
  stop(l, l.find(e => e.matches('[aria-current=true],[aria-selected=true],[aria-pressed=true]')) ?? l[0])
  // Tab comes back to the one used last, also after a click or a redraw.
  for (const e of l) e.onfocus = () => stop($$(sel, box), e)
  box.onkeydown = e => {
    const l = $$(sel, box)
    const i = l.indexOf(e.target as HTMLElement)
    const j = e.key === (across ? 'ArrowRight' : 'ArrowDown') ? i + 1 : e.key === (across ? 'ArrowLeft' : 'ArrowUp') ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? l.length - 1 : null
    if (i < 0 || j === null) return
    e.preventDefault()
    const to = l[(j + l.length) % l.length]!
    stop(l, to)
    to.focus()
  }
}
let saying: ReturnType<typeof setTimeout>
/** Tells a screen reader something that is only visible on screen. */
const say = (s: string, wait = 0) => {
  clearTimeout(saying)
  saying = setTimeout(() => ($('#say').textContent = s), wait)
}
/** F6 goes round the parts of the window. */
function nextPart(back: boolean) {
  const parts = ['#rail', '#top', '#desk', '#pages', '#tray'].map(s => $(s)).filter(e => e.offsetWidth)
  const i = parts.findIndex(p => p.contains(document.activeElement))
  const p = parts[(i + (back ? (i < 0 ? 0 : -1) : 1) + parts.length) % parts.length]!
  ;(p.id === 'desk' ? p : ($$('button,input', p).find(e => e.tabIndex >= 0) ?? p)).focus()
}

// ---------------------------------------------------------------- message and menu

let timer: ReturnType<typeof setTimeout>
function toast(m: string, act?: string, fn?: () => void, ms = 5000) {
  const t = $('#toast')
  t.innerHTML = esc(m) + (act ? `<button>${esc(act)}</button>` : '')
  const hide = () => {
    if (t.contains(document.activeElement)) $('#desk').focus({ preventScroll: true })
    t.className = ''
  }
  if (act) $('button', t).onclick = () => (hide(), fn?.())
  t.className = 'on'
  clearTimeout(timer)
  timer = setTimeout(hide, ms)
  // No hurry while someone is on it.
  const stay = () => clearTimeout(timer)
  const leave = () => {
    clearTimeout(timer)
    timer = setTimeout(hide, ms)
  }
  t.onpointerenter = stay
  t.onpointerleave = leave
  const b = $('button', t)
  if (b) (b.onfocus = stay), (b.onblur = leave)
}
type Entry = { label: string; run?: () => void; colors?: string[]; pick?: (c: string) => void; stay?: boolean }
let shut = () => {}
function menu(at: Element, list: Entry[]) {
  const m = $('#menu')
  m.innerHTML = list.map((x, i) => (x.colors ? `<div class="sw">${x.colors.map(c => `<button role="menuitem" data-c="${c}" data-i="${i}" style="background:${c}" aria-label="${NAMES[c] ?? 'Other'}" title="${NAMES[c] ?? ''}"></button>`).join('')}</div>` : `<button role="menuitem" data-i="${i}">${esc(x.label)}</button>`)).join('')
  m.hidden = false
  const from = trail(at)
  shut = () => {
    m.hidden = true
    if (document.activeElement === document.body || m.contains(document.activeElement)) (at.isConnected ? (at as HTMLElement) : $(from))?.focus()
  }
  const r = at.getBoundingClientRect()
  m.style.left = Math.max(8, Math.min(r.left, innerWidth - m.offsetWidth - 8)) + 'px'
  m.style.top = Math.max(8, Math.min(r.bottom + 4, innerHeight - m.offsetHeight - 8)) + 'px'
  $$('button', m).forEach(b => (b.onclick = () => {
    const x = list[+b.dataset.i!]!
    if (x.stay) return x.run?.()
    m.hidden = true
    b.dataset.c ? x.pick?.(b.dataset.c) : x.run?.()
    if (m.hidden && document.activeElement === document.body) (at.isConnected ? (at as HTMLElement) : $(from))?.focus()
  }))
  m.onkeydown = e => {
    const l = $$('button', m)
    const i = l.indexOf(document.activeElement as HTMLElement)
    const j = ['ArrowDown', 'ArrowRight'].includes(e.key) ? i + 1 : ['ArrowUp', 'ArrowLeft'].includes(e.key) ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? l.length - 1 : null
    if (e.key === 'Tab') shut()
    if (j === null && e.key !== 'Tab') return
    e.preventDefault()
    if (j !== null) l[(j + l.length) % l.length]!.focus()
  }
  $('button', m)?.focus()
}
function rename(el: HTMLElement, old: string, save: (s: string) => void) {
  const i = document.createElement('input')
  i.value = old
  i.className = 'rename'
  i.setAttribute('aria-label', 'Name')
  el.replaceChildren(i)
  i.focus()
  i.select()
  let done = false
  const end = (ok: boolean) => {
    if (done) return
    done = true
    const v = i.value.trim()
    if (ok && v && v !== old) save(v)
    draw()
  }
  i.onblur = () => end(true)
  i.onclick = e => e.stopPropagation()
  i.onkeydown = e => {
    e.stopPropagation()
    if (e.key === 'Enter') end(true)
    if (e.key === 'Escape') end(false)
  }
}
const drop = (kind: 'book' | 'section' | 'page', id: string, name: string) => {
  change({ op: 'del', kind, id })
  settle()
  draw()
  toast(`${name} deleted`, 'Undo', undo, 9000)
}

// ---------------------------------------------------------------- notebooks, sections, pages

function rail() {
  $('#rail').innerHTML =
    `<div id="brand"><i></i><em>Margin</em></div>` +
    S.books.map(b => `<button class="book" style="--c:${b.color}" data-b="${b.id}" aria-label="${esc(b.name)}" aria-current="${V.mode === 'book' && V.book === b.id}"><i></i><b>${esc(b.name)}</b></button>`).join('') +
    `<button class="quiet" id="addb">Add notebook</button><hr><button class="book" style="--c:#17263f" id="chats" aria-label="Chats" aria-current="${V.mode === 'chats'}"><i></i><b>Chats</b></button><button class="quiet end" id="only">Just the page</button><button class="quiet" id="keys">Keyboard</button>`
  for (const e of $$('[data-b]', $('#rail'))) {
    const b = S.books.find(x => x.id === e.dataset.b)!
    e.onclick = () => {
      Object.assign(V, { mode: 'book', book: b.id, sec: '', page: '', q: '' })
      settle()
      draw()
    }
    const ren = () => rename($('b', e), b.name, name => change({ op: 'set', kind: 'book', id: b.id, patch: { name } }))
    e.ondblclick = ren
    e.oncontextmenu = v => {
      v.preventDefault()
      menu(e, [{ label: 'Rename notebook', run: ren }, { label: '', colors: COVERS, pick: color => (change({ op: 'set', kind: 'book', id: b.id, patch: { color } }), draw()) }, ...(S.books.length > 1 && !b.auto ? [{ label: 'Delete notebook', run: () => drop('book', b.id, b.name) }] : [])])
    }
  }
  $('#addb').onclick = () => {
    const s = { id: newId(), name: 'Notes', color: TABS[S.books.length % TABS.length]!, pages: [newPage('First page')] }
    const b: Book = { id: newId(), name: 'New notebook', color: COVERS[S.books.length % COVERS.length]!, sections: [s] }
    change({ op: 'add', kind: 'book', in: null, value: b })
    Object.assign(V, { mode: 'book', book: b.id, sec: s.id, page: s.pages[0]!.id })
    draw()
    rename($(`[data-b="${b.id}"] b`), b.name, name => change({ op: 'set', kind: 'book', id: b.id, patch: { name } }))
  }
  $('#chats').onclick = () => openChats()
  $('#keys').onclick = () => $<HTMLDialogElement>('#help').showModal()
  rove($('#rail'), '.book')
  $('#only').onclick = () => {
    V.only = true
    V.mode = 'book'
    draw()
    toast('Everything else is hidden', 'Show it', showAll)
  }
}
function showAll() {
  V.only = false
  draw()
  say('Notebooks, sections and pages are showing again')
}
const top = () => keep(drawTop)
function drawTop() {
  const t = $('#top')
  if (V.mode === 'chats') {
    const apps = (Object.keys(APP_NAME) as AppId[]).filter(a => chats.some(c => c.app === a))
    t.innerHTML = `<div class="apps" role="group" aria-label="Show chats from">${['', ...apps].map(a => `<button class="ap" data-a="${a}" aria-pressed="${V.app === a}">${a ? APP_NAME[a as AppId] : 'All'}</button>`).join('')}</div><button class="quiet" id="missing">Chats missing?</button>`
    $('#missing', t).onclick = () => void showPlaces()
    $$('.ap', t).forEach(e => (e.onclick = () => ((V.app = e.dataset.a as AppId), top(), side())))
  } else {
    const b = S.books.find(x => x.id === V.book)
    t.innerHTML = `<div class="tabs"><div class="list" role="tablist" aria-label="Sections">${(b?.sections ?? []).map(s => `<button class="tab" role="tab" style="--c:${s.color}" data-s="${s.id}" aria-selected="${V.sec === s.id}" aria-controls="desk">${esc(s.name)}</button>`).join('')}</div><button class="quiet" id="adds">Add section</button></div>`
    for (const e of $$('.tab', t)) {
      const s = b!.sections.find(x => x.id === e.dataset.s)!
      e.onclick = () => {
        Object.assign(V, { sec: s.id, page: s.pages[0]?.id ?? '' })
        draw()
      }
      const ren = () => rename(e, s.name, name => change({ op: 'set', kind: 'section', id: s.id, patch: { name } }))
      e.ondblclick = ren
      e.oncontextmenu = v => {
        v.preventDefault()
        menu(e, [{ label: 'Rename section', run: ren }, { label: '', colors: TABS, pick: color => (change({ op: 'set', kind: 'section', id: s.id, patch: { color } }), draw()) }, { label: 'Delete section', run: () => drop('section', s.id, s.name) }])
      }
    }
    $('#adds').onclick = () => {
      if (!b) return
      const s: Section = { id: newId(), name: 'New section', color: TABS[b.sections.length % TABS.length]!, pages: [newPage('First page')] }
      change({ op: 'add', kind: 'section', in: b.id, value: s })
      Object.assign(V, { sec: s.id, page: s.pages[0]!.id })
      draw()
      rename($(`[data-s="${s.id}"]`), s.name, name => change({ op: 'set', kind: 'section', id: s.id, patch: { name } }))
    }
    rove($('.list', t), '.tab', true)
    $('.tab[aria-selected=true]', t)?.scrollIntoView({ inline: 'nearest', block: 'nearest' })
  }
  const f = document.createElement('input')
  f.id = 'find'
  f.placeholder = V.mode === 'chats' ? 'Find a chat' : 'Find in all notebooks'
  f.setAttribute('aria-label', f.placeholder)
  f.value = V.q
  f.oninput = () => {
    V.q = f.value
    side()
    const n = $$('.pg,.ct', $('#pages')).length
    say(V.q ? (n === 1 ? '1 match' : `${n} matches`) : '', 600)
  }
  t.append(f)
}
const words = (p: Page) => [p.title, ...p.items.map(x => (x.k === 'hl' ? `${x.text} ${x.why ?? ''}` : x.k === 'tx' ? x.text : '')), ...p.stickies.map(s => s.text)].join(' ').toLowerCase()
const side = () => keep(drawSide)
function drawSide() {
  const L = $('#pages')
  const q = V.q.trim().toLowerCase()
  if (V.mode === 'chats') {
    const hit = chats.filter(c => (!V.app || c.app === V.app) && (!q || `${c.title} ${c.project}`.toLowerCase().includes(q)))
    L.innerHTML = (hit.slice(0, 120).map(c => `<button class="ct" data-k="${esc(chatKey(c.app, c.id))}" aria-current="${V.chat?.id === c.id}"><b>${esc(c.title)}</b><small>${APP_NAME[c.app]}${c.project ? `, ${esc(c.project)}` : ''}, ${day(c.at)}</small></button>`).join('') || `<p class="quiet">${!chatsReady ? '' : chats.length ? 'No chats match.' : 'No chats yet.'}</p>`) + (hit.length > 120 ? `<p class="quiet">${hit.length - 120} older chats. Use Find to reach them.</p>` : '') + (chatsReady ? '' : `<p class="quiet">Looking for chats on this computer. The first time can take a little while.</p>`)
    $$('.ct', L).forEach(e => (e.onclick = () => openChat(chats.find(c => chatKey(c.app, c.id) === e.dataset.k)!)))
    rove(L, '.ct')
    return
  }
  if (q) {
    const hits = S.books.flatMap(b => b.sections.flatMap(s => s.pages.filter(p => words(p).includes(q)).map(p => ({ b, s, p }))))
    L.innerHTML = hits.slice(0, 80).map(h => `<button class="pg" data-p="${h.p.id}" aria-current="${V.page === h.p.id}">${esc(h.p.title)}<small>${esc(h.b.name)}, ${esc(h.s.name)}</small></button>`).join('') || `<p class="quiet">Nothing matches.</p>`
    $$('.pg', L).forEach(e => (e.onclick = () => {
      const keep = V.q
      V.page = e.dataset.p!
      settle()
      draw()
      V.q = keep
      $<HTMLInputElement>('#find').value = keep
      side()
    }))
    rove(L, '.pg')
    return
  }
  const s = S.books.flatMap(b => b.sections).find(x => x.id === V.sec)
  L.innerHTML = (s ? `<div class="bar"><button class="add">Add page</button>${V.page ? '<button class="opt" aria-haspopup="menu">Page options</button>' : ''}</div>` : '') + (s?.pages ?? []).map(p => `<button class="pg ${p.sub ? 'sub' : ''}" data-p="${p.id}" aria-current="${V.page === p.id}">${esc(p.title || 'Untitled page')}</button>`).join('')
  $$('.pg', L).forEach(e => (e.onclick = () => ((V.page = e.dataset.p!), draw())))
  rove(L, '.pg')
  if (!s) return
  $('.add', L).onclick = () => {
    const p = newPage('')
    change({ op: 'add', kind: 'page', in: s.id, value: p })
    V.page = p.id
    draw()
    $('#page h1').focus()
  }
  const opt = $('.opt', L)
  if (opt) opt.onclick = () => {
    const p = now()!.p
    menu(opt, [
      { label: p.sub ? 'Make this a main page' : 'Make this a subpage', run: () => (change({ op: 'set', kind: 'page', id: p.id, patch: { sub: !p.sub } }), draw()) },
      { label: 'Move to another section', run: () => menu(opt, S.books.flatMap(b => b.sections.filter(x => x.id !== s.id).map(x => ({ label: `${b.name}: ${x.name}`, run: () => (change({ op: 'move', id: p.id, to: x.id }), go(p.id), toast(`Moved to ${x.name}`, 'Undo', undo)) })))) },
      { label: 'Copy as Markdown', run: () => void navigator.clipboard.writeText(toMarkdown(p)).then(() => toast('Page copied as Markdown'), () => toast('The clipboard is not available')) },
      { label: 'Delete page', run: () => drop('page', p.id, p.title || 'Page') },
    ])
  }
}

// ---------------------------------------------------------------- the page

let editors: { flush: () => void; ed: Editor }[] = []
const shape = (pts: number[][], size: number, hi?: boolean) => {
  const o = getStroke(pts as any, { size, thinning: hi ? 0 : 0.55, smoothing: 0.6, streamline: 0.5, simulatePressure: !hi })
  return o.length ? 'M' + o.map((p: number[]) => p[0]!.toFixed(1) + ' ' + p[1]!.toFixed(1)).join('L') + 'Z' : ''
}
/** A finished stroke never changes, so its outline is worked out once. */
const shapes = new WeakMap<object, string>()
const shapeOf = (s: { pts: number[][]; size: number; hi?: boolean }) => {
  let d = shapes.get(s.pts)
  if (d === undefined) shapes.set(s.pts, (d = shape(s.pts, s.size, s.hi)))
  return d
}
const color = (c: string) => (c.startsWith('#') ? c : `var(--${c})`)
const pad = () => parseFloat(getComputedStyle($('#page')).paddingLeft)
const itemTop = (a: string | null) => (a ? ($(`.line[data-id="${a}"]`)?.offsetTop ?? 0) : 0)
/** The line something sits beside, so it moves with that line. */
function anchor(y: number): string | null {
  let a: string | null = null
  for (const e of $$('.line[data-id]')) if (e.offsetTop <= y + 12) a = e.dataset.id!
  return a
}
/** Puts ink and sticky notes beside their lines. A line added later goes below what was already drawn there. */
function place() {
  const p = now()?.p
  if (!p || V.mode !== 'book') return
  const lines = $$('.line[data-id]')
  const x0 = pad()
  const wide = $('#page').clientWidth
  if (p.stickies.length || p.strokes.length) {
    const made = new Map(p.items.map(x => [x.id, x.at]))
    const things = [...p.stickies.map(s => ({ a: s.a, end: s.y + 142, at: s.at })), ...p.strokes.map(s => ({ a: s.a, end: lowest(s) + 14, at: s.at }))]
    for (const e of lines) if (e.style.marginTop) e.style.marginTop = ''
    // Measure everything first, then change it: going back and forth makes the browser lay the page out each time.
    const tops = new Map<string | null, number>([[null, 0]])
    const was = lines.map(e => e.offsetTop)
    let moved = 0
    lines.forEach((e, i) => {
      const id = e.dataset.id!
      const mine = made.get(id) ?? 0
      let low = 0
      for (const t of things) if (t.at < mine && tops.has(t.a)) low = Math.max(low, tops.get(t.a)! + t.end)
      const y = was[i]! + moved
      const gap = low > y ? Math.ceil((low - y) / 32) * 32 : 0
      if (gap) e.style.marginTop = gap + 'px'
      moved += gap
      tops.set(id, y + gap)
    })
    const top = (a: string | null) => tops.get(a) ?? 0
    let low = 0
    const byId = new Map(p.stickies.map(s => [s.id, s]))
    for (const e of $$('.sticky')) {
      const s = byId.get(e.dataset.id!)
      if (!s) continue
      e.style.left = Math.max(0, Math.min(x0 + s.x, wide - 186 - 6)) + 'px'
      e.style.top = top(s.a) + s.y + 'px'
      low = Math.max(low, top(s.a) + s.y + 142)
    }
    for (const s of p.strokes) low = Math.max(low, top(s.a) + lowest(s))
    $('#page').style.minHeight = `max(100%, ${low + 130}px)`
    ink(top)
  } else {
    $('#page').style.minHeight = ''
    if ($('#ink').firstChild) ink()
  }
}
const lows = new WeakMap<object, number>()
const lowest = (s: { pts: number[][] }) => {
  let n = lows.get(s.pts)
  if (n === undefined) lows.set(s.pts, (n = s.pts.reduce((m, q) => Math.max(m, q[1]!), 0)))
  return n
}
/** Draws the stroke under the pen alone, at most once per screen refresh. */
let wet: { pts: number[][]; size: number; c: string; hi?: boolean } | null = null
let frame = 0
function live() {
  frame = 0
  if (!wet) return
  let e = $<any>('#wet')
  if (!e) {
    e = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    e.id = 'wet'
    e.setAttribute('transform', `translate(${pad()} 0)`)
    e.setAttribute('style', `fill:${color(wet.c)};${wet.hi ? 'mix-blend-mode:multiply;opacity:.75' : ''}`)
    $('#ink').append(e)
  }
  e.setAttribute('d', shape(wet.pts, wet.size, wet.hi))
}
function ink(top: (a: string | null) => number = itemTop) {
  const p = now()!.p
  const x0 = pad()
  const one = (s: { id?: string; pts: number[][]; size: number; c: string; hi?: boolean }, y: number) => `<path ${s.id ? `data-id="${s.id}"` : ''} transform="translate(${x0} ${y})" d="${shapeOf(s)}" style="fill:${color(s.c)};${s.hi ? 'mix-blend-mode:multiply;opacity:.75' : ''}"/>`
  $('#ink').innerHTML = p.strokes.map(s => one(s, top(s.a))).join('')
}
const sketch = (x: Extract<Item, { k: 'sk' }>) => {
  const k = 4
  const xs = x.strokes.flatMap(s => s.filter((_, i) => i % 2 === 0))
  const ys = x.strokes.flatMap(s => s.filter((_, i) => i % 2 === 1))
  const lo = (v: number[]) => v.reduce((a, b) => Math.min(a, b), Infinity) * k - 6
  const span = (v: number[]) => v.reduce((a, b) => Math.max(a, b), 0) * k + 6 - lo(v)
  if (!xs.length || !ys.length) return ''
  return `<svg class="sketch" viewBox="${lo(xs)} ${lo(ys)} ${span(xs)} ${span(ys)}" style="width:${Math.min(420, span(xs))}px" role="img" aria-label="Your sketch">${x.strokes.map((s, i) => { const pts: number[][] = []; for (let j = 0; j + 1 < s.length; j += 2) pts.push([s[j]! * k, s[j + 1]! * k, 0.5]); return `<path d="${shape(pts, 6)}" fill="${esc(x.colors?.[i] ?? '#17263f')}"/>` }).join('')}</svg>`
}
function line(x: Item) {
  const src = x.k !== 'tx' ? `<button class="src" title="Read this chat"><b>${APP_NAME[x.app]}</b>${day(x.at)}<span class="sr">. Read this chat</span></button>` : ''
  const del = `<button class="x" aria-label="Remove this line">Remove</button>`
  if (x.k === 'tx') return `<div class="line tx" data-id="${x.id}"><div class="ed"></div></div>`
  if (x.k === 'sk') return `<div class="line" data-id="${x.id}">${src}${sketch(x)}${del}</div>`
  return `<div class="line" data-id="${x.id}">${src}<mark class="${x.color}">${esc(x.text)}</mark><span class="sr"> ${x.color}</span><div class="why" contenteditable="true" spellcheck="true" data-ph="Add a note" role="textbox" aria-label="Note">${esc(x.why ?? '')}</div>${del}</div>`
}
function paper() {
  const w = now()
  const D = $('#desk')
  const s = S.books.flatMap(b => b.sections).find(x => x.id === V.sec)
  D.style.setProperty('--c', s?.color ?? '#b9c3d6')
  D.className = ['pen', 'hi', 'erase'].includes(V.tool) ? 'draw' : ''
  if (!w) {
    const auto = S.books.find(b => b.id === V.book)?.auto
    D.innerHTML = `<div class="empty"><h1>${auto ? 'Your highlights will land here' : 'This section is empty'}</h1><p>${auto ? 'Open a chat, select a sentence, and pick a colour. Each chat gets its own page, filed under its project.' : 'Add a page to start writing.'}</p><button class="go">${auto ? 'Open chats' : s ? 'Add page' : 'Add section'}</button></div>`
    $('.go', D).onclick = () => (auto ? openChats() : ($('#pages .add') ?? $('#adds')).click())
    return
  }
  const p = w.p
  D.innerHTML = `<div id="page"><h1 contenteditable="true" spellcheck="false" role="textbox" aria-label="Page title" data-ph="Page title">${esc(p.title)}</h1>${p.items.map(line).join('')}<button class="write">Write here</button>${p.stickies.map(s => `<div class="sticky ${s.color}" data-id="${s.id}" tabindex="0" role="group" aria-label="Sticky note. Arrow keys move it."><div contenteditable="true" role="textbox" aria-label="Sticky note">${esc(s.text)}</div><button class="rm" aria-label="Remove note">Remove</button><button class="mv" aria-label="Move note" aria-haspopup="menu">Move</button></div>`).join('')}${p.strokes.length ? `<p class="sr">This page has ${p.strokes.length} pen or highlighter strokes.</p>` : ''}<svg id="ink" aria-hidden="true"></svg></div>`

  const h = $('h1', D)
  h.onblur = () => h.innerText.trim() !== p.title && (change({ op: 'set', kind: 'page', id: p.id, patch: { title: h.innerText.trim() } }), side())
  h.onkeydown = e => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    h.blur()
    if (!p.items.length) write()
  }
  const write = () => {
    const last = p.items[p.items.length - 1]
    if (last?.k !== 'tx') {
      change({ op: 'add', kind: 'item', in: p.id, value: { id: newId(), k: 'tx', text: '', at: Date.now() } })
      paper()
    }
    const ed = editors[editors.length - 1]?.ed
    ed?.commands.setTextSelection(ed.state.doc.content.size)
    ed?.view.focus()
  }
  $('.write', D).onclick = write
  $('.write', D).hidden = p.items[p.items.length - 1]?.k === 'tx'

  for (const x of p.items) {
    const e = $(`.line[data-id="${x.id}"]`, D)
    if (x.k === 'tx') {
      editor(e, x, p)
      continue
    }
    $('.src', e).onclick = () => {
      const c = chats.find(c => c.app === x.app && c.id === x.chat)
      const go = (c?: Chat) => (c ? openChat(c, x.k === 'hl' ? x.id : '') : toast('That chat is not where it was. The highlight stays here.', 'Find it', () => void openChats().then(showPlaces), 9000))
      c ? go(c) : void loadChats().then(() => go(chats.find(c => c.app === x.app && c.id === x.chat)))
    }
    $('.x', e).onclick = () => (removeItem(p, x.id), draw(), toast('Removed', 'Undo', undo, 9000))
    const why = $('.why', e)
    if (why && x.k === 'hl') why.onblur = () => {
      const v = why.innerText.trim()
      if (v !== (x.why ?? '')) change({ op: 'set', kind: 'item', id: x.id, patch: { why: v, edited: true } })
      if (!v) why.textContent = ''
      place()
    }
  }
  stickies(p)
  pens(p)
  place()
  if (V.focus) {
    const e = $(`.line[data-id="${V.focus}"]`)
    V.focus = ''
    e?.scrollIntoView({ block: 'center' })
    e?.classList.add('here')
  }
}
/** Removing a line leaves the ink and notes beside it where they are, tied to the line above. */
function removeItem(p: Page, id: string) {
  const i = p.items.findIndex(x => x.id === id)
  const to = p.items[i - 1]?.id ?? null
  const d = itemTop(id) - itemTop(to)
  change({ op: 'batch', ops: [
    ...p.stickies.filter(s => s.a === id).map((s): Op => ({ op: 'set', kind: 'sticky', id: s.id, patch: { a: to, y: s.y + d } })),
    ...p.strokes.filter(s => s.a === id).map((s): Op => ({ op: 'set', kind: 'stroke', id: s.id, patch: { a: to, pts: s.pts.map(q => [q[0]!, q[1]! + d, q[2]!]) } })),
    { op: 'del', kind: 'item', id },
  ] })
}
function editor(e: HTMLElement, x: Extract<Item, { k: 'tx' }>, p: Page) {
  let t: ReturnType<typeof setTimeout> | undefined
  let dirty = false
  const flush = () => {
    clearTimeout(t)
    if (!dirty || !find(S, 'item', x.id)) return
    dirty = false
    change({ op: 'set', kind: 'item', id: x.id, patch: { doc: ed.getJSON(), text: ed.getText({ blockSeparator: '\n' }) } }, false)
  }
  const ed: Editor = new Editor({
    element: $('.ed', e),
    injectCSS: false,
    extensions: [StarterKit.configure({ heading: { levels: [2, 3] }, link: { openOnClick: false, protocols: ['http', 'https'] } }), TaskList, TaskItem.configure({ nested: true }), Placeholder.configure({ placeholder: 'Write here. Type [ ] and a space for a checkbox.' })],
    content: (x.doc as any) ?? { type: 'doc', content: x.text.split('\n').map(s => ({ type: 'paragraph', content: s ? [{ type: 'text', text: s }] : [] })) },
    onUpdate: () => {
      dirty = true
      clearTimeout(t)
      t = setTimeout(flush, 500)
      place()
    },
    onBlur: () => {
      flush()
      if (ed.isEmpty && find(S, 'item', x.id) && !p.stickies.some(s => s.a === x.id) && !p.strokes.some(s => s.a === x.id)) {
        change({ op: 'del', kind: 'item', id: x.id }, false)
        setTimeout(() => V.page === p.id && V.mode === 'book' && !busy() && draw())
      }
    },
  })
  editors.push({ flush, ed })
}
function stickies(p: Page) {
  for (const e of $$('.sticky')) {
    const s = p.stickies.find(x => x.id === e.dataset.id)!
    const t = $('div', e)
    t.onblur = () => t.innerText.trim() !== s.text && change({ op: 'set', kind: 'sticky', id: s.id, patch: { text: t.innerText.trim() } })
    const shift = (dx: number, dy: number) => {
      const y = Math.max(0, e.offsetTop + dy)
      const a = anchor(y)
      change({ op: 'set', kind: 'sticky', id: s.id, patch: { a, x: Math.max(0, e.offsetLeft + dx) - pad(), y: y - itemTop(a) } })
      place()
      tray()
    }
    // The same move without dragging: arrow keys on the note, or its Move button.
    const mv = $('.mv', e)
    mv.onclick = () => menu(mv, ([['Up', 0, -64], ['Down', 0, 64], ['Left', -64, 0], ['Right', 64, 0]] as const).map(([label, x, y]) => ({ label, stay: true, run: () => shift(x, y) })))
    e.onkeydown = k => {
      const d = ({ ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] } as Record<string, number[]>)[k.key]
      if (!d || k.target !== e) return
      k.preventDefault()
      shift(d[0]! * (k.shiftKey ? 64 : 16), d[1]! * (k.shiftKey ? 64 : 16))
    }
    $('.rm', e).onclick = () => (change({ op: 'del', kind: 'sticky', id: s.id }), draw(), toast('Note removed', 'Undo', undo, 9000))
    e.onpointerdown = v => {
      if (v.target !== e) return
      const x = v.clientX - e.offsetLeft
      const y = v.clientY - e.offsetTop
      e.setPointerCapture(v.pointerId)
      drawing = true
      e.onpointermove = m => {
        e.style.left = Math.max(0, m.clientX - x) + 'px'
        e.style.top = Math.max(0, m.clientY - y) + 'px'
      }
      e.onpointerup = e.onpointercancel = () => {
        e.onpointermove = e.onpointerup = e.onpointercancel = null
        drawing = false
        const a = anchor(e.offsetTop)
        const patch = { a, x: e.offsetLeft - pad(), y: e.offsetTop - itemTop(a) }
        if (patch.x !== s.x || patch.y !== s.y || a !== s.a) change({ op: 'set', kind: 'sticky', id: s.id, patch })
        place()
        tray()
      }
    }
  }
}
function pens(p: Page) {
  const svg = $('#ink') as unknown as SVGSVGElement
  let cur: { pts: number[][]; size: number; c: string; hi?: boolean } | null = null
  const at = (e: PointerEvent) => {
    const r = svg.getBoundingClientRect()
    return [+(e.clientX - r.left - pad()).toFixed(1), +(e.clientY - r.top).toFixed(1), e.pressure || 0.5]
  }
  const rub = (e: PointerEvent) => {
    const id = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.dataset?.id
    if (!id || !p.strokes.some(s => s.id === id)) return
    change({ op: 'del', kind: 'stroke', id })
    ink()
  }
  svg.onpointerdown = e => {
    svg.setPointerCapture(e.pointerId)
    drawing = true
    if (V.tool === 'erase') return rub(e)
    cur = V.tool === 'hi' ? { pts: [at(e)], size: 20, c: V.hi, hi: true } : { pts: [at(e)], size: 5, c: V.ink }
  }
  svg.onpointermove = e => {
    if (!drawing) return
    if (V.tool === 'erase') return rub(e)
    if (!cur) return
    for (const m of e.getCoalescedEvents?.() ?? [e]) cur.pts.push(at(m))
    wet = cur
    frame ||= requestAnimationFrame(live)
  }
  svg.onpointerup = svg.onpointercancel = () => {
    drawing = false
    wet = null
    if (cur) {
      const a = anchor(cur.pts[0]![1]!)
      const y = itemTop(a)
      change({ op: 'add', kind: 'stroke', in: p.id, value: { ...cur, id: newId(), a, pts: cur.pts.map(q => [q[0], q[1]! - y, q[2]]), at: Date.now() } })
      cur = null
      place()
    }
    tray()
  }
}
const tray = () => keep(drawTray)
function drawTray() {
  const T = $('#tray')
  T.hidden = V.mode === 'chats' || !now()
  if (T.hidden) return
  const tools = [['type', 'Type'], ['pen', 'Pen'], ['hi', 'Highlighter'], ['erase', 'Eraser'], ['note', 'Sticky note']]
  const cols = V.tool === 'pen' ? INK : V.tool === 'hi' ? HI.map(h => [h, h] as const) : []
  T.innerHTML = tools.map(([k, n]) => `<button class="t" data-t="${k}" aria-pressed="${V.tool === k}">${n}</button>` + (k === V.tool && cols.length ? `<span id="cols" role="group" aria-label="Colour">${cols.map(([c, n]) => `<button class="dot ${k}" data-c="${c}" style="background:${color(c)}" aria-label="${n}" aria-pressed="${c === (k === 'pen' ? V.ink : V.hi)}"></button>`).join('')}</span>` : '')).join('') + (undoStack.length ? `<button class="t" id="un">Undo</button>` : '')
  $$('[data-t]', T).forEach(e => (e.onclick = () => {
    if (e.dataset.t !== 'note') return void ((V.tool = e.dataset.t!), save(), ($('#desk').className = V.tool === 'type' ? '' : 'draw'), tray())
    const p = now()!.p
    V.tool = 'type'
    const lines = $$('.line[data-id]')
    const last = lines[lines.length - 1]
    const a = last?.dataset.id ?? null
    // below the last line and anything drawn, so it never lands on top of something
    const drawn = Math.max(0, ...p.strokes.map(s => itemTop(s.a) + Math.max(...s.pts.map(q => q[1]!))))
    const y0 = Math.max(last ? last.offsetHeight + 24 : 110, drawn + 24 - itemTop(a))
    const taken = (x: number, y: number) => $$('.sticky').some(e => Math.abs(e.offsetLeft - pad() - x) < 192 && y < e.offsetTop + e.offsetHeight + 8 && y + 134 > e.offsetTop)
    let n = 0
    while (n < 60 && taken(20 + (n % 3) * 200, itemTop(a) + y0 + Math.floor(n / 3) * 150)) n++
    const v = { id: newId(), a, x: 20 + (n % 3) * 200, y: y0 + Math.floor(n / 3) * 150, color: HI[p.stickies.length % 5]!, text: '', at: Date.now() }
    change({ op: 'add', kind: 'sticky', in: p.id, value: v })
    draw()
    const s = $(`.sticky[data-id="${v.id}"]`)
    s.scrollIntoView({ block: 'nearest' })
    $('div', s).focus()
  }))
  $$('[data-c]', T).forEach(e => (e.onclick = () => {
    V.tool === 'pen' ? (V.ink = e.dataset.c!) : (V.hi = e.dataset.c as Mark)
    tray()
  }))
  if ($('#un')) $('#un').onclick = undo
  rove(T, 'button', true)
  const r = $('#desk').getBoundingClientRect()
  T.style.left = Math.max(6, r.left + (r.width - T.offsetWidth) / 2) + 'px'
}

// ---------------------------------------------------------------- chats

async function loadChats(fast = false) {
  const r = await api(`/api/chats${fast ? '?now' : ''}`)
  chats = r.chats
  chatsReady = r.ready
}
async function openChats() {
  V.mode = 'chats'
  V.q = ''
  V.only = false
  draw()
  for (let fast = true; ; fast = false) {
    await loadChats(fast).catch(() => {})
    if (V.mode !== 'chats') return
    if (!V.q && document.activeElement?.id !== 'find') top()
    side()
    if (!V.chat && !msgs.length) chat()
    if (fast) continue // that was the list from before; now wait for a fresh one
    if (chatsReady) return
    await new Promise(r => setTimeout(r, 1500))
  }
}
type Place = { app: AppId; path: string; how: 'usual' | 'moved' | 'chosen'; found: boolean }
/** For people who moved an app's folder: shows where Margin looks, and takes another place. */
async function showPlaces() {
  const box = $('#where')
  const show = (list: Place[], said?: { app: AppId; text: string; bad: boolean }) => {
    box.innerHTML = list.map(p => {
      const n = chats.filter(c => c.app === p.app).length
      const state = p.found ? `${n} ${n === 1 ? 'chat' : 'chats'} found` : 'Nothing found here'
      return `<form data-a="${p.app}"><label for="w-${p.app}"><b>${APP_NAME[p.app]}</b> <span>${state}</span></label><div><input id="w-${p.app}" value="${esc(p.path)}" spellcheck="false" aria-describedby="s-${p.app}"><button>Look here</button>${p.how === 'chosen' ? '<button type="button" class="back">Usual place</button>' : ''}</div><p id="s-${p.app}" role="status">${said?.app === p.app ? esc(said.text) : ''}</p></form>`
    }).join('')
    for (const f of $$<HTMLFormElement>('form', box)) {
      const app = f.dataset.a as AppId
      const set = async (path: string) => {
        const status = $(`#s-${app}`)
        status.textContent = 'Looking.'
        try {
          const r = await api('/api/places', { app, path })
          chats = r.chats
          chatsReady = r.ready
          const n = chats.filter(c => c.app === app).length
          show(r.places, { app, text: n ? `Found ${n} ${n === 1 ? 'chat' : 'chats'}. Your highlights still point to them.` : 'No chats there yet.', bad: false })
          $(`#w-${app}`).focus()
          if (V.mode === 'chats') top(), side(), V.chat || chat()
        } catch (e) {
          status.textContent = String((e as Error).message)
        }
      }
      f.onsubmit = e => {
        e.preventDefault()
        void set($<HTMLInputElement>('input', f).value)
      }
      const back = $('.back', f)
      if (back) back.onclick = () => void set('')
    }
  }
  try {
    show((await api('/api/places')).places)
    const d = $<HTMLDialogElement>('#places')
    d.onclose = () => $('#missing')?.focus()
    d.showModal()
  } catch (e) {
    toast(String((e as Error).message))
  }
}
async function openChat(c: Chat, focus = '') {
  Object.assign(V, { mode: 'chats', chat: c, focus, only: false })
  msgs = []
  draw()
  let got: Msg[] = []
  try {
    got = (await api(`/api/chat?app=${c.app}&id=${encodeURIComponent(c.id)}`)).msgs
  } catch (e) {
    toast(String((e as Error).message))
  }
  if (V.chat !== c) return // another chat was opened meanwhile
  msgs = got
  V.from = Math.max(0, msgs.length - 40)
  const x = focus ? (find(S, 'item', focus) as any)?.list.find((i: Item) => i.id === focus) : null
  if (x) {
    const flat = x.text.replace(/[\s*_`#>|~-]+/g, '')
    const i = msgs.findIndex(m => m.id === x.msg || m.text.replace(/[\s*_`#>|~-]+/g, '').includes(flat))
    if (i >= 0) V.from = Math.min(V.from, i)
  }
  chat()
}
function chat() {
  const D = $('#desk')
  D.className = ''
  const c = V.chat
  if (!c && chatsReady && !chats.length) {
    D.innerHTML = `<div class="empty"><h1>No chats on this computer yet</h1><p>Margin shows your chats from Claude Code, Codex, T3 Code and Antigravity. Start a chat in one of them and it appears here.</p><p>Already have chats? If you moved an app’s folder, press Chats missing? at the top and show Margin where it is.</p></div>`
    return
  }
  if (!c) {
    D.innerHTML = `<div class="empty"><h1>Pick a chat</h1><p>Select any sentence in it and choose a colour. It lands on that chat’s own page in Highlights.</p>${shortcut ? `<p>Reading in the app instead? Copy the sentence, then press ${shortcut}. Margin finds the chat and keeps it. This works while Margin is open.</p>` : ''}</div>`
    return
  }
  D.innerHTML = `<div class="chat"><h1>${esc(c.title)}</h1><p class="meta">${APP_NAME[c.app]}, ${day(c.at)}<button id="back">${c.app === 'codex' ? 'Open in Codex' : c.app === 'claude' ? 'Continue in Claude Code' : `Open ${APP_NAME[c.app]}`}</button></p>${V.from ? `<button class="quiet more">Show earlier messages (${V.from})</button>` : ''}${msgs.slice(V.from).map(m => `<h2 class="sr">${m.who === 'me' ? 'You' : APP_NAME[c.app]}</h2><div class="${m.who}" data-m="${esc(m.id)}"${m.who === 'bot' ? ' tabindex="-1"' : ''}>${m.who === 'me' ? `<p>${esc(m.text).replace(/\n/g, '<br>')}</p>` : md(m.text)}</div>`).join('') || '<p class="quiet">Opening the chat.</p>'}</div>`
  $('#back').onclick = () => void api('/api/open', { app: c.app, id: c.id }).catch(e => toast(e.message))
  if ($('.more', D)) $('.more', D).onclick = () => {
    const first = V.from
    const below = D.scrollHeight - D.scrollTop
    V.from = Math.max(0, first - 200)
    chat()
    D.scrollTop = D.scrollHeight - below
    ;($('.more', D) ?? D).focus({ preventScroll: true })
  }
  const bots = $$('.bot', D)
  if (bots.length) bots[bots.length - 1]!.tabIndex = 0
  bots.forEach(b => (b.onkeydown = e => read(b, e)))
  const k = chatKey(c.app, c.id)
  for (const b of S.books) for (const s of b.sections) for (const p of s.pages) for (const x of p.items) if (x.k === 'hl' && chatKey(x.app, x.chat) === k) {
    const first = x.msg ? $$('.bot').filter(e => e.dataset.m === x.msg) : []
    for (const e of [...first, ...$$('.bot')]) if (paint(e, x.text, x.color, x.id)) break
  }
  D.scrollTop = 0
  if (V.focus && msgs.length) {
    $(`mark[data-id="${V.focus}"]`)?.scrollIntoView({ block: 'center' })
    V.focus = ''
  } else if (msgs.length) D.scrollTop = D.scrollHeight
}
/** Each sentence of a reply, as a range. */
function sentences(box: HTMLElement): Range[] {
  const blocks = new Map<Element, Text[]>()
  const w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT)
  for (let n = w.nextNode() as Text | null; n; n = w.nextNode() as Text | null) {
    const b = n.parentElement!.closest('p,li,h3,td,th,pre') ?? box
    blocks.set(b, [...(blocks.get(b) ?? []), n])
  }
  const cut = new Intl.Segmenter(undefined, { granularity: 'sentence' })
  return [...blocks.values()].flatMap(nodes => {
    const at = (i: number): [Text, number] => {
      for (const n of nodes) {
        if (i <= n.length) return [n, i]
        i -= n.length
      }
      const n = nodes[nodes.length - 1]!
      return [n, n.length]
    }
    return [...cut.segment(nodes.map(n => n.data).join(''))].filter(s => s.segment.trim()).map(s => {
      const r = document.createRange()
      r.setStart(...at(s.index))
      r.setEnd(...at(s.index + s.segment.trimEnd().length))
      return r
    })
  })
}
/** Highlighting without a mouse: arrows pick a sentence, Shift adds more, 1 to 5 keep it. */
let picked: { box: HTMLElement; from: number; to: number } | null = null
function read(box: HTMLElement, e: KeyboardEvent) {
  if (e.target !== box || e.ctrlKey || e.altKey || e.metaKey) return
  const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
  const move = e.key === 'j' ? 1 : e.key === 'k' ? -1 : 0
  const color = HI[+e.key - 1]
  if (move) {
    const all = $$('.bot')
    const to = all[all.indexOf(box) + move]
    if (!to) return
    all.forEach(b => (b.tabIndex = b === to ? 0 : -1))
    to.focus()
    to.scrollIntoView({ block: 'nearest' })
  } else if (step) {
    e.preventDefault()
    const all = sentences(box)
    if (!all.length) return
    const p = picked?.box === box ? picked : null
    const to = Math.max(0, Math.min(all.length - 1, p ? p.to + step : step > 0 ? 0 : all.length - 1))
    picked = { box, to, from: p && e.shiftKey ? p.from : to }
    const [a, b] = [all[Math.min(picked.from, to)]!, all[Math.max(picked.from, to)]!]
    const r = document.createRange()
    r.setStart(a.startContainer, a.startOffset)
    r.setEnd(b.endContainer, b.endOffset)
    const g = getSelection()!
    g.removeAllRanges()
    g.addRange(r)
    all[to]!.startContainer.parentElement!.scrollIntoView({ block: 'nearest' })
    say(String(g).trim())
  } else if (color && picked?.box === box) {
    const text = String(getSelection()).trim()
    if (text) void highlight(box, text, color)
  }
}
async function highlight(box: HTMLElement, text: string, color: Mark) {
  const c = V.chat!
  pop.hidden = true
  picked = null
  getSelection()?.removeAllRanges()
  try {
    const k = await api('/api/mark', { app: c.app, id: c.id, msg: box.dataset.m, text, color })
    paint(box, text, color, k.item)
    rev = 0
    toast(`Kept in ${k.title}`, 'See it', () => go(k.page, k.item))
    void sync()
  } catch (e) {
    toast(String((e as Error).message))
  }
}
const pop = $('#pop')
document.addEventListener('pointerup', e => {
  if (pop.contains(e.target as Node)) return
  setTimeout(() => {
    pop.hidden = true
    const g = getSelection()
    const text = String(g).trim()
    const el = (n?: Node | null) => (n instanceof Element ? n : n?.parentElement)?.closest('.bot') as HTMLElement | null
    if (V.mode !== 'chats' || !text || !g!.rangeCount) return
    const range = g!.getRangeAt(0)
    const box = el(range.startContainer)
    if (!box) return
    const end = el(range.endContainer)
    if (end !== box && !(range.endOffset === 0)) return toast('Select inside one reply at a time')
    const r = range.getBoundingClientRect()
    pop.innerHTML = HI.map(h => `<button class="dot ${h}" data-h="${h}" aria-label="Highlight ${h}"></button>`).join('')
    pop.hidden = false
    pop.style.left = Math.max(8, Math.min(r.left, innerWidth - 220)) + 'px'
    pop.style.top = Math.min(innerHeight - 60, r.bottom + 9) + 'px'
    $$('[data-h]', pop).forEach(b => (b.onclick = () => void highlight(box, text, b.dataset.h as Mark)))
  })
})

// ---------------------------------------------------------------- everything together

const save = () => editors.forEach(e => e.flush())
const draw = () => keep(drawAll)
function drawAll() {
  save()
  const old = editors
  editors = []
  old.forEach(e => e.ed.destroy())
  pop.hidden = true
  document.body.className = V.only ? 'only' : ''
  $('#app').className = V.mode === 'chats' ? 'chats' : ''
  if (V.mode === 'book') settle()
  rail()
  top()
  side()
  V.mode === 'chats' ? chat() : paper()
  tray()
  const name = V.mode === 'chats' ? (V.chat?.title ?? 'Chats') : now()?.p.title
  document.title = name ? `${name} - Margin` : 'Margin'
}
window.addEventListener('keydown', e => {
  const typing = (e.target as HTMLElement).closest?.('input,[contenteditable=true]')
  if (e.key === 'Escape') {
    if ($('dialog[open]')) return
    if (!$('#menu').hidden) shut()
    else if (typing) (e.target as HTMLElement).blur(), $('#desk').focus({ preventScroll: true })
    else if (V.only) showAll()
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !typing && V.mode === 'book') e.preventDefault(), undo()
  if (e.key === 'F6') e.preventDefault(), nextPart(e.shiftKey)
  if (e.key === 'F2' && (e.target as HTMLElement).matches('.tab,[data-b]')) e.target!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
  if (e.key === '?' && !typing) $<HTMLDialogElement>('#help').showModal()
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') e.preventDefault(), $('#find')?.focus()
})
$('#skip').onclick = () => $('#desk').focus()
document.addEventListener('pointerdown', e => {
  if (!$('#menu').contains(e.target as Node)) $('#menu').hidden = true
})
addEventListener('resize', () => S && (place(), tray()))
addEventListener('pagehide', save)
document.addEventListener('visibilitychange', () => (document.hidden ? save() : void sync()))
void document.fonts.ready.then(() => S && place())
void sync().then(() => loadChats(true).catch(() => {}))
setInterval(sync, 2500)
void (async () => {
  for (;;) {
    try {
      const r = (await fetch('/api/hold', { headers: { 'x-margin-key': key } })).body!.getReader()
      while (!(await r.read()).done);
    } catch {}
    await new Promise(r => setTimeout(r, 3000))
  }
})()
