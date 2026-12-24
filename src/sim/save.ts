import type { Darter } from './darters.ts'
import { ancestor, type Genome } from './genome.ts'
import type { Vec3 } from './growth.ts'
import { Habitat, type HabitatParams, TANK } from './habitat.ts'
import { type Creature, type Death, born } from './life.ts'
import type { Plant } from './plants.ts'
import type { Upheaval } from './upheaval.ts'

const VERSION = 1
/** What a creature carries besides its genome, which its body regrows from. */
const CARRIED = ['energy', 'temp', 'age', 'wear', 'generation', 'parent', 'children', 'line', 'eaten', 'spent', 'sunned', 'hunted', 'chill', 'chewing', 'hurt', 'mood', 'vigour', 'wet', 'homing'] as const

export type SavedCreature = Record<typeof CARRIED[number], number> & { id: number; genome: Genome; cells: number; pos: Vec3 }
/** A habitat as plain data. */
export interface SavedHabitat {
  version: number
  seed: number
  params: HabitatParams
  time: number; births: number; lines: number; eaten: number; caught: number; nextId: number
  /** Where its two sets of dice have got to. */
  dice: [number, number]
  deaths: Record<Death, number>
  upheaval: { kind: Upheaval; from: number; until: number } | null
  creatures: SavedCreature[]
  past: Genome[]
  food: Vec3[]
  plants: Plant[]
  darters: Darter[]
  shifts?: Habitat['shifts']
}

export const packCreature = (c: Creature): SavedCreature => structuredClone({
  ...Object.fromEntries(CARRIED.map(k => [k, c[k]])) as Record<typeof CARRIED[number], number>, id: c.id, genome: c.genome, cells: c.form.cells, pos: c.pos,
})

export function pack(h: Habitat): SavedHabitat {
  const { params, time, births, lines, eaten, caught, deaths, upheaval, past, food, plants, darters, shifts } = h
  const creatures = h.creatures.filter(c => !h.doomed.has(c.id)).map(packCreature)
  return structuredClone({ version: VERSION, seed: h.seed, ...h.counters(), params, time, births, lines, eaten, caught, deaths, upheaval, creatures, past: [...past], food, plants, darters, shifts })
}

/** Fills in whatever has been added to genomes since a save was made. */
const complete = (g: Genome): Genome => ({ ...ancestor(), ...g, instincts: { ...ancestor().instincts, ...g.instincts } })

export function unpackCreature(saved: SavedCreature): Creature {
  const c = structuredClone(saved), made = born(c.id, complete(c.genome), c.energy, c.pos)
  if (c.cells > made.form.cells) while (made.form.cells < Math.min(c.cells, made.body.cells.length)) made.growCell()
  else if (c.cells < made.form.cells) made.lose(made.form.cells - c.cells)
  for (const k of CARRIED) made[k] = c[k] ?? made[k]
  return made
}

/** Opens a save. Throws if it is not one. */
export function unpack(saved: SavedHabitat): Habitat {
  if (saved?.version !== VERSION || !Array.isArray(saved.creatures) || !Array.isArray(saved.past) || !Array.isArray(saved.food)) throw new Error('Not a saved habitat')
  const s = structuredClone(saved), h = new Habitat({ ...TANK, ...s.params, founders: 0 }, s.seed)
  h.params.founders = s.params.founders ?? TANK.founders
  h.creatures = s.creatures.map(unpackCreature)
  h.past.splice(0, h.past.length, ...s.past.map(complete))
  Object.assign(h, { time: s.time, births: s.births, lines: s.lines ?? 0, eaten: s.eaten, caught: s.caught ?? 0, upheaval: s.upheaval, food: s.food, plants: s.plants ?? [], darters: s.darters ?? [] })
  Object.assign(h.deaths, s.deaths)
  Object.assign(h.shifts, s.shifts)
  h.restore(s.nextId, s.dice)
  return h
}
