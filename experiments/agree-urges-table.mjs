/** Tabulates what agree-urges.ts printed. Usage: agree-urges-table.mjs <results.jsonl> */
import fs from 'node:fs'
const r = fs.readFileSync(process.argv[2], 'utf8').trim().split('\n').map(JSON.parse)
for (const body of [...new Set(r.map(x => x.body))].sort()) for (const light of [...new Set(r.map(x => x.light))].sort((a, b) => a - b)) {
  const q = r.filter(x => x.body === body && x.light === light), m = f => q.reduce((s, x) => s + x[f], 0) / q.length
  console.log(body.padEnd(5), 'pull to light', String(light).padEnd(4), 'live', m('live').toFixed(2), 'fast', m('fast').toFixed(2), 'ratio', (m('fast') / m('live')).toFixed(2))
}
