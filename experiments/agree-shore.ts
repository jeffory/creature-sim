/**
 * Do both speeds agree on a shore? A population lives 1,000 s in fast-forward, then under two minutes in each speed,
 * of which the last 80 s count. Prints creatures and how many of them are ashore, food eaten in the water and on land,
 * births and deaths by cause. Usage: agree-shore.ts <seed> <scenario> ['<settings to change, as JSON>']
 */
import { FastForward } from '../src/sim/fast.ts'
import { Habitat } from '../src/sim/habitat.ts'
import { Live } from '../src/sim/live.ts'
import { pack, unpack } from '../src/sim/save.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'
import { paramsOf, SCENARIOS } from '../src/view/scenarios.ts'

await initPhysics()
const seed = Number(process.argv[2]), id = process.argv[3], more = JSON.parse(process.argv[4] ?? '{}'), cache = new AbilityCache()
const h = new Habitat({ ...paramsOf(SCENARIOS.find(s => s.id === id)!, seed), ...more }, seed), f = new FastForward(h, cache)
for (let t = 0; t < 1000; t++) f.step()
const saved = pack(h), SKIP = 30, COUNT = 80
for (const mode of ['live', 'fast']) {
  const x = unpack(saved), l = mode === 'live' ? new Live(x, cache) : null, g = new FastForward(x, cache), began = performance.now()
  const o = { n: 0, ashore: 0, wetFood: 0, dryFood: 0, lyingWet: 0, lyingDry: 0 }
  let births = 0, deaths = { ...x.deaths }
  for (let t = 0; t < SKIP + COUNT; t++) {
    if (t === SKIP) { births = x.births; deaths = { ...x.deaths } }
    const were = [...x.food, ...x.plants], dry = new Map(were.map(p => [p, x.ashore('pos' in p ? p.pos : p)]))
    if (l) l.run(1); else g.step()
    if (t < SKIP) continue
    const now = new Set<unknown>([...x.food, ...x.plants])
    for (const p of were) if (!now.has(p)) { const e = 'pos' in p ? 5 + p.tough : 5; if (dry.get(p)) o.dryFood += e; else o.wetFood += e }
    o.n += x.creatures.length / COUNT; o.ashore += x.creatures.filter(c => x.ashore(c.pos)).length / COUNT
    for (const p of x.food) if (x.ashore(p)) o.lyingDry += 1 / COUNT; else o.lyingWet += 1 / COUNT
  }
  const died = Object.fromEntries(Object.entries(x.deaths).map(([k, v]) => [k, v - deaths[k as keyof typeof deaths]]).filter(([, v]) => v))
  console.log(JSON.stringify({ id, seed, mode, ...Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v)])), births: x.births - births, died, s: Math.round((performance.now() - began) / 1000) }))
  l?.dispose()
}
