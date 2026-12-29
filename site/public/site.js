const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)]
const still = matchMedia('(prefers-reduced-motion:reduce)').matches
const stage = $('#stage'), talk = $('#talk'), hint = $('#hint'), hand = $('#hand'), again = $('#again')
const NAMES = { claude: 'Claude Code', codex: 'Codex' }
let app = 'claude', seq = 1, picked = null, run = 0

// Each sentence can be picked with a click, a tap or the keyboard. Dragging works too.
const fresh = $$('[data-chat] p:not(.me)').map(p => [p, p.textContent.match(/[^.]+\.\s*/g)])
const chat = () => $(`[data-chat=${app}]`), page = () => $(`[data-page=${app}]`)
function reset() {
  for (const [p, parts] of fresh) p.replaceChildren(...parts.flatMap(t => {
    const s = document.createElement('span'); s.className = 's'; s.tabIndex = 0; s.setAttribute('role', 'button'); s.textContent = t.trim()
    return [s, t === t.trim() ? '' : ' ']
  }))
  $$('.line', stage).forEach(x => x.remove()); picked = null
}
function pick(s) { const r = document.createRange(); r.selectNodeContents(s); const g = getSelection(); g.removeAllRanges(); g.addRange(r); picked = r
  say(app === 'claude' ? 'Now press a colour.' : 'Now press the shortcut button.') }
const say = t => { hint.textContent = t }
document.addEventListener('selectionchange', () => { const g = getSelection(); if (g.rangeCount && !g.isCollapsed && chat().contains(g.getRangeAt(0).commonAncestorContainer)) picked = g.getRangeAt(0).cloneRange() })
talk.addEventListener('click', e => { const s = e.target.closest('.s'); if (s && getSelection().isCollapsed) pick(s) })
talk.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.s')) { e.preventDefault(); pick(e.target) } })

function paint(range, color, root = chat(), skip = 'mark,.me') {
  const id = 'm' + seq++, walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes = []
  while (walk.nextNode()) { const n = walk.currentNode; if (range.intersectsNode(n) && n.data.trim() && !n.parentElement.closest(skip)) nodes.push(n) }
  const [a, ao, b, bo] = [range.startContainer, range.startOffset, range.endContainer, range.endOffset], marks = []
  for (const n of nodes) {
    const from = n === a ? ao : 0, to = n === b ? bo : n.length
    if (to <= from) continue
    const part = n.splitText(from); part.splitText(to - from)
    const m = document.createElement('mark'); m.className = color; m.dataset.id = id
    part.replaceWith(m); m.append(part); marks.push(m)
  }
  return marks
}
const WHY = '<span class="why" contenteditable="plaintext-only" role="textbox" aria-label="Note under this line"></span>'
// The marked line lifts out of the chat and settles on the page.
async function land(marks, color) {
  const text = marks.map(m => m.textContent.trim()).join(' ')
  const line = document.createElement('div'); line.className = 'line'
  line.innerHTML = `<button class="src" data-to="${marks[0].dataset.id}"><b>${NAMES[app]}</b>today</button><mark class="${color}"></mark>${WHY}`
  const mark = $('mark', line), src = $('.src', line); mark.textContent = text
  page().append(line)
  const sheet = $('.sheet', stage); sheet.scrollTop = sheet.scrollHeight
  if (still) return line
  const S = stage.getBoundingClientRect(), A = marks[0].getClientRects()[0], B = line.getBoundingClientRect(), left = parseFloat(getComputedStyle(line).paddingLeft), top = mark.getClientRects()[0].top - 5 - S.top
  const fly = document.createElement('div'); fly.className = 'fly'; fly.style.width = B.width + 'px'; fly.append(mark.cloneNode(true)); stage.append(fly)
  mark.style.visibility = src.style.visibility = 'hidden'
  const x0 = A.left - S.left, y0 = A.top - S.top - 4, x1 = B.left - S.left + left, y1 = top, at = (x, y, r, s) => `translate(${x}px,${y}px) rotate(${r}deg) scale(${s})`
  await fly.animate([{ transform: at(x0, y0, 0, 1), easing: 'cubic-bezier(.3,0,.3,1)' }, { transform: at(x0 + 10, y0 - 22, -1.6, 1.04), offset: .28, easing: 'cubic-bezier(.5,0,.15,1)' }, { transform: at(x1, y1, 0, 1) }], { duration: 1050 }).finished.catch(() => {})
  fly.remove(); mark.style.visibility = src.style.visibility = ''
  src.animate([{ opacity: 0 }, { opacity: 1 }], 250)
  return line
}
async function keep(color) {
  if (!picked || !chat().contains(picked.commonAncestorContainer)) return say('Pick a sentence in the chat first.')
  const marks = paint(picked, color); picked = null; getSelection().removeAllRanges()
  if (!marks.length) return say('That one is already in your notebook.')
  await land(marks, color); say('Kept. Write why, or press its name in the margin to go back.')
}
$$('#row button').forEach(b => { b.onpointerdown = e => e.preventDefault(); b.onclick = () => keep(b.id ? 'yellow' : b.className) })
$('.sheet', stage).addEventListener('click', e => { const b = e.target.closest('.src'); if (!b) return
  const m = $(`#talk [data-id="${b.dataset.to}"]`); m.scrollIntoView({ block: 'nearest' }); m.classList.remove('flash'); void m.offsetWidth; m.classList.add('flash') })

function show(to) {
  app = to; picked = null
  $$('[data-app]').forEach(t => { const on = t.dataset.app === to; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1 })
  talk.setAttribute('aria-labelledby', 't-' + to)
  $$('[data-chat]').forEach(c => c.hidden = c.dataset.chat !== to); $$('[data-page]').forEach(c => c.hidden = c.dataset.page !== to)
  $$('#row button').forEach(b => b.hidden = (b.id === 'keys') !== (to === 'codex'))
}
$$('[data-app]').forEach(t => { t.onclick = () => { show(t.dataset.app); say(app === 'codex' ? 'Codex has no buttons to add, so you copy and press a shortcut. Pick a sentence.' : 'Pick a sentence, then a colour.') }
  t.onkeydown = e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { const o = $$('[data-app]').find(x => x !== t); o.focus(); o.click() } } })

// The short film: select, press yellow, watch it land, write why. Any touch hands it over.
async function play() {
  const me = ++run, on = () => me === run, nap = ms => new Promise(r => setTimeout(r, ms))
  show('claude'); reset(); say('Watch the line go from the chat to the notebook.'); again.textContent = 'Stop'
  const go = (el, fx, fy) => { const S = stage.getBoundingClientRect(), r = el.getClientRects()[0]; hand.style.transform = `translate(${r.left - S.left + r.width * fx}px,${r.top - S.top + r.height * fy}px)` }
  const s = $('.s', chat()), yellow = $('#row .yellow')
  hand.style.transition = 'none'; go(s, -.04, 3.4); void hand.getBoundingClientRect(); hand.style.transition = ''; hand.style.opacity = 1
  await nap(400); if (!on()) return; go(s, 0, .5)
  await nap(800); if (!on()) return; s.classList.add('sel'); go(s, 1, .5)
  await nap(1000); if (!on()) return; go(yellow, .55, .5)
  await nap(850); if (!on()) return; yellow.classList.add('press')
  await nap(140); yellow.classList.remove('press'); if (!on()) return
  s.classList.remove('sel'); const r = document.createRange(); r.selectNodeContents(s)
  hand.style.opacity = 0; const line = await land(paint(r, 'yellow'), 'yellow'); if (!on()) return
  await nap(350); const why = $('.why', line)
  for (const c of 'Check the size on a cheap phone') { if (!on()) return; why.textContent += c; await nap(38) }
  end()
}
function end() { run++; hand.style.opacity = 0; $$('.sel').forEach(x => x.classList.remove('sel')); again.textContent = 'Play it again'; say('Your turn. Pick a sentence, then a colour.') }
again.onclick = () => again.textContent === 'Stop' ? end() : play()
for (const t of ['pointerdown', 'keydown']) stage.addEventListener(t, e => { if (again.textContent === 'Stop' && e.key !== 'Tab') end() }, true)

if (still) { const m = $('#talk mark').textContent; reset(); const r = document.createRange(); r.selectNodeContents($('.s')); land(paint(r, 'yellow'), 'yellow').then(l => { $('.why', l).textContent = 'Check the size on a cheap phone' }); again.hidden = true }
else {
  reset()
  new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { o.disconnect(); document.fonts.ready.then(play) } }, { threshold: .5 }).observe(innerWidth > 860 ? stage : $('#book'))
  for (const el of [$('.draw').parentElement, $('#open')]) { el.classList.add('wait'); new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { o.disconnect(); el.classList.remove('wait') } }, { threshold: .5 }).observe(el) }
}

// On a phone the screenshots scroll sideways: start at the page, not the side menu.
// Nothing here measures the page before it has been drawn once.
const drawn = f => requestAnimationFrame(() => setTimeout(f))
drawn(() => $$('.shot').forEach(x => x.scrollLeft = 150))
const books = $$('.book')
let here, due = false
const seen = () => { due = false; let now = books[0]; for (const b of books) if ($(b.hash).getBoundingClientRect().top < innerHeight * .4) now = b
  if (innerHeight + scrollY > document.documentElement.scrollHeight - 8) now = books.at(-1)
  if (now === here) return
  here?.removeAttribute('aria-current'); now.setAttribute('aria-current', 'true'); here = now }
addEventListener('scroll', () => { if (!due) due = true, requestAnimationFrame(seen) }, { passive: true }); drawn(seen)
$$('.code button').forEach(b => b.onclick = () => navigator.clipboard.writeText($('code', b.parentElement).textContent).then(() => b.textContent = 'Copied', () => b.textContent = 'Press Ctrl+C').then(() => setTimeout(() => b.textContent = 'Copy', 1600)))

// The website is a Margin too: select words, press a colour, find them on your page.
const main = $('#top'), pop = $('#pop'), lines = $('#lines'), count = $('#count'), told = $('#told'), mine = $('.mine'), pad = $('#mine')
const OFF = '#stage,.pad,.btn,button,.draw,[data-id]'
let wanted = null
const hide = () => { pop.hidden = true; wanted = null }
function offer() {
  const g = getSelection()
  if (!g.rangeCount || g.isCollapsed) return hide()
  const r = g.getRangeAt(0), box = n => (n.nodeType === 1 ? n : n.parentElement)
  if (!g.toString().trim() || !main.contains(r.commonAncestorContainer) || box(r.startContainer).closest(OFF) || box(r.commonAncestorContainer).closest(OFF)) return hide()
  wanted = r.cloneRange(); pop.hidden = false
  // A drag that stops mid-word keeps the whole word.
  const { startContainer: f, startOffset: i, endContainer: t, endOffset: j } = r
  if (f.nodeType === 3 && /\w/.test(f.data[i] ?? '')) wanted.setStart(f, i - f.data.slice(0, i).match(/[\w'-]*$/)[0].length)
  if (t.nodeType === 3 && /\w/.test(t.data[j - 1] ?? '')) wanted.setEnd(t, j + t.data.slice(j).match(/^[\w'-]*/)[0].length)
  const last = [...r.getClientRects()].filter(x => x.width > 1).at(-1); if (!last) return hide()
  pop.style.left = Math.max(8, Math.min(last.right - 60, innerWidth - pop.offsetWidth - 16)) + scrollX + 'px'
  pop.style.top = Math.min(last.bottom + 10, innerHeight - pop.offsetHeight - 10) + scrollY + 'px'
}
let soon; const later = () => { clearTimeout(soon); soon = setTimeout(offer, 120) }
document.addEventListener('pointerup', later); document.addEventListener('keyup', later)
document.addEventListener('selectionchange', () => { if (getSelection().isCollapsed || matchMedia('(pointer:coarse)').matches) later() })
document.addEventListener('keydown', e => { if (e.key === 'Escape') { getSelection().removeAllRanges(); hide() } })
const tally = () => { const n = lines.children.length; count.textContent = n; count.hidden = !n; $('#empty').hidden = !!n; document.body.classList.toggle('has', !!n) }
$$('#pop button').forEach(b => { b.onpointerdown = e => e.preventDefault(); b.onclick = () => {
  const marks = wanted ? paint(wanted, b.className, main, OFF) : []; getSelection().removeAllRanges(); hide()
  if (!marks.length) return
  const id = marks[0].dataset.id, sec = marks[0].closest('section'), line = document.createElement('div'); line.className = 'line'
  line.innerHTML = `<button class="src"><b></b>this website</button><mark class="${b.className}"></mark>${WHY}<button class="drop">Remove</button>`
  // Words from two paragraphs need a space between them; two halves of one sentence don't.
  let text = '', was = null
  for (const m of marks) { const own = m.closest('p,li,h1,h2,h3,code,footer'); text += (was && was !== own ? ' ' : '') + m.textContent; was = own }
  $('.src b', line).textContent = sec ? $('h2,.big', sec).textContent.split(',')[0] : 'The top'
  $('mark', line).textContent = text.replace(/\s+/g, ' ').trim()
  $('.src', line).onclick = () => { marks[0].scrollIntoView({ block: 'center' }); for (const m of marks) { m.classList.remove('flash'); void m.offsetWidth; m.classList.add('flash') } }
  $('.drop', line).onclick = () => { for (const m of marks) { const p = m.parentNode; m.replaceWith(...m.childNodes); p.normalize() } line.remove(); tally(); told.textContent = 'Removed.'; mine.focus({ preventScroll: true }) }
  lines.append(line); told.textContent = 'Kept on Your page.'
  if (still) return tally()
  const A = marks[0].getClientRects()[0], fly = document.createElement('mark'); fly.className = 'trip ' + b.className; fly.textContent = $('mark', line).textContent; document.body.append(fly)
  document.body.classList.add('has'); const B = mine.getBoundingClientRect()
  fly.animate([{ transform: `translate(${A.left}px,${A.top}px)`, easing: 'cubic-bezier(.3,0,.3,1)' }, { transform: `translate(${A.left + 8}px,${A.top - 24}px) rotate(-1.6deg) scale(1.04)`, offset: .28, easing: 'cubic-bezier(.5,0,.15,1)' }, { transform: `translate(${B.left + 24}px,${B.top + 8}px) scale(.25)`, opacity: .5 }], 800).finished.catch(() => {}).then(() => { fly.remove(); tally() })
} })

// Pen and highlighter on the visitor's page.
const ink = $('#ink'); let tool = 'type', stroke = null, pts = [], inked = false
$$('[data-tool]').forEach(b => b.onclick = () => { tool = b.dataset.tool; $$('[data-tool]').forEach(x => x.setAttribute('aria-pressed', x === b)); pad.classList.toggle('inking', tool !== 'type') })
const spot = (e, r = pad.getBoundingClientRect()) => [Math.round((e.clientX - r.left) * 10) / 10, Math.round((e.clientY - r.top) * 10) / 10]
pad.addEventListener('pointerdown', e => { if (tool === 'type' || e.button) return
  e.preventDefault(); document.activeElement.blur(); pad.setPointerCapture(e.pointerId); pts = [spot(e)]
  stroke = document.createElementNS('http://www.w3.org/2000/svg', 'path'); if (tool === 'marker') stroke.setAttribute('class', 'marker'); ink.append(stroke); trace() })
pad.addEventListener('pointermove', e => { if (!stroke) return; const r = pad.getBoundingClientRect(); for (const x of e.getCoalescedEvents?.() ?? [e]) pts.push(spot(x, r))
  if (!inked) inked = true, requestAnimationFrame(() => { inked = false; if (stroke) trace() }) })
for (const t of ['pointerup', 'pointercancel']) pad.addEventListener(t, () => { if (stroke) trace(); stroke = null })
function trace() { let d = `M${pts[0]}`; for (let i = 1; i < pts.length - 1; i++) d += `Q${pts[i]} ${(pts[i][0] + pts[i + 1][0]) / 2},${(pts[i][1] + pts[i + 1][1]) / 2}`; stroke.setAttribute('d', d + `L${pts.at(-1)}`) }
$('#undo').onclick = () => ink.lastChild?.remove()

// The app is Windows only, so anyone else gets the part that runs for them.
if (/Android|iPhone|iPad|Mobile/.test(navigator.userAgent)) { const g = $('#get'); g.href = '#install'; g.textContent = 'See how to install it'; $('#size').textContent = 'Margin runs on a computer, not on a phone. You can still try it on this page.' }
else if (!/Windows/.test(navigator.userAgent)) { const g = $('#get'); g.href = '#mod'; g.textContent = 'Get the Claude Code mod'; $('#size').textContent = 'Works on Mac and Linux. The full notebook app is for Windows.' }
