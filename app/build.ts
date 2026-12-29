// bun build.ts          dist/index.html and dist/Margin.exe
// bun build.ts --page   the page only
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const at = (p: string) => join(import.meta.dir, p)
mkdirSync(at('dist'), { recursive: true })
const r = await Bun.build({ entrypoints: [at('ui/app.ts')], minify: true, target: 'browser' })
if (!r.success) throw new AggregateError(r.logs)
const js = (await r.outputs[0]!.text()).replaceAll('</script', '<\\/script').replaceAll('<!--', '<\\!--')
const b64 = (p: string) => readFileSync(at(p)).toString('base64')
const html = readFileSync(at('ui/index.html'), 'utf8')
  .replace('/*FONT*/', () => `@font-face{font-family:Hyper;font-weight:200 800;src:url(data:font/woff2;base64,${b64('ui/atkinson.woff2')}) format("woff2")}`)
  .replace('/*ICON*/', () => `data:image/png;base64,${b64('../site/public/favicon.png')}`)
  .replace('/*JS*/', () => js)
writeFileSync(at('dist/index.html'), html)
console.log('page', Math.round(html.length / 1024), 'KB')
// The page was 520 KB in 0.5.0. A sudden jump means a package pulled in something big.
if (html.length > 650 * 1024) throw new Error('The page grew past 650 KB. Find out what was added, or raise this limit on purpose.')
if (!process.argv.includes('--page')) {
  const flags = process.platform === 'win32' ? [`--windows-icon=${at('ui/margin.ico')}`, '--windows-title=Margin', '--windows-description=Highlights and notes from your AI chats'] : []
  const p = Bun.spawnSync(['bun', 'build', '--compile', '--minify', '--bytecode', '--format=esm', at('src/main.ts'), '--outfile', at('dist/Margin.exe'), ...flags], { stdout: 'inherit', stderr: 'inherit' })
  if (!p.success) process.exit(1)
  if (process.platform === 'win32') {
    // Bun leaves the exe a console program, which opens a black window beside Margin.
    const exe = readFileSync(at('dist/Margin.exe'))
    const sub = exe.readUInt32LE(0x3c) + 0x5c
    if (exe.readUInt16LE(sub) !== 2 && exe.readUInt16LE(sub) !== 3) throw new Error('Not the exe layout this expects')
    exe.writeUInt16LE(2, sub)
    writeFileSync(at('dist/Margin.exe'), exe)
  }
}
