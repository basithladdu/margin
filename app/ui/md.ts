// A small Markdown view for chat replies. Everything is escaped first, so a
// reply can never put its own HTML or scripts on the page.
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const inline = (s: string) =>
  s
    .split(/(`[^`\n]+`)/)
    .map((t, i) =>
      i % 2
        ? `<code>${esc(t.slice(1, -1))}</code>`
        : esc(t)
            .replace(/!?\[([^\]\n]*)\]\((https?:[^\s)]+)[^)]*\)/g, '<a href="$2" target="_blank" rel="noreferrer noopener">$1</a>')
            .replace(/!?\[([^\]\n]+)\]\([^)\n]*\)/g, '$1')
            .replace(/\*\*([^\n]+?)\*\*/g, '<b>$1</b>')
            .replace(/(^|[\s(])[*_]([^\s*_][^*_\n]*)[*_](?=[\s).,;:!?]|$)/g, '$1<i>$2</i>'),
    )
    .join('')
export function md(src: string): string {
  const out: string[] = []
  const L = src.replace(/\r/g, '').split('\n')
  const item = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/
  for (let i = 0; i < L.length; ) {
    const l = L[i]!
    const fence = l.match(/^\s*(```+|~~~+)/)
    if (fence) {
      const code: string[] = []
      for (i++; i < L.length && !L[i]!.trim().startsWith(fence[1]!); i++) code.push(L[i]!)
      i++
      out.push(`<pre>${esc(code.join('\n'))}</pre>`)
    } else if (!l.trim()) i++
    else if (/^#{1,6}\s/.test(l)) out.push(`<h3>${inline(L[i++]!.replace(/^#+\s+/, ''))}</h3>`)
    else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) i++
    else if (/^\s*\|/.test(l)) {
      const rows: string[][] = []
      for (; i < L.length && /^\s*\|/.test(L[i]!); i++) if (!/^[\s|:-]+$/.test(L[i]!)) rows.push(L[i]!.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim()))
      out.push(`<div class="scroll"><table>${rows.map((r, n) => `<tr>${r.map(c => (n ? `<td>${inline(c)}</td>` : `<th>${inline(c)}</th>`)).join('')}</tr>`).join('')}</table></div>`)
    } else if (item.test(l)) {
      const li: string[] = []
      for (; i < L.length; i++) {
        const m = L[i]!.match(item)
        if (m) li.push(`<li style="margin-left:${Math.min(4, Math.floor(m[1]!.length / 2)) * 18}px" data-n="${/\d/.test(m[2]!) ? parseInt(m[2]!) + '.' : ''}">${inline(m[3]!)}`)
        else if (/^\s+\S/.test(L[i]!) && li.length) li[li.length - 1] += ' ' + inline(L[i]!.trim())
        else break
      }
      out.push(`<ul>${li.join('</li>')}</li></ul>`)
    } else {
      const p: string[] = []
      for (; i < L.length && L[i]!.trim() && !/^(\s*(```|~~~|\|)|#{1,6}\s)/.test(L[i]!) && !item.test(L[i]!); i++) p.push(L[i]!.replace(/^>\s?/, ''))
      if (p.length) out.push(`<p>${p.map(inline).join('<br>')}</p>`)
      else out.push(`<p>${inline(L[i++]!)}</p>`)
    }
  }
  return out.join('')
}

/** Paints `text` where it appears inside `root`, ignoring differences in spacing. */
export function paint(root: Element, text: string, color: string, id: string): boolean {
  const want = text.replace(/\s+/g, '')
  if (!want) return false
  const at: [Text, number][] = []
  let have = ''
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let n = w.nextNode() as Text | null; n; n = w.nextNode() as Text | null)
    for (let i = 0; i < n.data.length; i++) if (!/\s/.test(n.data[i]!)) (have += n.data[i]!), at.push([n, i])
  const s = have.indexOf(want)
  if (s < 0) return false
  const spans = new Map<Text, [number, number]>()
  for (const [n, i] of at.slice(s, s + want.length)) spans.set(n, [spans.get(n)?.[0] ?? i, i + 1])
  for (const [n, [a, b]] of spans) {
    const r = document.createRange()
    r.setStart(n, a)
    r.setEnd(n, b)
    const m = document.createElement('mark')
    m.className = color
    m.dataset.id = id
    r.surroundContents(m)
  }
  return true
}
