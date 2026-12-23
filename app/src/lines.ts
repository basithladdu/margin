// Remembers where the messages are inside each chat file.
//
// A chat file can be hundreds of megabytes, and nearly all of it is what tools
// printed. This reads a file once, in pieces, and keeps only the positions of
// the lines that hold a message. After that Margin reads those lines alone, and
// when a chat grows it reads only the new end. No chat text is kept on disk.
import { open, type FileHandle } from 'node:fs/promises'

/** done: how far the file has been read. check: the bytes just before that, to notice a rewritten file. */
export type Spot = { done: number; check: string; at: number[] }
export type Spots = Record<string, Spot>
export type Rule = { keep: (line: Buffer) => boolean; has: (row: any) => boolean }

const PIECE = 4 * 1024 * 1024
const NEAR = 48 * 1024
const CHECK = 48

async function bytes(h: FileHandle, at: number, n: number): Promise<Buffer> {
  const b = Buffer.allocUnsafe(n)
  let got = 0
  while (got < n) {
    const { bytesRead } = await h.read(b, got, n - got, at + got)
    if (!bytesRead) break
    got += bytesRead
  }
  return b.subarray(0, got)
}
const mark = async (h: FileHandle, done: number) => (done ? (await bytes(h, Math.max(0, done - CHECK), Math.min(CHECK, done))).toString('base64') : '')
const parse = (b: Buffer): any => {
  try {
    return JSON.parse(b.toString('utf8'))
  } catch {
    return undefined
  }
}

export class Lines {
  changed = false
  private busy = new Map<string, Promise<any[]>>()
  constructor(public spots: Spots = {}) {}

  /** Every message line of a file, parsed, oldest first. With `only`, just the lines that pass it. */
  read(path: string, rule: Rule, only?: (line: Buffer) => boolean): Promise<any[]> {
    // One reader per file at a time, so two never extend the same positions.
    const run = (this.busy.get(path) ?? Promise.resolve([])).catch(() => []).then(() => this.go(path, rule, only))
    this.busy.set(path, run)
    const clear = () => {
      if (this.busy.get(path) === run) this.busy.delete(path)
    }
    run.then(clear, clear)
    return run
  }

  private async go(path: string, rule: Rule, only?: (line: Buffer) => boolean): Promise<any[]> {
    const h = await open(path, 'r')
    try {
      const { size } = await h.stat()
      let spot = this.spots[path]
      if (!spot || spot.done > size || spot.check !== (await mark(h, spot.done))) spot = { done: 0, check: '', at: [] }
      const from = spot.done
      if (size > spot.done) await this.extend(h, size, spot, rule)
      if (spot.done !== from || !this.spots[path]) {
        spot.check = await mark(h, spot.done)
        this.spots[path] = spot
        this.changed = true
      }
      return await this.pick(h, size, spot, rule, only)
    } finally {
      await h.close()
    }
  }

  private async extend(h: FileHandle, size: number, spot: Spot, rule: Rule) {
    let want = PIECE
    while (spot.done < size) {
      const b = await bytes(h, spot.done, Math.min(want, size - spot.done))
      const end = b.lastIndexOf(10)
      if (end < 0) {
        if (b.length >= size - spot.done) return // the last line is still being written
        want *= 2
        continue
      }
      for (let i = 0; i <= end; ) {
        const n = b.indexOf(10, i)
        const line = b.subarray(i, n)
        if (line.length > 2 && rule.keep(line) && rule.has(parse(line))) spot.at.push(spot.done + i, line.length)
        i = n + 1
      }
      spot.done += end + 1
      want = PIECE
      await new Promise(r => setImmediate(r)) // let the window's own requests in between
    }
  }

  private async pick(h: FileHandle, size: number, spot: Spot, rule: Rule, only?: (line: Buffer) => boolean) {
    const out: any[] = []
    const { at } = spot
    for (let i = 0; i < at.length; ) {
      // Lines close together are read in one go.
      let j = i
      while (j + 2 < at.length && at[j + 2]! - (at[j]! + at[j + 1]!) < NEAR && at[j + 2]! - at[i]! < PIECE) j += 2
      const b = await bytes(h, at[i]!, at[j]! + at[j + 1]! - at[i]!)
      for (let k = i; k <= j; k += 2) {
        const line = b.subarray(at[k]! - at[i]!, at[k]! - at[i]! + at[k + 1]!)
        if (only && !only(line)) continue
        const row = parse(line)
        if (row) out.push(row)
      }
      i = j + 2
    }
    // A finished last line that has no line break yet.
    if (size > spot.done && size - spot.done < PIECE) {
      const line = await bytes(h, spot.done, size - spot.done)
      const row = !only || only(line) ? parse(line) : undefined
      if (row && rule.has(row)) out.push(row)
    }
    return out
  }

  forget(keep: Set<string>) {
    for (const p of Object.keys(this.spots)) if (!keep.has(p)) delete this.spots[p], (this.changed = true)
  }
}
