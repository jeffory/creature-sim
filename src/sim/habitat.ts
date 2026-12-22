import { ancestor, type Genome } from './genome.ts'
import type { Vec3 } from './growth.ts'
import { type Creature, type Death, MUTATION_RATE, NATURE, type Outcome, type Rules, born } from './life.ts'
import { averagePlant, type Plant, toughness } from './plants.ts'
import { Rng } from './rng.ts'
import type { Weed } from './weed.ts'

export interface HabitatParams {
  size: Vec3
  /** Water temperature at mid-depth, and how much warmer the surface is than the bottom. */
  temp: number
  gradient: number
  /** Pieces of food appearing per second, the energy in each, and the most that can drift at once. */
  foodRate: number
  foodEnergy: number
  maxFood: number
  founders: number
  /** Whether creatures can swallow smaller ones. */
  swallowing: boolean
  /** Whether creatures can bite pieces off others. */
  biting: boolean
  /** Clumps that only small creatures can enter. */
  weed: Weed[]
  /** Share of the food energy that grows as tough plants instead of drifting, and how tough they get. */
  plants: number
  toughest: number
  maxPlants: number
  /** Average mutations per birth. Radiation raises it. */
  mutation: number
  /** Whether creatures may let themselves cool and live slower, or must all stay warm. */
  coldBlood: boolean
  /** How far seasons warm and cool the water, in degrees, and seconds from one summer to the next. */
  season: number
  seasonLength: number
  /** From 0 to 1, how unevenly food arrives, and seconds from one bloom to the next. */
  bloom: number
  bloomLength: number
  /** Energy per second that a fully exposed leaf cell makes at the surface. */
  light: number
  /** Energy per second lost through each bare face. */
  acid: number
  /** Lightning strikes per 1,000 seconds. */
  strikes: number
  /** Dormant spores of past creatures that hatch per 1,000 seconds. */
  spores: number
}

export const TANK: HabitatParams = {
  size: [40, 20, 40], temp: 18, gradient: 4, foodRate: 6, foodEnergy: 5, maxFood: 300, founders: 30, swallowing: false, biting: false, weed: [],
  plants: 0, toughest: 20, maxPlants: 120,
  mutation: MUTATION_RATE, coldBlood: false,
  season: 0, seasonLength: 1200, bloom: 0, bloomLength: 400, light: 0, acid: 0, strikes: 0, spores: 0,
}

/** How far a creature can sense food. */
export const SENSE = 12
/** How far a strike reaches. */
export const BLAST = 10
/** Depth over which light fades to about a third, and leaf cells per square of surface that halve each other's light. */
const MURK = 7, SHADE = 0.2
/** Width of the squares of surface within which leaves shade each other. */
const PLOT = 8
/** Past genomes kept as spores. */
const MOST_PAST = 200

/** One population and its water. Time is moved on by `Live` or `FastForward`. */
export class Habitat {
  readonly params: HabitatParams
  readonly rng: Rng
  creatures: Creature[] = []
  food: Vec3[] = []
  plants: Plant[] = []
  time = 0
  rules: Rules
  births = 0
  eaten = 0
  deaths: Record<Death, number> = { starved: 0, froze: 0, overheated: 0, 'old age': 0, unsound: 0, eaten: 0, struck: 0, dissolved: 0 }
  /** Where recent strikes landed, for drawing. */
  scars: { pos: Vec3; time: number }[] = []
  /** Genomes from this habitat's past, a random sample of all that ever lived here. */
  readonly past: Genome[] = []
  /** Struck by the player but still listed, until whoever moves time removes them. */
  readonly doomed = new Set<number>()
  private nextId = 1

  constructor(params: HabitatParams, seed: number, founder: Genome = ancestor()) {
    this.params = { ...params }
    this.rng = new Rng(seed)
    this.rules = NATURE
    this.change({})
    for (let i = 0; i < params.founders; i++) this.creatures.push(born(this.nextId++, founder, founder.invest, this.anywhere()))
    this.past.push(founder)
    this.addFood(20)
  }

  /** Changes settings while time runs. */
  change(params: Partial<HabitatParams>): void {
    const { mutation, coldBlood, acid } = Object.assign(this.params, params)
    this.rules = { ...this.rules, mutation, coldBlood, acid }
  }

  anywhere(): Vec3 { return this.params.size.map(s => this.rng.range(0, s)) as Vec3 }

  waterAt(y: number): number {
    const { temp, gradient, size, season, seasonLength } = this.params
    return temp + season * Math.sin(2 * Math.PI * this.time / seasonLength) + gradient * (y / size[1] - 0.5)
  }

  /** Energy per second that leaves make for each creature, in the same order. Leaves shade their neighbours. */
  sunlight(creatures: Creature[]): number[] {
    const { light, size } = this.params
    if (!light) return creatures.map(() => 0)
    const wide = Math.ceil(size[0] / PLOT), deep = Math.ceil(size[2] / PLOT), leaves = new Float64Array(wide * deep)
    const plot = (c: Creature) => Math.min(wide - 1, Math.floor(c.pos[0] / PLOT)) + wide * Math.min(deep - 1, Math.floor(c.pos[2] / PLOT))
    for (const c of creatures) leaves[plot(c)] += c.form.leaves
    return creatures.map(c => light * c.form.leaves * Math.exp((c.pos[1] - size[1]) / MURK) / (1 + leaves[plot(c)] / (SHADE * PLOT * PLOT)))
  }

  /** Kills everything near a point except those already gone, and returns who died. Removing them is up to the caller. */
  strike(pos: Vec3, gone: ReadonlySet<number> = this.doomed): number[] {
    this.scars = [...this.scars.filter(s => this.time - s.time < 5), { pos, time: this.time }]
    const hit = this.creatures.filter(c => !gone.has(c.id) && Math.hypot(c.pos[0] - pos[0], c.pos[1] - pos[1], c.pos[2] - pos[2]) < BLAST)
    this.deaths.struck += hit.length
    return hit.map(c => c.id)
  }

  /** A strike by the player, at any moment. The struck are removed with those of the next `storm`. */
  smite(pos: Vec3): void { for (const id of this.strike(pos)) this.doomed.add(id) }

  /** Everyone struck within some seconds, by chance or by the player since the last call. */
  storm(seconds: number): Set<number> {
    const { strikes } = this.params, hit = new Set(this.doomed)
    this.doomed.clear()
    if (!strikes) return hit
    for (let n = this.rng.poisson(strikes * seconds / 1000); n > 0; n--) for (const id of this.strike(this.anywhere(), hit)) hit.add(id)
    return hit
  }

  /** How fast food arrives now, compared with its average. */
  plenty(): number { return 1 + this.params.bloom * Math.sin(2 * Math.PI * this.time / this.params.bloomLength) }

  addFood(seconds: number): void {
    const { foodRate, foodEnergy, maxFood, plants, toughest, maxPlants } = this.params
    seconds *= this.plenty()
    if (plants > 0) {
      const rate = plants * foodRate * foodEnergy / averagePlant(toughest)
      for (let n = this.rng.poisson(rate * seconds); n > 0 && this.plants.length < maxPlants; n--) {
        this.plants.push({ pos: this.anywhere(), tough: toughness(toughest, this.rng) })
      }
    }
    for (let n = this.rng.poisson(foodRate * (1 - plants) * seconds); n > 0 && this.food.length < maxFood; n--) this.food.push(this.anywhere())
  }

  keepInside(p: Vec3): void { this.params.size.forEach((s, k) => { p[k] = Math.min(s, Math.max(0, p[k])) }) }

  /** Records what happened to a creature; returns its newborn, if any. Removing the dead is up to the caller. */
  apply(c: Creature, o: Outcome): Creature | null {
    if (o.death) this.deaths[o.death]++
    if (!o.offspring) return null
    this.births++
    const pos = c.pos.map(v => v + this.rng.range(-3, 3)) as Vec3
    this.keepInside(pos)
    const child = born(this.nextId++, o.offspring, c.genome.invest, pos)
    child.generation = c.generation + 1
    child.parent = c.id
    if (this.params.spores && this.births % 20 === 0) {
      if (this.past.length < MOST_PAST) this.past.push(o.offspring)
      else this.past[this.rng.int(MOST_PAST)] = o.offspring
    }
    return child
  }

  /** Spores that hatch within some seconds. */
  hatching(seconds: number): Creature[] {
    const { spores } = this.params
    if (!spores) return []
    return Array.from({ length: this.rng.poisson(spores * seconds / 1000) }, () => {
      const g = this.rng.pick(this.past)
      return born(this.nextId++, g, g.invest, this.anywhere())
    })
  }
}
