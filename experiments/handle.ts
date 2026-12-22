/**
 * Can a player's hand change a population? Regular touches, in fast-forward so that it can be repeated.
 * handle.ts <none|pet|favour|bully> <scenario> <seed> <seconds> [touches a second] [one|near]
 * `pet` and `bully` touch anyone; `favour` pets the boldest of ten.
 * With `near`, as in the game, each touch reaches everyone near the creature it lands on.
 */
import { FastForward } from '../src/sim/fast.ts'
import { bully, nearby, pet } from '../src/sim/handling.ts'
import { Habitat } from '../src/sim/habitat.ts'
import { Rng } from '../src/sim/rng.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'
import { paramsOf, SCENARIOS } from '../src/view/scenarios.ts'

await initPhysics()
const [arm, scenario, seed, seconds, touches = '1', reach = 'near'] = process.argv.slice(2)
const h = new Habitat(paramsOf(SCENARIOS.find(s => s.id === scenario)!, Number(seed)), Number(seed)), f = new FastForward(h, new AbilityCache()), rng = new Rng(Number(seed) + 9e5)
let felt = 0, flee = 0, mood = 0, n = 0, samples = 0
for (let t = 0; t < Number(seconds); t++) {
  f.step()
  if (!h.creatures.length) break
  if (arm !== 'none') for (let k = rng.poisson(Number(touches)); k > 0; k--) {
    const near = Array.from({ length: arm === 'favour' ? 10 : 1 }, () => rng.pick(h.creatures))
    const c = near.reduce((a, b) => b.genome.instincts.flee < a.genome.instincts.flee ? b : a)
    for (const o of reach === 'near' ? nearby(h, c) : [c]) { felt++; if (arm === 'bully') bully(o, rng); else pet(o) }
  }
  if (t >= Number(seconds) * 0.75) {
    samples++; n += h.creatures.length
    flee += h.creatures.reduce((s, c) => s + c.genome.instincts.flee, 0) / h.creatures.length
    mood += h.creatures.reduce((s, c) => s + c.mood, 0) / h.creatures.length
  }
}
console.log(JSON.stringify({ arm, scenario, seed: Number(seed), touches: Number(touches), reach, felt: felt / h.time, alive: h.creatures.length > 0, flee: flee / samples, mood: mood / samples, n: n / samples }))
