import type { Habitat } from './habitat.ts'
import type { Creature } from './life.ts'
import type { Rng } from './rng.ts'

export type Touch = 'pet' | 'bully'
/** How far one touch moves a creature's mood, on its scale from -1 to 1. */
const TOUCH = 0.5
/** Share of its energy a creature loses to a poke that lands. */
const BRUISE = 0.15
/** The most timid creature still gets caught now and then. */
const SLIPPERY = 0.9

/** How far around the creature it lands on a touch is felt. */
const SPREAD = 6

/** Everyone who feels a touch on this creature, itself included. Glass keeps it out. */
export const nearby = (h: Habitat, c: Creature): Creature[] =>
  h.creatures.filter(o => !h.doomed.has(o.id) && !h.parted(o.pos, c.pos) && Math.hypot(o.pos[0] - c.pos[0], o.pos[1] - c.pos[1], o.pos[2] - c.pos[2]) <= SPREAD)

const nudge = (c: Creature, by: number): void => { c.mood = Math.min(1, Math.max(-1, c.mood + by)) }

/** The hand calms the bold. The timid take it for a threat. */
export function pet(c: Creature): void { nudge(c, TOUCH * (1 - 2 * Math.min(1, c.genome.instincts.flee))) }

/** A poke. The timid often dodge it, which still unsettles them. Returns whether it landed. */
export function bully(c: Creature, rng: Rng): boolean {
  if (rng.chance(Math.min(SLIPPERY, c.genome.instincts.flee / 2))) { nudge(c, -TOUCH / 4); return false }
  nudge(c, -TOUCH)
  c.energy *= 1 - BRUISE
  c.hurt = 1
  return true
}
