// A made-up home folder with one or two chats per app.
import { Database } from 'bun:sqlite'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const L = (...xs: any[]) => xs.map(x => JSON.stringify(x)).join('\n') + '\n'
export const CLAUDE = '11111111-1111-4111-8111-111111111111', CODEX = '22222222-2222-4222-8222-222222222222', T3 = '33333333-3333-4333-8333-333333333333', AG = '44444444-4444-4444-8444-444444444444'
export function home(): string {
  const h = mkdtempSync(join(tmpdir(), 'margin-'))
  const put = (p: string, s: string) => { mkdirSync(join(h, p, '..'), { recursive: true }); writeFileSync(join(h, p), s) }
  const at = '2026-12-20T10:00:00Z'
  put(`.claude/projects/bus/${CLAUDE}.jsonl`, L(
    { type: 'user', uuid: 'u1', cwd: 'C:\\code\\bus-tracker', timestamp: at, message: { content: 'What should we keep on the phone?<system-reminder>hidden</system-reminder>' } },
    { type: 'user', isMeta: true, uuid: 'u2', message: { content: 'meta' } },
    { type: 'assistant', uuid: 'a1', timestamp: at, message: { content: [{ type: 'thinking', thinking: 'secret' }, { type: 'text', text: 'Cache the **route shapes** on the phone; they change a few times a year.\n\n- Fetch positions every `15` seconds\n- Stop when it closes' }] } },
    { type: 'assistant', isSidechain: true, uuid: 'a2', message: { content: [{ type: 'text', text: 'side' }] } },
    { type: 'custom-title', customTitle: 'Route data on the phone' }) + '{"half a li')
  const msg = (role: string, text: string, id: string) => ({ type: 'response_item', timestamp: at, payload: { type: 'message', id, role, content: [{ type: role === 'user' ? 'input_text' : 'output_text', text }] } })
  const meta = (id: string, more = {}) => ({ type: 'session_meta', payload: { id, cwd: '/code/bus-tracker', originator: 'Codex Desktop', source: 'vscode', ...more } })
  put(`.codex/sessions/2026/12/21/rollout-2026-12-21T10-00-00-${CODEX}.jsonl`, L(meta(CODEX), msg('developer', 'rules', 'd'), msg('user', '<environment_context>x</environment_context>', 'e'), msg('user', 'The arrival times are wrong when the signal drops.', 'q'), msg('assistant', 'Show a range when the last GPS ping is older than two minutes. A single number looks more certain than it is.\n\nDo not hide the bus. <script>alert(1)</script>', 'r')))
  put('.codex/sessions/2026/12/21/rollout-sub.jsonl', L(meta('55555555-5555-4555-8555-555555555555', { source: { subagent: {} } }), msg('user', 'helper', 'q')))
  put('.codex/sessions/2026/12/21/rollout-t3.jsonl', L(meta('66666666-6666-4666-8666-666666666666', { originator: 'T3 Code' }), msg('user', 'same chat as T3', 'q')))
  put('.codex/session_index.jsonl', L({ id: CODEX, thread_name: 'Arrival time accuracy' }))
  mkdirSync(join(h, '.t3/userdata'), { recursive: true })
  const d = new Database(join(h, '.t3/userdata/statev2.sqlite'))
  d.run('create table projection_projects(project_id,workspace_root)')
  d.run('create table orchestration_v2_projection_threads(thread_id,title,project_id,updated_at,deleted_at,payload_json)')
  d.run('create table orchestration_v2_projection_messages(message_id,thread_id,role,created_at,payload_json)')
  d.run('insert into projection_projects values(?,?)', ['p', 'C:\\code\\maps'])
  d.run('insert into orchestration_v2_projection_threads values(?,?,?,?,null,?)', [T3, 'Map tiles', 'p', at, '{}'])
  d.run('insert into orchestration_v2_projection_threads values(?,?,?,?,null,?)', ['sub', 'helper', 'p', at, '{"lineage":{"relationshipToParent":"subagent"}}'])
  d.run('insert into orchestration_v2_projection_messages values(?,?,?,?,?)', ['m1', T3, 'assistant', at, JSON.stringify({ text: 'Vector tiles for the whole city fit in about 40 MB.' })])
  d.close()
  put(`.gemini/antigravity/brain/${AG}/.system_generated/logs/transcript.jsonl`, L({ step_index: 0, type: 'USER_INPUT', content: '<USER_REQUEST>\nStop names overflow\n</USER_REQUEST>\n<ADDITIONAL_METADATA>x</ADDITIONAL_METADATA>', created_at: at }, { step_index: 1, type: 'PLANNER_RESPONSE', content: 'Let the name wrap to two lines first.', created_at: at }, { step_index: 2, type: 'GENERIC', content: 'tool' }))
  put('.claude/plugins/store/margin_margin-abc.json', JSON.stringify({ 'margin-v1': { highlights: { r1: [{ id: 'h1', requestId: 'r1', text: 'Cache the route shapes on the phone', color: 'green', note: 'Check the size #maps', at: 1766224800000, session: CLAUDE, where: 'bus-tracker' }] }, markers: [], sketches: [{ id: 'sk-1', strokes: [[1, 1, 9, 9]], w: 100, h: 40, at: 1766224900000, session: CLAUDE, where: 'bus-tracker' }] } }))
  return h
}
