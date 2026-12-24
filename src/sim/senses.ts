import type { Creature } from './life.ts'

/** How far a creature smells food and others, in water and on dry land, where scents hardly spread. */
export const SENSE = 12, SENSE_ASHORE = 6
/** How much further eyes could ever see, and the share of that which each further eye leaves to be gained. */
const SIGHT = 10, DIMINISH = 0.5

/** How much further its eyes let a creature notice things. The first eye gives most. */
export const sight = (c: Creature): number => (c.form.eyes ? SIGHT * (1 - DIMINISH ** c.form.eyes) : 0)
/** How far a creature notices things where it is. */
export const senses = (c: Creature, ashore: boolean): number => (ashore ? SENSE_ASHORE : SENSE) + sight(c)
