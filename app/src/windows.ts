// The parts that talk to Windows: the app window, opening a chat in its own app,
// the quick-capture shortcut, and the Start menu.
import { dlopen, FFIType, ptr, toArrayBuffer } from 'bun:ffi'
import { existsSync, mkdirSync, rmSync } from 'node:fs'
import { copyFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, isAbsolute, join, resolve } from 'node:path'
import type { AppId } from './model'

const run = (argv: string[], cwd?: string, env: Record<string, string> = {}) => Bun.spawn(argv, { cwd, env: { ...process.env, ...env }, stdin: 'ignore', stdout: 'ignore', stderr: 'ignore', windowsHide: true })
/** Windows' own programs by full path. A bare name is looked for in the current folder
 *  first, and that can be a project someone else wrote. */
const sys = (exe: string) => join(process.env.SystemRoot ?? 'C:/Windows', 'System32', exe)
/** Through "start", because a program Margin starts itself is closed when Margin closes. */
const detached = (title: string, ...argv: string[]) => [sys('cmd.exe'), '/c', 'start', title, ...argv]
const isWin = process.platform === 'win32'

export function openWindow(url: string) {
  if (!isWin) return run([process.platform === 'darwin' ? 'open' : 'xdg-open', url])
  const roots = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA].filter(Boolean) as string[]
  const exe = ['Microsoft/Edge/Application/msedge.exe', 'Google/Chrome/Application/chrome.exe'].flatMap(p => roots.map(r => join(r, p))).find(p => existsSync(p))
  return run(exe ? detached('Margin notebook', exe, `--app=${url}`, '--window-size=1280,820') : [sys('rundll32.exe'), 'url.dll,FileProtocolHandler', url])
}

/** Claude Code from the folders in PATH only, never from the chat's own project folder. */
function claudePath(): string {
  const PATH = (process.env.PATH ?? '').split(';').filter(p => isAbsolute(p)).join(';')
  // PATH can be older than the last install, so look where the installers put it as well.
  const usual = [join(homedir(), '.local/bin/claude.exe'), join(process.env.APPDATA ?? homedir(), 'npm/claude.cmd')]
  const exe = Bun.which('claude', { PATH, cwd: join(sys(''), '..') }) ?? usual.find(p => existsSync(p))
  if (!exe || !isAbsolute(exe)) throw new Error('Claude Code was not found. Install it, then restart Margin.')
  return exe
}

/** What to run to show a chat in its own app. Only Codex and Claude Code can open one exact chat. */
export function openCommand(app: AppId, id: string, claude = claudePath): string[] {
  if (!/^[\w-]{8,80}$/.test(id)) throw new Error('Unknown chat')
  const link = (u: string) => [sys('rundll32.exe'), 'url.dll,FileProtocolHandler', u]
  if (app === 'codex') return link(`codex://threads/${id}`)
  if (app === 'claude') return detached('Claude Code', sys('cmd.exe'), '/k', claude(), '--resume', id)
  return link(app === 't3' ? 't3code://' : 'antigravity://')
}
/** `env` tells Claude Code where its folder is, when the person moved it. */
export function openChat(app: AppId, id: string, cwd: string, env: Record<string, string> = {}) {
  if (!isWin) throw new Error('Opening a chat from Margin works on Windows only for now')
  // Claude Code only continues a chat from the folder it was made in.
  if (app === 'claude' && cwd && !existsSync(cwd)) throw new Error(`This chat belongs to ${cwd}, which is not there any more. Put that folder back to continue it. You can still read it here.`)
  run(openCommand(app, id), app === 'claude' && cwd ? cwd : undefined, app === 'claude' ? env : {})
}

/** One shortcut that works in any app: keep the text that was just copied. Another
 *  program may own the first choice, so this takes the first one that is free. */
export function onShortcut(copied: (text: string) => void): { name: string; stop: () => void } {
  if (!isWin) return { name: '', stop() {} }
  const u = dlopen('user32.dll', {
    RegisterHotKey: { args: [FFIType.ptr, FFIType.i32, FFIType.u32, FFIType.u32], returns: FFIType.i32 },
    UnregisterHotKey: { args: [FFIType.ptr, FFIType.i32], returns: FFIType.i32 },
    PeekMessageW: { args: [FFIType.ptr, FFIType.ptr, FFIType.u32, FFIType.u32, FFIType.u32], returns: FFIType.i32 },
    OpenClipboard: { args: [FFIType.ptr], returns: FFIType.i32 },
    CloseClipboard: { args: [], returns: FFIType.i32 },
    GetClipboardData: { args: [FFIType.u32], returns: FFIType.ptr },
    MessageBeep: { args: [FFIType.u32], returns: FFIType.i32 },
  }).symbols
  const k = dlopen('kernel32.dll', {
    GlobalLock: { args: [FFIType.ptr], returns: FFIType.ptr },
    GlobalUnlock: { args: [FFIType.ptr], returns: FFIType.i32 },
    GlobalSize: { args: [FFIType.ptr], returns: FFIType.u64 },
  }).symbols
  const HOTKEY = 0x0312, UNICODE = 13
  const letter = [...'HMK'].find(c => u.RegisterHotKey(null, 1, 0x4000 | 2 | 1, c.charCodeAt(0)))
  if (!letter) return { name: '', stop() {} }
  const clipboard = () => {
    if (!u.OpenClipboard(null)) return ''
    try {
      const h = u.GetClipboardData(UNICODE)
      const p = h && k.GlobalLock(h)
      if (!p) return ''
      const n = Math.min(Number(k.GlobalSize(h)), 200000)
      const s = Buffer.from(toArrayBuffer(p, 0, n).slice(0)).toString('utf16le')
      k.GlobalUnlock(h)
      return s.slice(0, s.indexOf('\0') < 0 ? undefined : s.indexOf('\0'))
    } finally {
      u.CloseClipboard()
    }
  }
  const msg = new Uint8Array(48)
  const t = setInterval(() => {
    while (u.PeekMessageW(ptr(msg), null, HOTKEY, HOTKEY, 1)) {
      u.MessageBeep(0x40)
      copied(clipboard())
    }
  }, 120)
  return { name: `Ctrl+Alt+${letter}`, stop: () => (clearInterval(t), u.UnregisterHotKey(null, 1)) }
}

export function alertBox(text: string) {
  if (!isWin) return
  const w = (s: string) => ptr(Buffer.from(s + '\0', 'utf16le'))
  dlopen('user32.dll', { MessageBoxW: { args: [FFIType.ptr, FFIType.ptr, FFIType.ptr, FFIType.u32], returns: FFIType.i32 } }).symbols.MessageBoxW(null, w(text), w('Margin'), 0x40000)
}

const places = () => {
  const home = process.env.MARGIN_HOME || homedir()
  return { exe: join(home, '.margin/app/Margin.exe'), link: join(process.env.MARGIN_START_MENU || join(process.env.APPDATA ?? home, 'Microsoft/Windows/Start Menu/Programs'), 'Margin.lnk') }
}
/** True when there is nothing to put in place: run from source, or already the installed copy. */
export const installed = () => !isWin || /^bun(\.exe)?$/i.test(basename(process.execPath)) || resolve(process.execPath).toLowerCase() === resolve(places().exe).toLowerCase()
export async function install() {
  const { exe, link } = places()
  mkdirSync(join(exe, '..'), { recursive: true })
  await copyFile(process.execPath, exe)
  const r = Bun.spawn([sys('WindowsPowerShell/v1.0/powershell.exe'), '-NoProfile', '-Command', '$s=(New-Object -ComObject WScript.Shell).CreateShortcut($env:MARGIN_LNK);$s.TargetPath=$env:MARGIN_EXE;$s.Description="Highlights and notes from your AI chats";$s.Save()'], { env: { ...process.env, MARGIN_LNK: link, MARGIN_EXE: exe }, stdin: 'ignore', stdout: 'ignore', stderr: 'pipe', windowsHide: true })
  if (await r.exited) throw new Error((await new Response(r.stderr).text()).slice(0, 200))
}
/** Takes the app away and keeps the notebook. A running exe cannot delete itself, so say where it is. */
export function uninstall() {
  const { exe, link } = places()
  rmSync(link, { force: true })
  try {
    rmSync(exe, { force: true })
    return ''
  } catch {
    return exe
  }
}
