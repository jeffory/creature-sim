import type { Genome } from './genome.ts'
import type { Creature } from './life.ts'
import type { Rng } from './rng.ts'
import { TISSUES } from './tissue.ts'

/** How many times bigger a creature must be than what it swallows, with its mouth at its widest. */
const GULP = 1.5
/** Share of each piece of drifting food that slips from a mouth at its widest. */
const SLIP = 0.25
/** Share of the prey's energy and substance that the hunter gains. */
const YIELD = 0.9
/** Share of what a bite tears off that reaches the stomach; the rest drifts away. */
const SCRAPS = 0.6
/** How near a creature that could swallow it must be to alarm another. */
export const ALARM = 6
/** How alike scents must be to pass for family. */
const FAMILY = 0.15

export function canSwallow(hunter: Creature, prey: Creature): boolean {
  return prey.form.cells <= largestPrey(hunter)
}

/** The most cells a creature can swallow at once. */
export function largestPrey(c: Creature): number {
  return c.form.mouths.length ? c.form.cells * c.genome.gape / GULP + 1e-9 : 0
}

export const meal = (prey: Creature): number => YIELD * (Math.max(0, prey.energy) + prey.form.build)

/** From 1 for an identical scent to 0 for a stranger's. */
export function relatedness(a: Genome, b: Genome): number {
  const d2 = a.scent.reduce((sum, s, i) => sum + (s - b.scent[i]) ** 2, 0)
  return Math.exp(-d2 / (2 * FAMILY ** 2))
}

/** How ready one creature is to eat another, from 0 to 1. */
export const willingness = (hunter: Genome, prey: Genome): number => 1 - hunter.instincts.restraint * relatedness(hunter, prey)

/** Share of the energy in drifting food that a creature gets, by how wide its mouth opens. */
export const foodShare = (g: Genome): number => 1 - SLIP * g.gape

/** Energy lost, and chance of losing a cell, per bite at a creature covered entirely in spikes. */
const STING = 8, MAIM = 1

/**
 * One creature bites another. More mouths take more cells at once. Armour can turn the bite aside and spikes can
 * wound the biter, each as often as it covers the surface. Returns what the biter gains and whether the bitten one dies.
 */
export function bite(hunter: Creature, prey: Creature, rng: Rng): { gained: number; killed: boolean; cells: number } {
  const { spikes, armour, cells } = prey.form
  if (rng.chance(spikes)) {
    hunter.energy -= STING * rng.next()
    if (rng.chance(MAIM * spikes)) hunter.lose(1)
    hunter.hurt = 1
  }
  if (rng.chance(armour)) return { gained: 0, killed: false, cells: 0 }
  prey.hurt = 1
  if (cells === 1) return { gained: meal(prey), killed: true, cells: 1 }
  const torn = Math.min(cells - 1, Math.max(1, hunter.form.mouths.reduce((n, m) => n + (m.core ? 0 : 1), 0)))
  const flesh = prey.body.cells.slice(cells - torn, cells).reduce((sum, c) => sum + TISSUES[c.tissue].build, 0)
  const juice = Math.max(0, prey.energy) * torn / cells
  prey.energy -= juice
  prey.lose(torn)
  return { gained: SCRAPS * (flesh + juice), killed: false, cells: torn }
}

/** How much slower flesh goes down than drifting food with the same energy. */
const TOUGHNESS = 4
/** The least time any bite takes, relative to one piece of drifting food. */
const NIP = 0.3

/** Seconds a creature needs to get down what it tore from another. */
export const chewing = (c: Creature, gained: number, foodEnergy: number): number =>
  // A body whose last mouth was torn off still has to swallow what it took.
  (c.form.mouths.length ? c.chewTime() : 2.5) * Math.max(NIP, TOUGHNESS * gained / foodEnergy)
