// How fast Margin is, on made-up chats of a realistic size. The same made-up
// chats every time, so two versions can be compared:
//   bun bench.ts                 this version, from dist/Margin.exe
//   bun bench.ts path/to/old.exe another build
import { Database } from 'bun:sqlite'
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const exe = resolve(process.argv[2] ?? join(import.meta.dir, 'dist/Margin.exe'))
const home = mkdtempSync(join(tmpdir(), 'margin-bench-'))
let seed = 7
const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n
const WORDS = 'cache route shapes phone fetch positions seconds stop closes range ping older minutes number looks certain hide bus vector tiles whole city fit let name wrap lines first check size before change file test build open close read write'.split(' ')
const prose = (n: number) => Array.from({ length: n }, () => WORDS[rnd(WORDS.length)]).join(' ')
const put = (p: string, s: string) => {
  mkdirSync(join(home, p, '..'), { recursive: true })
  writeFileSync(join(home, p), s)
}
const at = '2026-12-20T10:00:00Z'
const uuid = (n: number) => `${String(n).padStart(8, '0')}-1111-4111-8111-111111111111`
const blob = prose(1500) // what a tool printed: most of a real chat file
function claude(n: number, turns: number) {
  const out: any[] = []
  for (let i = 0; i < turns; i++) {
    out.push({ type: 'user', uuid: `u${i}`, cwd: `C:\\code\\project-${n % 12}`, timestamp: at, message: { content: prose(20) } })
    for (let k = 0; k < 4; k++) out.push({ type: 'user', uuid: `t${i}-${k}`, timestamp: at, message: { content: [{ type: 'tool_result', content: blob }] }, toolUseResult: { stdout: blob } })
    out.push({ type: 'assistant', uuid: `a${i}`, timestamp: at, message: { content: [{ type: 'text', text: `**${prose(4)}**\n\n${prose(120)}\n\n- ${prose(12)}\n- ${prose(12)}` }] } })
  }
  return out.map(x => JSON.stringify(x)).join('\n') + '\n'
}
for (let n = 0; n < 200; n++) put(`.claude/projects/p${n % 12}/${uuid(n)}.jsonl`, claude(n, n === 199 ? 500 : 3 + rnd(20)))
for (let n = 0; n < 150; n++) {
  const msg = (role: string, text: string) => ({ type: 'response_item', timestamp: at, payload: { type: 'message', role, content: [{ type: role === 'user' ? 'input_text' : 'output_text', text }] } })
  const rows: any[] = [{ type: 'session_meta', payload: { id: uuid(1000 + n), cwd: `/code/project-${n % 12}`, originator: 'Codex Desktop', base_instructions: prose(3000) } }]
  for (let i = 0; i < 4 + rnd(12); i++) rows.push(msg('user', prose(20)), { type: 'response_item', payload: { type: 'function_call_output', output: blob } }, msg('assistant', prose(120)))
  put(`.codex/sessions/2026/12/${String(1 + (n % 20)).padStart(2, '0')}/rollout-${uuid(1000 + n)}.jsonl`, rows.map(x => JSON.stringify(x)).join('\n') + '\n')
}
mkdirSync(join(home, '.t3/userdata'), { recursive: true })
const d = new Database(join(home, '.t3/userdata/statev2.sqlite'))
d.run('create table projection_projects(project_id,workspace_root)')
d.run('create table orchestration_v2_projection_threads(thread_id,title,project_id,updated_at,deleted_at,payload_json)')
d.run('create table orchestration_v2_projection_messages(message_id,thread_id,role,created_at,payload_json)')
d.run('create index m on orchestration_v2_projection_messages(thread_id,created_at)')
d.transaction(() => {
  for (let n = 0; n < 60; n++) {
    d.run('insert into orchestration_v2_projection_threads values(?,?,?,?,null,?)', [`t${n}`.padEnd(12, '0'), prose(5), 'p', at, '{}'])
    for (let i = 0; i < 40; i++) d.run('insert into orchestration_v2_projection_messages values(?,?,?,?,?)', [`${n}-${i}`, `t${n}`.padEnd(12, '0'), i % 2 ? 'assistant' : 'user', at, JSON.stringify({ text: prose(80) })])
  }
})()
d.close()

const env = { ...process.env, MARGIN_HOME: home }
async function start() {
  const t = performance.now()
  const p = Bun.spawn([exe, '--no-window', '--portable', '--stay'], { env, stdout: 'pipe', stderr: 'ignore' })
  const url = new TextDecoder().decode((await p.stdout.getReader().read()).value).trim()
  const [base, key] = url.split('/#k=') as [string, string]
  const call = async (path: string, body?: unknown) => {
    const r = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'x-margin-key': key }, ...(body ? { body: JSON.stringify(body) } : {}) })
    return r.json() as any
  }
  await fetch(base).then(r => r.arrayBuffer())
  return { p, call, t, up: performance.now() - t }
}
const ms = (n: number) => Math.round(n * 10) / 10
const time = async (f: () => Promise<unknown>, times = 7) => {
  const all: number[] = []
  for (let i = 0; i < times; i++) {
    const t = performance.now()
    await f()
    all.push(performance.now() - t)
  }
  return ms(all.sort((a, b) => a - b)[times >> 1]!)
}
const out: Record<string, number> = {}
const until = async (a: Awaited<ReturnType<typeof start>>, ok: (r: any) => boolean) => {
  for (;;) {
    const r = await a.call('/api/chats?now')
    if (ok(r)) return ms(performance.now() - a.t)
    await Bun.sleep(10)
  }
}
try {
  let a = await start()
  out['First start: first chats listed (ms)'] = await until(a, r => r.chats.length > 0)
  out['First start: every chat listed (ms)'] = await until(a, r => r.ready)
  await Bun.sleep(700)
  await a.call('/api/quit', {})
  await a.p.exited
  const ups: number[] = []
  const lists: number[] = []
  for (let i = 0; i < 5; i++) {
    a = await start()
    ups.push(a.up)
    lists.push(await until(a, r => r.chats.length > 300))
    if (i < 4) {
      await a.call('/api/quit', {})
      await a.p.exited
    }
  }
  const mid = (l: number[]) => ms(l.sort((x, y) => x - y)[l.length >> 1]!)
  out['Later starts: page served (ms)'] = mid(ups)
  out['Later starts: chats listed (ms)'] = mid(lists)
  await until(a, r => r.ready)
  await Bun.sleep(300)
  out['Refresh the chat list (ms)'] = await time(() => a.call('/api/chats'))
  const big = `/api/chat?app=claude&id=${uuid(199)}`
  out[`Open a ${Math.round(statSync(join(home, `.claude/projects/p7/${uuid(199)}.jsonl`)).size / 1e6)} MB chat, first time (ms)`] = await time(() => a.call(big), 1)
  out['Open it again (ms)'] = await time(() => a.call(big))
  const s = (await a.call('/api/state?rev=0')).state
  const page = s.books[1].sections[0].pages[0].id
  out['Save one change (ms)'] = await time(() => a.call('/api/op', { op: 'set', kind: 'page', id: page, patch: { title: 'x' + rnd(99) } }), 25)
  const [, rss] = (Bun.spawnSync(['powershell.exe', '-NoProfile', '-Command', `(Get-Process -Id ${a.p.pid}).WorkingSet64`]).stdout.toString().match(/(\d+)/) ?? []) as string[]
  out['Memory (MB)'] = Math.round(Number(rss) / 1e6)
  out['Size of Margin.exe (MB)'] = Math.round(statSync(exe).size / 1e6)
  await a.call('/api/quit', {})
  await a.p.exited
  console.log(JSON.stringify(out, null, 2))
} finally {
  await Bun.sleep(300)
  if (existsSync(home) && home.includes('margin-bench-')) rmSync(home, { recursive: true, force: true })
}
