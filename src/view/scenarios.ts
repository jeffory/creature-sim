import { type HabitatParams, TANK } from '../sim/habitat.ts'
import { MUTATION_RATE } from '../sim/life.ts'
import { Rng } from '../sim/rng.ts'
import { plantWeed } from '../sim/weed.ts'

/**
 * Starting points a tank can be set to in one pick. To add one, add an entry: `params` lists only what differs
 * from the plain tank, and `weed` is the share of the floor under weed. The order here is the order in the menu.
 */
export interface Scenario { id: string; name: string; about: string; params: Partial<HabitatParams>; weed?: number }

/** What it takes for bodies to grow large and make a living in different ways. Extra mutation makes sure something happens, but small populations cannot bear it. */
const LIVING: Partial<HabitatParams> = { coldBlood: true, light: 0.3, plants: 0.5, biting: true, mutation: 1.8 }

export const SCENARIOS: readonly Scenario[] = [
  { id: 'web', name: 'Food web', about: 'Light feeds leaves, and creatures may hunt each other. Grazers and hunters have to evolve.', params: { ...LIVING, spores: 5 } },
  { id: 'chaos', name: 'Chaos', about: 'A food web with seasons, blooms, lightning and swallowing.', params: { ...LIVING, spores: 10, swallowing: true, season: 6, bloom: 0.7, strikes: 10 } },
  { id: 'dusk', name: 'Dusk', about: 'A food web in dim water with little food. Leaves pay poorly, so bodies take many forms.', params: { ...LIVING, spores: 5, light: 0.15, foodRate: 4 } },
  { id: 'vents', name: 'Hot springs', about: 'Near-freezing water with three warm vents, where half the food rises. Life crowds around them.', params: { coldBlood: true, plants: 0.4, biting: true, temp: 3, vents: 3, foodRate: 8, spores: 5 } },
  { id: 'river', name: 'River', about: 'A food web in moving water. Food washes in on one side, and whatever reaches the other is carried off.', params: { ...LIVING, mutation: MUTATION_RATE, current: 0.4, spores: 5 } },
  { id: 'divided', name: 'Divided', about: 'A glass wall between warm and cold water. Let each side go its own way, then remove the wall in the settings.', params: { ...LIVING, mutation: MUTATION_RATE, temp: 11, contrast: 14, wall: true, foodRate: 12, spores: 3 } },
  { id: 'unsettled', name: 'Unsettled', about: 'A food web struck by one upheaval after another: cold snaps, famines, feasts, storms and worse.', params: { ...LIVING, upheavals: 4, spores: 5 } },
  { id: 'reef', name: 'Reef', about: 'Plenty of everything: light, plants, darters and each other. Many ways to live, side by side.', params: { ...LIVING, light: 0.2, plants: 0.3, darters: 0.3, foodRate: 12, spores: 3 } },
  { id: 'seabed', name: 'Seabed', about: 'As rich as a reef, over deep sand. The best of what lies buried takes a lot of muscle to reach.', params: { ...LIVING, light: 0.2, plants: 0.2, sand: 0.3, deepest: 60, darters: 0.2, foodRate: 12, spores: 3 } },
  { id: 'tides', name: 'Tidal pools', about: 'Deep, dim water that drains to a shallow pool and fills again every 20 minutes. Leaves live for low tide.', params: { ...LIVING, light: 0.2, plants: 0.4, foodRate: 3, tide: 0.8, tideLength: 1200, spores: 5 } },
  { id: 'shore', name: 'Shore', about: 'Half water, half dry land, with a tide between. Food grows on both, but out of the water creatures dry up, tails are useless and it takes muscle to get about.', params: { ...LIVING, land: 0.4, light: 0.2, plants: 0.3, foodRate: 12, tide: 0.25, tideLength: 600, spores: 3 } },
  { id: 'coast', name: 'Sandy coast', about: 'More land than water, in dim light, with some of the food buried on the beach and under the sea.', params: { ...LIVING, land: 0.5, light: 0.15, plants: 0.4, sand: 0.15, foodRate: 14, spores: 3 } },
  { id: 'shoals', name: 'Shoals', about: 'Half the food flees, and the fastest of it is the richest.', params: { darters: 0.5, foodRate: 9 } },
  { id: 'dunes', name: 'Dunes', about: 'Half the food lies buried in sand, and only muscle can dig it out. The deepest is the richest.', params: { sand: 0.5, foodRate: 9 } },
  { id: 'warm', name: 'Warm', about: 'Plain warm water with drifting food.', params: { temp: 18 } },
  { id: 'cold', name: 'Cold', about: 'The same water, near freezing. Keeping warm costs energy.', params: { temp: 4 } },
  { id: 'sunlit', name: 'Sunlit shallows', about: 'Strong light feeds leaves, and half the food is tough plants.', params: { coldBlood: true, plants: 0.5, light: 0.2 } },
  { id: 'garden', name: 'Tough garden', about: 'Half the food is plants that only stronger bodies can tear.', params: { coldBlood: true, plants: 0.5 } },
  { id: 'radioactive', name: 'Radioactive', about: 'Four times the usual mutations, in dim light. Expect oddities.', params: { coldBlood: true, plants: 0.5, light: 0.1, mutation: 3 } },
  { id: 'boom', name: 'Boom and bust', about: 'Food floods in, then almost stops, over and over.', params: { coldBlood: true, plants: 0.5, light: 0.15, bloom: 0.75, spores: 5 } },
]

/** Which scenarios the two tanks start with. */
export const DEFAULT_PAIR = ['divided', 'reef']

export const scenario = (id: string | null, or: string): Scenario =>
  SCENARIOS.find(s => s.id === id) ?? SCENARIOS.find(s => s.id === or)!

export const paramsOf = (s: Scenario, seed: number): HabitatParams =>
  ({ ...TANK, solid: true, weed: plantWeed(TANK.size, s.weed ?? 0, new Rng(seed)), ...s.params })
