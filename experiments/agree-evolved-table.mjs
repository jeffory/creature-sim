/** Fast-forward as a share of live, from what agree-evolved.ts printed. Usage: agree-evolved-table.mjs <results.jsonl> */
import fs from 'node:fs'
const r = fs.readFileSync(process.argv[2], 'utf8').trim().split('\n').map(JSON.parse), K = ['crumbs', 'plants', 'lying', 'standing', 'n', 'births']
for (const id of new Set(r.map(x => x.id))) { console.log(id.padEnd(24), K.map(k => k.padStart(9)).join('')); const s = m => K.map(k => r.filter(x => x.id === id && x.mode === m).reduce((a, x) => a + x[k], 0)), L = s('live')
  for (const m of new Set(r.map(x => x.mode))) if (m !== 'live') console.log('  ' + m.padEnd(22), s(m).map((v, i) => (v / L[i]).toFixed(2).padStart(9)).join('')) }
