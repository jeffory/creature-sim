/** How the newcomers' share changed, from what arrive.ts printed: 1 means it stayed the same. Usage: arrive-table.mjs <results.jsonl> */
import fs from 'node:fs'
const r = fs.readFileSync(process.argv[2], 'utf8').trim().split('\n').map(JSON.parse), sum = v => v.reduce((a, b) => a + b, 0)
for (const w of [...new Set(r.map(x => x.water)), '']) for (const how of ['bunched', 'spread']) {
  const q = r.filter(x => (!w || x.water === w) && x.how === how)
  // Runs of one population are alike, so the error is taken over populations.
  const each = [...new Set(q.map(x => x.file))].map(f => { const p = q.filter(x => x.file === f); return sum(p.map(x => x.share)) / sum(p.map(x => x.start)) }), m = sum(each) / each.length
  console.log((w || 'all').padEnd(7), how.padEnd(8), 'share kept', m.toFixed(2), '±', Math.sqrt(sum(each.map(x => (x - m) ** 2)) / (each.length - 1) / each.length).toFixed(2), 'over', each.length, 'populations')
}
