/**
 * Do both speeds agree on what a body gains by chasing darters? Twelve alike share water with a steady supply, unable
 * to breed or die. Prints energy found per second each, live against fast. Usage: agree-darters.ts <seed> <body> <darters>
 */
import { FastForward } from '../src/sim/fast.ts'
import { ancestor, type Gene } from '../src/sim/genome.ts'
import { Habitat, TANK } from '../src/sim/habitat.ts'
import { born } from '../src/sim/life.ts'
import { Live } from '../src/sim/live.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'

await initPhysics()
const gene = (g: Partial<Gene>): Gene => ({ parent: 0, dir: 1, size: [1, 1, 1], tissue: 'flesh', repeat: 1, mirror: false, shift: [0, 0], joint: null, ...g })
const BODIES: Record<string, Gene[]> = {
  bare: [], tail1: [gene({ tissue: 'flagellum' })], tail2: [gene({ tissue: 'flagellum', size: [2, 1, 1] })],
  leafy: [gene({ tissue: 'leaf', size: [2, 1, 2] })], jaws: [gene({ dir: 0, tissue: 'mouth' }), gene({ tissue: 'flagellum' })],
}
const seed = Number(process.argv[2]), body = process.argv[3], darters = Number(process.argv[4]), out: Record<string, number> = {}
for (const live of [true, false]) {
  const h = new Habitat({ ...TANK, founders: 0, foodRate: 4, darters }, seed)
  h.rules = { ...h.rules, mortal: false, fertile: false }
  for (let i = 0; i < 12; i++) {
    const c = born(i + 1, { ...ancestor(), genes: BODIES[body] }, 10, h.anywhere())
    while (!c.adult) c.growCell()
    h.creatures.push(c)
  }
  for (let t = 0; t < 40; t++) { h.addFood(1); h.scatter(1, []) }
  const l = live ? new Live(h) : null, f = new FastForward(h, new AbilityCache())
  const start = h.creatures.reduce((s, c) => s + c.eaten, 0)
  for (let t = 0; t < 200; t++) { for (const c of h.creatures) c.energy = 8; if (l) l.run(1); else f.step() }
  l?.dispose()
  out[live ? 'live' : 'fast'] = (h.creatures.reduce((s, c) => s + c.eaten, 0) - start) / 200 / 12
  out[live ? 'liveCaught' : 'fastCaught'] = h.caught
}
console.log(JSON.stringify({ body, darters, seed, ...out }))
