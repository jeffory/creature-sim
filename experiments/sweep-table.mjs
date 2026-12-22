/** Summarises a sweep: medians over the surviving runs of each setting. */
import fs from 'node:fs'
const dir = process.argv[2], groups = {}
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.txt'))) {
  const label = f.replace(/-\d+\.json\.txt$/, ''), text = fs.readFileSync(`${dir}/${f}`, 'utf8').trim()
  try { (groups[label] ??= []).push(JSON.parse(text.split('\n').at(-1))) } catch { console.log(`${f} failed: ${text.slice(-300)}`) }
}
const med = xs => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : NaN }
console.table(Object.fromEntries(Object.entries(groups).map(([k, rs]) => {
  const ok = rs.filter(r => r.alive), m = key => med(ok.map(r => r[key]))
  return [k, { runs: rs.length, extinct: rs.length - ok.length, lowest: Math.min(...rs.map(r => r.lowest ?? 0)), pop: m('population'), cells: m('cells'), range: ok.length ? `${Math.min(...ok.map(r => r.cells))}-${Math.max(...ok.map(r => r.cells))}` : '', largest: m('largest'), variety: m('variety'), 'leaf/prey/drift': ok.length ? ['leaf', 'prey', 'drift'].map(k => med(ok.map(r => parseInt(r.living[k])))).join('/') : '', muscle: m('muscle'), mouths: m('mouths'), flagella: m('flagella'), flesh: m('flesh'), coat: m('coat') }]
})))
