/** Tabulates what agree-crowd.ts printed. Usage: agree-crowd-table.mjs <results.jsonl> */
import fs from 'node:fs'
const r = fs.readFileSync(process.argv[2], 'utf8').trim().split('\n').map(JSON.parse), seen = new Set()
for (const x of r.sort((a, b) => (a.body < b.body ? -1 : a.body > b.body ? 1 : a.n - b.n || a.foodRate - b.foodRate))) {
  const k = `${x.body} ${x.n} ${x.foodRate}`
  if (seen.has(k)) continue
  seen.add(k)
  const q = r.filter(y => `${y.body} ${y.n} ${y.foodRate}` === k), m = f => q.reduce((s, y) => s + y[f], 0) / q.length
  console.log(x.body.padEnd(5), 'creatures', String(x.n).padEnd(3), 'food/s', String(x.foodRate).padEnd(4), 'live', m('live').toFixed(3), 'fast', m('fast').toFixed(3), 'ratio', (m('fast') / m('live')).toFixed(2), ' food lying about: live', m('liveFood').toFixed(0), 'fast', m('fastFood').toFixed(0))
}
