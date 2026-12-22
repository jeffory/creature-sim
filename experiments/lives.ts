/**
 * What happens to newborns with a given body, in water already full of bare ancestors? No mutation.
 * Usage: lives.ts '<settings as JSON>' [cells at birth]
 */
import { FastForward } from '../src/sim/fast.ts'
import { ancestor, type Gene } from '../src/sim/genome.ts'
import { Habitat, TANK } from '../src/sim/habitat.ts'
import { born } from '../src/sim/life.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'

await initPhysics()
const g = (o: Partial<Gene>): Gene => ({ parent: 0, dir: 1, size: [1, 1, 1], tissue: 'flesh', repeat: 1, mirror: false, shift: [0, 0], joint: null, ...o })
const BODIES: Record<string, Gene[]> = {
  bare: [], mouth: [g({ dir: 0, tissue: 'mouth' })], '2 tail': [g({ dir: 3, tissue: 'flagellum', repeat: 2 })],
  '8 cells': [g({ dir: 0, tissue: 'mouth' }), g({ dir: 3, tissue: 'flagellum', repeat: 2 }), g({ size: [2, 2, 1] })],
  '15 cells': [g({ dir: 0, tissue: 'mouth', size: [1, 2, 1] }), g({ dir: 3, tissue: 'flagellum', size: [2, 2, 1] }), g({ size: [2, 2, 2] })],
  '29 cells': [g({ dir: 0, tissue: 'mouth', size: [1, 2, 2] }), g({ dir: 3, tissue: 'flagellum', size: [2, 2, 2] }), g({ size: [4, 2, 2] })],
}
const HATCH = Number(process.argv[3] ?? 1)
const settings = JSON.parse(process.argv[2] ?? '{}'), cache = new AbilityCache(), rows: Record<string, object> = {}
for (const [name, genes] of Object.entries(BODIES)) {
  const h = new Habitat({ ...TANK, ...settings, mutation: 0 }, 50), f = new FastForward(h, cache)
  for (let t = 0; t < 600; t++) f.step()
  const all = []
  // A few at a time, so that they hardly change the water they live in.
  for (let batch = 0; batch < 20; batch++) {
    const mine = Array.from({ length: 6 }, (_, i) => born(1e6 + batch * 10 + i, { ...ancestor(), genes, hatch: HATCH }, 12, h.anywhere()))
    h.creatures.push(...mine)
    all.push(...mine)
    for (let t = 0; t < 80; t++) f.step()
  }
  for (let t = 0; t < 300; t++) f.step()
  const ages = all.reduce((s, c) => s + c.age, 0), adults = all.filter(c => c.adult)
  rows[name] = {
    'grew up': `${Math.round(100 * adults.length / all.length)}%`, 'cells reached': +(all.reduce((s, c) => s + c.form.cells, 0) / all.length).toFixed(1),
    lifespan: Math.round(ages / all.length), 'eats/s': +(all.reduce((s, c) => s + c.eaten, 0) / ages).toFixed(2), 'spends/s': +(all.reduce((s, c) => s + c.spent, 0) / ages).toFixed(2),
    young: +(all.reduce((s, c) => s + c.children, 0) / all.length).toFixed(2), speed: +cache.of({ ...ancestor(), genes }, all[0].body).speed.toFixed(2),
  }
}
console.log(process.argv[2]); console.table(rows)
