import type { Habitat } from '../sim/habitat.ts'
import type { Tissue } from '../sim/tissue.ts'
import { dwellers, livings } from './chronicle.ts'
import type { Kind } from './families.ts'

/** Something evolution can do, for the field guide. `hint` says where to look for it. */
export interface Discovery { id: string; group: 'Bodies' | 'Ways to live' | 'Populations'; name: string; hint: string; tissue?: Tissue; found: (h: Habitat, kinds: readonly Kind[]) => boolean }

/** The fewest creatures that make it more than a freak, and the fewest that count as a population. */
const SOME = 5, CROWD = 10
/** Share of a population that must carry a feature. Mutation alone gives a few of them nearly everything within a minute. */
const CAUGHT = 0.3
const carriers = (h: Habitat, t: Tissue) => h.creatures.reduce((n, c) => n + (c.body.cells.some(x => x.tissue === t) ? 1 : 0), 0)
const grows = (tissue: Tissue, name: string, hint: string): Discovery => ({ id: tissue, group: 'Bodies', name, hint, tissue, found: h => h.creatures.length >= CROWD && carriers(h, tissue) >= CAUGHT * h.creatures.length })
const cells = (h: Habitat) => h.creatures.reduce((s, c) => s + c.body.cells.length, 0) / Math.max(1, h.creatures.length)
const share = (h: Habitat, way: 'light' | 'prey') => { const n = livings(h), all = n.light + n.prey + n.food; return h.creatures.length >= CROWD && n[way] > 0.5 * all }
const thriving = (kinds: readonly Kind[]) => kinds.filter(k => k.alive >= SOME).length

export const DISCOVERIES: readonly Discovery[] = [
  grows('muscle', 'Muscles', 'They dig, crawl and swim. Try sand or dry land.'),
  grows('flagellum', 'Flagella', 'Tails that push a body through water. Try food that flees.'),
  grows('mouth', 'Extra mouths', 'They tear tougher plants.'),
  grows('leaf', 'Leaves', 'They feed on light, best near the surface.'),
  grows('insulation', 'Insulation', 'Fur that keeps heat in. Try cold water.'),
  grows('armour', 'Armour', 'Shells that turn bites and acid aside, and hold water in.'),
  grows('spike', 'Spikes', 'They hurt whoever bites.'),
  grows('eye', 'Eyes', 'They spot food and prey from further off.'),
  { id: 'big', group: 'Bodies', name: 'Large bodies', hint: 'Twenty cells on average. Living in several ways helps.', found: h => h.creatures.length >= CROWD && cells(h) >= 20 },
  { id: 'giant', group: 'Bodies', name: 'A giant', hint: 'One creature grown to a hundred cells.', found: h => h.creatures.some(c => c.form.cells >= 100) },
  { id: 'basking', group: 'Ways to live', name: 'Living on light', hint: 'Most of a population feeds through its leaves.', found: h => share(h, 'light') },
  { id: 'hunting', group: 'Ways to live', name: 'Living on each other', hint: 'Most of a population eats other creatures.', found: h => share(h, 'prey') },
  { id: 'landfall', group: 'Ways to live', name: 'Life on land', hint: 'A tenth of a population lives out of the water. Try Shore.', found: h => h.creatures.length >= CROWD && dwellers(h) >= 0.1 * h.creatures.length },
  { id: 'inland', group: 'Ways to live', name: 'Leaving the sea behind', hint: 'More live on land than in the water.', found: h => dwellers(h) > h.creatures.length / 2 && h.creatures.length >= CROWD },
  { id: 'split', group: 'Populations', name: 'Two species', hint: 'One population becomes two that live side by side.', found: (_, kinds) => thriving(kinds) >= 2 },
  { id: 'many', group: 'Populations', name: 'Four species at once', hint: 'Rich water and time. Try Reef.', found: (_, kinds) => thriving(kinds) >= 4 },
  { id: 'crowd', group: 'Populations', name: 'Two hundred alive', hint: 'Plenty of food, or plenty of light.', found: h => h.creatures.length >= 200 },
  { id: 'lineage', group: 'Populations', name: 'Fifty generations', hint: 'One unbroken line of descent.', found: h => h.creatures.some(c => c.generation >= 50) },
  { id: 'comeback', group: 'Populations', name: 'Back from the brink', hint: 'Fewer than five left, then fifty.', found: () => false },
]

/** Notes what one habitat has done so far. */
export class Finds {
  readonly found: [string, number][] = []
  private low = false

  /** Looks for anything new, and returns it. */
  look(h: Habitat, kinds: readonly Kind[]): string[] {
    const n = h.creatures.length, known = new Set(this.found.map(f => f[0]))
    if (n && n < SOME && h.time > 0) this.low = true
    const fresh = DISCOVERIES.filter(d => !known.has(d.id) && (d.id === 'comeback' ? this.low && n >= 50 : d.found(h, kinds))).map(d => d.id)
    for (const id of fresh) this.found.push([id, h.time])
    if (!n) this.low = false
    return fresh
  }
}
