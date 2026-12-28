/**
 * How many species does the page name in a habitat, and do they last? Prints the living and all ever named, and how long
 * the ones that died lasted. Usage: named.ts <scenario> <seed> <seconds> ['<settings to change, as JSON>']
 */
import { FastForward } from '../src/sim/fast.ts'
import { Habitat } from '../src/sim/habitat.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'
import { Families } from '../src/view/families.ts'
import { paramsOf, SCENARIOS } from '../src/view/scenarios.ts'

await initPhysics()
const id = process.argv[2], [seed, seconds] = process.argv.slice(3, 5).map(Number), more = JSON.parse(process.argv[5] ?? '{}')
const h = new Habitat({ ...paramsOf(SCENARIOS.find(s => s.id === id)!, seed), ...more }, seed), f = new FastForward(h, new AbilityCache()), families = new Families(String(seed))
let spent = 0, news = 0
for (let t = 0; t < seconds; t++) {
  f.step()
  const from = performance.now()
  families.observe(h)
  if (t % 5 === 0) news += families.look(h).length
  spent += performance.now() - from
}
const all = families.list(h), living = all.filter(k => k.alive)
console.log(JSON.stringify({
  id, seed, seconds, alive: h.creatures.length, living: living.length, named: all.length, news, ms: +(spent / seconds).toFixed(3), kept: families.save(h).nodes.length,
  lasted: all.filter(k => k.gone !== undefined).map(k => Math.round(k.gone! - k.at)),
  ways: living.map(k => `${k.alive} ${k.living} ${k.cells.toFixed(0)}`),
}))
