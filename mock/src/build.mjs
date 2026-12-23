// bun mock/src/build.mjs <font.woff2> -> mock/notebook.html (one file, no network)
import fs from 'node:fs'
const d=import.meta.dir
const r=await Bun.build({entrypoints:[d+'/mock.ts'],minify:true,target:'browser'});if(!r.success)throw r.logs
const js=(await r.outputs[0].text()).replaceAll('</script','<\\/script')
const f=fs.readFileSync(process.argv[2]).toString('base64')
const css=`@font-face{font-family:Hyper;font-weight:200 800;src:url(data:font/woff2;base64,${f}) format("woff2")}`
fs.writeFileSync(d+'/../notebook.html',fs.readFileSync(d+'/index.src.html','utf8').replace('/*FONT*/',()=>css).replace('/*JS*/',()=>js))
