import { type HabitatParams, MOST_LAND, MOST_VENTS } from '../sim/habitat.ts'

type Numbers = { [K in keyof HabitatParams]: HabitatParams[K] extends number ? K : never }[keyof HabitatParams]
type Switches = { [K in keyof HabitatParams]: HabitatParams[K] extends boolean ? K : never }[keyof HabitatParams]

interface Common {
  name: string
  /** What it does, in a few words. */
  hint: string
  /** Shown only while this other setting is above zero or on. */
  needs?: Numbers | Switches
}
export interface Range extends Common {
  kind: 'range'
  /** A number of the habitat, or the share of floor under weed. */
  key: Numbers | 'weed'
  min: number; max: number; step: number
  /** How many of the slider's units make one of the habitat's. */
  scale?: number
  show: (v: number) => string
}
export interface Switch extends Common { kind: 'switch'; key: Switches }
export type Control = Range | Switch

export const MOST_WEED = 0.4
const percent = (v: number) => `${Math.round(v)}%`, minutes = (v: number) => `${v} min`, offOr = (show: (v: number) => string) => (v: number) => (v ? show(v) : 'Off')

/** The settings a player can change while time runs, in the order they are listed. */
export const CONTROLS: readonly Control[] = [
  { kind: 'range', key: 'temp', name: 'Water temperature', hint: 'Measured halfway down.', min: 0, max: 36, step: 1, show: v => `${v}°` },
  { kind: 'range', key: 'contrast', name: 'Warm and cold sides', hint: 'How much warmer the left is.', min: 0, max: 30, step: 1, show: offOr(v => `${v}° apart`) },
  { kind: 'switch', key: 'wall', name: 'Glass wall', hint: 'Keeps the two halves apart.' },
  { kind: 'range', key: 'season', name: 'Seasons', hint: 'How far summer and winter swing.', min: 0, max: 15, step: 1, show: offOr(v => `${v}° either way`) },
  { kind: 'range', key: 'seasonLength', needs: 'season', name: 'Length of a year', hint: '', min: 4, max: 60, step: 2, scale: 1 / 60, show: minutes },
  { kind: 'range', key: 'land', name: 'Dry land', hint: 'Share of the floor above the water.', min: 0, max: 100 * MOST_LAND, step: 5, scale: 100, show: offOr(percent) },
  { kind: 'range', key: 'tide', name: 'Tides', hint: 'How much of the depth low tide takes.', min: 0, max: 80, step: 5, scale: 100, show: offOr(percent) },
  { kind: 'range', key: 'tideLength', needs: 'tide', name: 'Time between high tides', hint: '', min: 2, max: 60, step: 1, scale: 1 / 60, show: minutes },
  { kind: 'range', key: 'vents', name: 'Hot vents', hint: 'Warm spots where half the food rises.', min: 0, max: MOST_VENTS, step: 1, show: offOr(v => String(v)) },
  { kind: 'range', key: 'ventHeat', needs: 'vents', name: 'Heat of vents', hint: 'Too hot, and they become traps.', min: 4, max: 40, step: 1, show: v => `${v}° warmer` },
  { kind: 'range', key: 'current', name: 'Current', hint: 'Carries away what cannot hold on.', min: 0, max: 100, step: 5, scale: 100, show: offOr(percent) },
  { kind: 'range', key: 'foodRate', name: 'Food supply', hint: 'Pieces of food a second.', min: 0, max: 15, step: 0.5, show: v => String(v) },
  { kind: 'range', key: 'bloom', name: 'Blooms', hint: 'How unevenly food arrives.', min: 0, max: 100, step: 5, scale: 100, show: offOr(percent) },
  { kind: 'range', key: 'bloomLength', needs: 'bloom', name: 'Time between blooms', hint: '', min: 1, max: 20, step: 1 / 3, scale: 1 / 60, show: v => minutes(+v.toFixed(1)) },
  { kind: 'range', key: 'plants', name: 'Tough plants', hint: 'Share of food that must be torn.', min: 0, max: 100, step: 5, scale: 100, show: offOr(percent) },
  { kind: 'range', key: 'toughest', needs: 'plants', name: 'Toughest plant', hint: 'Body cells needed. Mouths help.', min: 2, max: 60, step: 1, show: v => String(v) },
  { kind: 'range', key: 'sand', name: 'Sand', hint: 'Share of food that must be dug up.', min: 0, max: 100, step: 5, scale: 100, show: offOr(percent) },
  { kind: 'range', key: 'deepest', needs: 'sand', name: 'Deepest food', hint: 'Each muscle cell digs 10 deep.', min: 3, max: 60, step: 1, show: v => String(v) },
  { kind: 'range', key: 'darters', name: 'Darters', hint: 'Share of food that flees.', min: 0, max: 100, step: 5, scale: 100, show: offOr(percent) },
  { kind: 'range', key: 'swiftest', needs: 'darters', name: 'Fastest darter', hint: 'A lone cell swims at about 80.', min: 40, max: 150, step: 5, scale: 100, show: v => v.toFixed(0) },
  { kind: 'range', key: 'light', name: 'Light', hint: 'Feeds leaves near the surface.', min: 0, max: 100, step: 5, scale: 250, show: offOr(percent) },
  { kind: 'range', key: 'mutation', name: 'Radiation', hint: 'Mutations per birth, usually 0.7.', min: 0, max: 4, step: 0.1, show: v => v.toFixed(1) },
  { kind: 'range', key: 'acid', name: 'Acid', hint: 'Burns bare surfaces.', min: 0, max: 100, step: 5, scale: 2500, show: offOr(percent) },
  { kind: 'range', key: 'strikes', name: 'Lightning storms', hint: 'Random strikes kill all nearby.', min: 0, max: 40, step: 1, show: offOr(v => `${v} in 1,000 s`) },
  { kind: 'switch', key: 'coldBlood', name: 'Cold blood', hint: 'Creatures may live cooler and slower.' },
  { kind: 'range', key: 'upheavals', name: 'Upheavals', hint: 'Cold snaps, famines, storms and more.', min: 0, max: 10, step: 1, show: offOr(v => `${v} in 1,000 s`) },
  { kind: 'range', key: 'spores', name: 'Spores', hint: 'Past creatures that hatch again.', min: 0, max: 40, step: 1, show: offOr(v => `${v} in 1,000 s`) },
  { kind: 'switch', key: 'biting', name: 'Biting', hint: 'Creatures can tear pieces off others.' },
  { kind: 'switch', key: 'swallowing', name: 'Swallowing', hint: 'Creatures can eat smaller ones.' },
  { kind: 'switch', key: 'solid', name: 'Solid bodies', hint: 'Creatures push past each other, plants and weed, in live only.' },
  { kind: 'range', key: 'weed', name: 'Weed', hint: 'Shelter only single cells can enter.', min: 0, max: 100 * MOST_WEED, step: 5, scale: 100, show: offOr(percent) },
]

/** A slider's position, from the habitat's settings and its share of weed. */
export const read = (c: Range, p: HabitatParams, weed: number): number => (c.key === 'weed' ? weed : p[c.key]) * (c.scale ?? 1)

/** The change a slider's position asks for. Weed is planted by share, so it is not among them. */
export const write = (c: Range, v: number): Partial<HabitatParams> => (c.key === 'weed' ? {} : { [c.key]: v / (c.scale ?? 1) })

export const shown = (c: Control, p: HabitatParams): boolean => !c.needs || !!p[c.needs]
