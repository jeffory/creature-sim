/**
 * Do both speeds agree on an evolved population that goes on breeding? It lives 1,500 s in fast-forward, then three
 * minutes in each speed, of which the last 100 s count. Prints energy eaten as drifting food and as plants, how much of
 * each was left lying or standing (summed over the seconds), creatures (likewise) and births.
 * Usage: agree-evolved.ts <seed> <scenario> ['<settings to change, as JSON>']
 */
import { Habitat } from '../src/sim/habitat.ts'
import { Live } from '../src/sim/live.ts'
import { FastForward } from '../src/sim/fast.ts'
import { plantEnergy } from '../src/sim/plants.ts'
import { pack, unpack } from '../src/sim/save.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'
import { paramsOf, SCENARIOS } from '../src/view/scenarios.ts'
await initPhysics()
const seed = Number(process.argv[2]), id = process.argv[3], more = JSON.parse(process.argv[4] ?? '{}'), cache = new AbilityCache()
const h = new Habitat({ ...paramsOf(SCENARIOS.find(s => s.id === id)!, seed), ...more }, seed), f = new FastForward(h, cache)
for (let t = 0; t < 1500; t++) f.step()
const saved = pack(h)
for (const mode of ['live', 'fast']) {
  const x = unpack(saved), l = mode === 'live' ? new Live(x, cache) : null, g = new FastForward(x, cache)
  const o = { crumbs: 0, plants: 0, lying: 0, standing: 0, n: 0, births: 0 }
  let b = 0
  for (let t = 0; t < 180; t++) {
    const e = x.eaten, was = [...x.plants]
    if (l) l.run(1); else g.step()
    if (t === 79) b = x.births
    if (t < 80) continue
    const now = new Set(x.plants)
    o.crumbs += (x.eaten - e) * 5; o.lying += x.food.length; o.n += x.creatures.length; o.standing += x.plants.length
    for (const p of was) if (!now.has(p)) o.plants += plantEnergy(p.tough)
  }
  o.births = x.births - b
  console.log(JSON.stringify({ id: id + ((process.argv[4] ?? '{}') === '{}' ? '' : process.argv[4]), seed, mode, ...o })); l?.dispose()
}
