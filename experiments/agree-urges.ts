/**
 * Do both speeds agree on creatures with a second urge besides food? Alike creatures with a steady supply, unable
 * to breed or die. Prints energy found per second each.
 * Usage: agree-urges.ts <seed> <body> <creatures> <food per second> <strength of the pull to light>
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
const BODIES: Record<string, Gene[]> = { bare: [], tail: [gene({ tissue: 'flagellum', size: [2, 1, 1] })], slow: [gene({ size: [3, 2, 2] })] }
const [seed, body, n, foodRate] = [Number(process.argv[2]), process.argv[3], Number(process.argv[4]), Number(process.argv[5])], light = Number(process.argv[6]), a = ancestor(), out: Record<string, number> = {}
for (const live of [true, false]) {
  const h = new Habitat({ ...TANK, founders: 0, foodRate }, seed)
  h.rules = { ...h.rules, mortal: false, fertile: false }
  for (let i = 0; i < n; i++) {
    const c = born(i + 1, { ...a, genes: BODIES[body], instincts: { ...a.instincts, comfort: 0, light } }, 10, h.anywhere())
    while (!c.adult) c.growCell()
    h.creatures.push(c)
  }
  const l = live ? new Live(h) : null, f = new FastForward(h, new AbilityCache())
  const run = (seconds: number) => { let food = 0; for (let t = 0; t < seconds; t++) { for (const c of h.creatures) c.energy = 8; if (l) l.run(1); else f.step(); food += h.food.length } return food / seconds }
  run(60)
  const start = h.creatures.reduce((s, c) => s + c.eaten, 0), food = run(120)
  l?.dispose()
  out[live ? 'live' : 'fast'] = (h.creatures.reduce((s, c) => s + c.eaten, 0) - start) / 120 / n
  out[live ? 'liveFood' : 'fastFood'] = food
}
console.log(JSON.stringify({ body, n, foodRate, light, seed, ...out }))
