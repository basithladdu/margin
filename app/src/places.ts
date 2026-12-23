// Where each app keeps its chats. The usual place first, then the app's own setting
// for a moved folder, then what the person told Margin.
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, normalize } from 'node:path'
import { APP_NAME, type AppId } from './model'

export type Place = { app: AppId; path: string; how: 'usual' | 'moved' | 'chosen'; found: boolean }
const APPS = Object.keys(APP_NAME) as AppId[]
const USUAL: Record<AppId, string> = { claude: '.claude', codex: '.codex', t3: '.t3', antigravity: '.gemini' }
/** The settings these apps have for keeping their folder somewhere else. */
const MOVED: Partial<Record<AppId, string>> = { claude: 'CLAUDE_CONFIG_DIR', codex: 'CODEX_HOME', t3: 'T3CODE_HOME' }
/** What is inside when it is the right folder. */
const INSIDE: Record<AppId, string[]> = {
  claude: ['projects'],
  codex: ['sessions'],
  t3: ['userdata/statev2.sqlite'],
  antigravity: ['antigravity/brain', 'antigravity-ide/brain', 'antigravity-cli/brain'],
}
const right = (app: AppId, p: string) => INSIDE[app].some(x => existsSync(join(p, x)))

export class Places {
  private chosen: Partial<Record<AppId, string>> = {}
  constructor(private home: string, private file = '', private env: Record<string, string | undefined> = {}) {
    try {
      const f = file && existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).folders : {}
      for (const a of APPS) if (typeof f?.[a] === 'string') this.chosen[a] = f[a]
    } catch {}
  }

  one(app: AppId): Place {
    const usual = join(this.home, USUAL[app])
    const env = this.env[MOVED[app] ?? '']
    const chosen = this.chosen[app]
    // Newer setups may keep Claude Code's folder under .config.
    const other = join(this.home, '.config', 'claude')
    const rest = app === 'claude' && !right(app, usual) && right(app, other) ? other : usual
    const [path, how]: [string, Place['how']] = chosen ? [chosen, 'chosen'] : env && right(app, env) ? [normalize(env), 'moved'] : [rest, 'usual']
    return { app, path, how, found: right(app, path) }
  }
  root = (app: AppId) => this.one(app).path
  list = () => APPS.map(a => this.one(a))

  /** Takes a pasted folder. One too high or too low is fine. An empty one goes back to the usual place. */
  choose(app: AppId, typed: string) {
    if (!APPS.includes(app)) throw new Error('Unknown app')
    const p = typed.trim().replace(/^"(.*)"$/, '$1')
    if (!p) delete this.chosen[app]
    else {
      if (!isAbsolute(p)) throw new Error('Paste the whole path, starting with the drive, like D:\\Apps\\' + USUAL[app])
      const hit = [p, join(p, USUAL[app]), dirname(p), dirname(dirname(p))].find(x => right(app, x))
      if (!hit) throw new Error(existsSync(p) ? `There are no ${APP_NAME[app]} chats in that folder. Look for the one with "${INSIDE[app][0]!.split('/')[0]}" inside it.` : 'That folder does not exist.')
      this.chosen[app] = normalize(hit)
    }
    if (!this.file) return
    writeFileSync(this.file + '.tmp', JSON.stringify({ folders: this.chosen }))
    renameSync(this.file + '.tmp', this.file)
  }
}
