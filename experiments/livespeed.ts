/** Live speed with 50 creatures of a given body. */
import { readFileSync } from 'node:fs'
import { ancestor, type Gene, mutate } from '../src/sim/genome.ts'
import { grow } from '../src/sim/growth.ts'
import { Habitat, TANK } from '../src/sim/habitat.ts'
import { Live } from '../src/sim/live.ts'
import { Rng } from '../src/sim/rng.ts'
import { initPhysics } from '../src/sim/swim.ts'
await initPhysics()
const rng = new Rng(5)
let big = ancestor()
while (grow(big).parts.length < 12) { big = ancestor(); for (let i = 0; i < 40; i++) big = mutate(big, rng, 1) }
const swimmer = JSON.parse(readFileSync(new URL('../test/fixtures/muscle-swimmer.json', import.meta.url), 'utf8')) as Gene[]
for (const [name, g] of [['single cell', ancestor()], ['muscle swimmer', { ...ancestor(), genes: swimmer }], ['12 parts', big]] as const) {
  const h = new Habitat({ ...TANK, founders: 50 }, 1, g)
  h.rules = { mortal: false, fertile: false }
  for (const c of h.creatures) while (!c.adult) c.growCell()
  const l = new Live(h), t = performance.now()
  l.run(10)
  console.log(`${name}: ${h.creatures.length} creatures, ${grow(g).parts.length} parts: ${(10000 / (performance.now() - t)).toFixed(1)}x real time`)
}
