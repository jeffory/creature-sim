/** Spells of trouble or plenty that strike a habitat at random and pass. */
export const UPHEAVALS = ['cold snap', 'heat wave', 'famine', 'feast', 'darkness', 'acid rain', 'thunderstorm'] as const
export type Upheaval = typeof UPHEAVALS[number]

/** Shortest and longest spell, in seconds. */
export const SPELL: readonly [number, number] = [60, 240]

/** What an upheaval does at its height. Its force swells and fades over the spell. */
export interface Effect { heat: number; plenty: number; light: number; acid: number; strikes: number }
export const CALM: Effect = { heat: 0, plenty: 1, light: 1, acid: 0, strikes: 0 }
const PEAK: Record<Upheaval, Partial<Effect>> = {
  'cold snap': { heat: -10 },
  'heat wave': { heat: 7 },
  famine: { plenty: 0.1 },
  feast: { plenty: 3 },
  darkness: { light: 0.05 },
  'acid rain': { acid: 0.012 },
  thunderstorm: { strikes: 80 },
}

export function effect(kind: Upheaval, force: number): Effect {
  const peak = { ...CALM, ...PEAK[kind] }
  return Object.fromEntries(Object.entries(CALM).map(([k, calm]) => [k, calm + (peak[k as keyof Effect] - calm) * force])) as unknown as Effect
}
