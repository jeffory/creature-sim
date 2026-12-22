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
  /** Whether creatures can swallow smaller ones. Only fast-forward supports this so far. */
  swallowing: boolean
  /** Clumps that only small creatures can enter. Only fast-forward supports this so far. */
  weed: Weed[]
  /** Share of the food energy that grows as tough plants instead of drifting, and how tough they get. */
  plants: number
  toughest: number
  maxPlants: number
  /** Average mutations per birth. Radiation raises it. */
  mutation: number
  /** Whether creatures may let themselves cool and live slower, or must all stay warm. */
  coldBlood: boolean
}

export const TANK: HabitatParams = {
  size: [40, 20, 40], temp: 18, gradient: 4, foodRate: 6, foodEnergy: 5, maxFood: 300, founders: 30, swallowing: false, weed: [],
  plants: 0, toughest: 20, maxPlants: 120,
  mutation: MUTATION_RATE, coldBlood: false,
}

/** How far a creature can sense food. */
export const SENSE = 12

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
  deaths: Record<Death, number> = { starved: 0, froze: 0, overheated: 0, 'old age': 0, unsound: 0, eaten: 0 }
  private nextId = 1

  constructor(params: HabitatParams, seed: number, founder: Genome = ancestor()) {
    this.params = params
    this.rng = new Rng(seed)
    this.rules = { ...NATURE, mutation: params.mutation, coldBlood: params.coldBlood }
    for (let i = 0; i < params.founders; i++) this.creatures.push(born(this.nextId++, founder, founder.invest, this.anywhere()))
    this.addFood(20)
  }

  anywhere(): Vec3 { return this.params.size.map(s => this.rng.range(0, s)) as Vec3 }

  waterAt(y: number): number { return this.params.temp + this.params.gradient * (y / this.params.size[1] - 0.5) }

  addFood(seconds: number): void {
    const { foodRate, foodEnergy, maxFood, plants, toughest, maxPlants } = this.params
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
    return child
  }
}
