import { type HabitatParams, TANK } from '../sim/habitat.ts'
import { Rng } from '../sim/rng.ts'
import { plantWeed } from '../sim/weed.ts'

/**
 * Starting points a tank can be set to in one pick. To add one, add an entry: `params` lists only what differs
 * from the plain tank, and `weed` is the share of the floor under weed. The order here is the order in the menu.
 */
export interface Scenario { id: string; name: string; about: string; params: Partial<HabitatParams>; weed?: number }

export const SCENARIOS: readonly Scenario[] = [
  { id: 'warm', name: 'Warm', about: 'Plain warm water with drifting food.', params: { temp: 18 } },
  { id: 'cold', name: 'Cold', about: 'The same water, near freezing. Keeping warm costs energy.', params: { temp: 4 } },
  { id: 'sunlit', name: 'Sunlit shallows', about: 'Strong light feeds leaves, and half the food is tough plants.', params: { coldBlood: true, plants: 0.5, light: 0.2 } },
  { id: 'garden', name: 'Tough garden', about: 'Half the food is plants that only stronger bodies can tear.', params: { coldBlood: true, plants: 0.5 } },
  { id: 'radioactive', name: 'Radioactive', about: 'Twice the usual mutations, with some light and plants.', params: { coldBlood: true, plants: 0.5, light: 0.1, mutation: 1.5 } },
  { id: 'boom', name: 'Boom and bust', about: 'Food floods in, then almost stops, over and over.', params: { coldBlood: true, plants: 0.5, light: 0.1, bloom: 0.9 } },
]

/** Which scenarios the two tanks start with. */
export const DEFAULT_PAIR = ['warm', 'cold']

export const scenario = (id: string | null, or: string): Scenario =>
  SCENARIOS.find(s => s.id === id) ?? SCENARIOS.find(s => s.id === or)!

export const paramsOf = (s: Scenario, seed: number): HabitatParams =>
  ({ ...TANK, weed: plantWeed(TANK.size, s.weed ?? 0, new Rng(seed)), ...s.params })
