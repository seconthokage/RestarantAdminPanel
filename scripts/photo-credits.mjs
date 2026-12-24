// npm run credits -> public/photo-credits.html from docs/PHOTOS.md (author, licence and source of every shipped photo).
import { readFileSync, writeFileSync } from 'node:fs'
const md = readFileSync(new URL('../docs/PHOTOS.md', import.meta.url), 'utf8')
const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const link = (u) => (/^https:\/\//.test(u) ? `<a href="${esc(u)}" rel="noopener noreferrer">manba</a>` : esc(u))
const rows = []
for (const line of md.split(/\r?\n/)) {
  const table = line.match(/^\| (dishes|covers)\/(\S+) \| (.*?) \| (.*?) \| (\S+) \|$/)
  if (table) { rows.push([`${table[1]}/${table[2]}`, table[3], table[4], table[5]]); continue }
  const item = line.match(/^- (.+?): (https:\/\/\S+)$/)
  if (item) rows.push([item[1], '-', 'CC0', item[2]])
}
if (rows.length < 40) throw new Error(`only ${rows.length} photos parsed from docs/PHOTOS.md`)
const body = rows.map(([f, a, l, u]) => `<tr><td>${esc(f)}</td><td>${esc(a)}</td><td>${esc(l)}</td><td>${link(u)}</td></tr>`).join('\n')
writeFileSync(new URL('../public/photo-credits.html', import.meta.url), `<!DOCTYPE html>
<html lang="uz"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Foto mualliflari · NEXORA</title>
<style>body{margin:0;background:#1a1410;color:#f3e9dc;font:15px/1.5 system-ui,sans-serif}main{max-width:960px;margin:auto;padding:32px 16px}h1{font-family:Georgia,serif;font-weight:500}p{color:#c9b8a4}table{width:100%;border-collapse:collapse}td,th{padding:8px;border-bottom:1px solid #3a2d24;text-align:left;vertical-align:top}th{color:#c9b8a4;font-weight:500}a{color:#f2b544}</style></head>
<body><main><h1>Foto mualliflari</h1><p>Saytdagi taom fotolari Wikimedia Commons va boshqa erkin manbalardan olingan, qirqilgan va webp formatiga oʻgirilgan. CC BY-SA asosidagi nusxalar shu litsenziyada tarqatiladi.</p>
<table><thead><tr><th>Fayl</th><th>Muallif</th><th>Litsenziya</th><th>Manba</th></tr></thead><tbody>
${body}
</tbody></table><p><a href="/">← Bosh sahifa</a></p></main></body></html>
`)
console.log(`${rows.length} photos`)
