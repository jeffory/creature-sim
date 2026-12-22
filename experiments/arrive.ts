/**
 * Does the way newcomers arrive hold them back? Ten adults move into a copy of their own population, which they suit as well
 * as anyone, either bunched together or spread out as in the game. If arriving does no harm, their share stays the same on average.
 * arrive.ts <population.json from transplant.ts> <seconds> <repeats>
 */
import { readFileSync } from 'node:fs'
import { FastForward } from '../src/sim/fast.ts'
import { Rng } from '../src/sim/rng.ts'
import { packCreature, unpack } from '../src/sim/save.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'

await initPhysics()
const [file, seconds, repeats] = process.argv.slice(2), saved = JSON.parse(readFileSync(file, 'utf8')), cache = new AbilityCache()
for (const how of ['bunched', 'spread']) for (let k = 0; k < Number(repeats); k++) {
  const h = unpack(saved), rng = new Rng(100 + k)
  for (let i = 0; i < k; i++) h.rng.next()
  const adults = h.creatures.filter(c => c.adult)
  if (adults.length < 10) continue
  const party = Array.from({ length: 10 }, () => adults.splice(rng.int(adults.length), 1)[0])
  h.creatures = h.creatures.filter(c => !party.includes(c))
  const came = h.welcome(party.map(packCreature))
  if (how === 'bunched') { const at = [...came[0].pos]; for (const c of came) { c.pos = at.map(v => v + rng.range(-3, 3)) as typeof c.pos; h.keepInside(c.pos) } }
  h.creatures.push(...came)
  const start = 10 / h.creatures.length, f = new FastForward(h, cache)
  for (let t = 0; t < Number(seconds); t++) f.step()
  console.log(JSON.stringify({ water: file.replace(/.*\/|-.*/g, ''), file, how, start, share: h.creatures.filter(c => c.line).length / Math.max(1, h.creatures.length) }))
}
