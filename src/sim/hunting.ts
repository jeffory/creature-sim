import type { Genome } from './genome.ts'
import type { Creature } from './life.ts'

/** How many times bigger a creature must be than what it swallows. */
export const GULP = 1.5
/** Share of the prey's energy and substance that the hunter gains. */
const YIELD = 0.7
/** How alike scents must be to pass for family. */
const FAMILY = 0.15

export function canSwallow(hunter: Creature, prey: Creature): boolean {
  return hunter.form.mouths.length > 0 && hunter.form.cells >= GULP * prey.form.cells
}

export const meal = (prey: Creature): number => YIELD * (Math.max(0, prey.energy) + prey.form.build)

/** From 1 for an identical scent to 0 for a stranger's. */
export function relatedness(a: Genome, b: Genome): number {
  const d2 = a.scent.reduce((sum, s, i) => sum + (s - b.scent[i]) ** 2, 0)
  return Math.exp(-d2 / (2 * FAMILY ** 2))
}

/** How ready one creature is to eat another, from 0 to 1. */
export const willingness = (hunter: Genome, prey: Genome): number => 1 - hunter.instincts.restraint * relatedness(hunter, prey)
