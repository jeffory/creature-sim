import type { Vec3 } from './growth.ts'
import type { Creature } from './life.ts'
import type { Rng } from './rng.ts'

/** A rooted growth that only creatures with enough pull can tear off. */
export interface Plant { pos: Vec3; tough: number }

/** Toughness of the softest plants: just beyond a bare cell. */
const SOFTEST = 1.5
/** Extra pull that each exposed mouth gives, beyond its bulk. */
const GRIP = 1

/** How tough a plant a creature can tear: its bulk braces it, and mouths grip. */
export const pull = (c: Creature): number =>
  c.form.mouths.length ? c.form.cells + GRIP * c.form.mouths.reduce((n, m) => n + (m.core ? 0 : 1), 0) : 0

/** Tougher plants are richer. */
export const plantEnergy = (tough: number): number => 5 + tough

/** Soft plants are common and the toughest rare. */
export const toughness = (toughest: number, rng: Rng): number => SOFTEST * (toughest / SOFTEST) ** rng.next()

/** Average energy of the plants that `toughness` gives. */
export const averagePlant = (toughest: number): number => 5 + (toughest - SOFTEST) / Math.log(toughest / SOFTEST)
