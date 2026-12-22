/**
 * Which body wins without mutation? Half the founders are the bare ancestor and half a given body.
 * Usage: duel.ts '<settings as JSON>'. Prints the challenger's share after 1,000 seconds, for a set of bodies.
 */
import { FastForward } from '../src/sim/fast.ts'
import { ancestor, type Gene } from '../src/sim/genome.ts'
import { Habitat, TANK } from '../src/sim/habitat.ts'
import { born } from '../src/sim/life.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'

await initPhysics()
const g = (o: Partial<Gene>): Gene => ({ parent: 0, dir: 1, size: [1, 1, 1], tissue: 'flesh', repeat: 1, mirror: false, shift: [0, 0], joint: null, ...o })
const mouth = g({ dir: 0, tissue: 'mouth' }), tail = g({ dir: 3, tissue: 'flagellum', repeat: 2 })
export const BODIES: Record<string, Gene[]> = {
  mouth: [mouth], tail: [tail], 'mouth+tail': [mouth, tail],
  '4 flesh': [g({ size: [4, 1, 1] })],
  'mouth+tail+4 flesh': [mouth, tail, g({ size: [2, 2, 1] })],
  '2 mouths+4 tail+8 flesh': [g({ dir: 0, tissue: 'mouth', size: [1, 2, 1] }), g({ dir: 3, tissue: 'flagellum', size: [2, 2, 1] }), g({ size: [2, 2, 2] })],
  '4 mouths+8 tail+16 flesh': [g({ dir: 0, tissue: 'mouth', size: [1, 2, 2] }), g({ dir: 3, tissue: 'flagellum', size: [2, 2, 2] }), g({ size: [4, 2, 2] })],
}
const settings = JSON.parse(process.argv[2] ?? '{}'), cache = new AbilityCache(), line: string[] = []
for (const [name, genes] of Object.entries(BODIES)) {
  let share = 0, plants = 0, alive = 0
  for (let r = 0; r < 4; r++) {
    const h = new Habitat({ ...TANK, ...settings, mutation: 0, founders: 40 }, 50 + r), f = new FastForward(h, cache)
    for (let i = 0; i < 40; i++) h.creatures.push(born(10_000 + i, { ...ancestor(), genes }, 12, h.anywhere()))
    for (let t = 0; t < 1000 && h.creatures.length; t++) f.step()
    share += h.creatures.filter(c => c.body.cells.length > 1).length / Math.max(1, h.creatures.length) / 4
    plants += h.plants.length / 4; alive += h.creatures.length / 4
  }
  line.push(`${name} ${(100 * share).toFixed(0)}% (${alive.toFixed(0)} alive${settings.plants ? `, ${plants.toFixed(0)} plants` : ''})`)
}
console.log(process.argv[2], '\n  ' + line.join('\n  '))
