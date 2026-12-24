import { type Genome, mutate } from './genome.ts'
import { type Body, grow, type Vec3 } from './growth.ts'
import { type Physique, physique } from './physique.ts'
import type { Rng } from './rng.ts'
import { TISSUES } from './tissue.ts'

/** Energy per unit of work. Whipping flagella is far less efficient than swimming with muscle. */
const THRUST_COST = 0.01, MUSCLE_COST = 0.0005
/** Heat lost per bare face per degree, and heat held per cell per degree. */
const LEAK = 0.002, HEAT_CAPACITY = 0.03
/** Creatures burn energy to keep to this temperature, and suffer above `HOT`. */
export const BODY_TEMP = 35, UNEASY = 41
/** How quickly handling is forgotten, in seconds; how much mood changes the pace of ageing; and the energy a creature keeps back when breeding, by mood. */
const MEMORY = 60, EASE = 0.5, RESERVE = 5, CAUTION = 3
const HOT = 44, NUMB = 15
/** Average mutations per birth in ordinary water. */
export const MUTATION_RATE = 0.7

export type Death = 'starved' | 'froze' | 'overheated' | 'old age' | 'unsound' | 'eaten' | 'struck' | 'dissolved' | 'swept' | 'dried'
export interface Effort { thrust: number; muscle: number }

export class Creature {
  readonly id: number
  readonly genome: Genome
  readonly body: Body
  /** The body as grown so far. */
  form: Physique
  energy: number
  temp = BODY_TEMP
  age = 0
  /** Age as its body feels it: slower when cold. */
  wear = 0
  adult = false
  generation = 0
  parent = 0
  children = 0
  /** Which introduction its line came by, or 0 for a native. Only for telling the story: no rule may read it. */
  line = 0
  /** Energy eaten, and spent on living, so far. */
  eaten = 0
  spent = 0
  /** How much of what it ate came from light, and from other creatures. */
  sunned = 0
  hunted = 0
  /** Recent share of spending that went on keeping warm. */
  chill = 0
  /** Seconds until it can swallow again. */
  chewing = 0
  /** How freshly wounded it is, from 1 to 0. */
  hurt = 0
  /** From 1, calm, to -1, stressed, after being handled. Never passed on. */
  mood = 0
  /** Pace of life: 1 at normal body heat, less when cold. Scales speed, upkeep and ageing. */
  vigour = 1
  /** How moist it is, from 1 to 0. Out of the water it dries, and dry it dies. */
  wet = 1
  /** 1 while it is making for the water, until it is moist again. */
  homing = 0
  pos: Vec3
  private bearing: number | null = null

  constructor(id: number, genome: Genome, energy: number, pos: Vec3) {
    this.id = id
    this.genome = genome
    this.body = grow(genome)
    this.form = physique(this.body, Math.min(genome.hatch, this.body.cells.length))
    this.energy = energy
    this.pos = pos
    this.adult = this.form.cells === this.body.cells.length
  }

  /** Energy it takes to build one of its young, apart from the gift. */
  birthCost(): number {
    this.bearing ??= physique(this.body, Math.min(this.genome.hatch, this.body.cells.length)).build
    return this.bearing
  }

  growCell(): void { this.resize(this.form.cells + 1) }

  /** Loses its last-grown cells to a wound. They can grow back. The core is never lost this way. */
  lose(cells: number): void {
    this.resize(Math.max(1, this.form.cells - cells))
    this.energy = Math.min(this.energy, this.form.store)
  }

  private resize(cells: number): void {
    this.form = physique(this.body, cells)
    this.adult = cells === this.body.cells.length
  }

  /** The body heat at which its wish for cooler water outweighs hunger. */
  bearable(): number { const { food, comfort } = this.genome.instincts; return UNEASY + food / Math.max(1e-6, comfort) }
  /** Pull towards warmer (+) or cooler (-) water. */
  unease(): number { return this.temp > UNEASY ? -(this.temp - UNEASY) / 3 : this.chill }
  /** Whether it would go on to dry land now. */
  willing(): boolean { return !this.homing && this.genome.instincts.ashore > 0 }
  sated(): boolean { return this.energy > 0.92 * this.form.store }
  /** Seconds to swallow one piece of food. Mouths are quicker than a bare core. */
  chewTime(): number { return 1 / this.form.mouths.reduce((sum, m) => sum + (m.core ? 0.4 : 0.8), 0) }
}

export const born = (id: number, genome: Genome, energy: number, pos: Vec3) => new Creature(id, genome, energy, pos)

/** Share of its moisture that a creature loses per second out of the water for each bare face it has per cell, how fast it soaks up again, and what each unit of food energy gives back, shared among its cells. */
const DRYING = 1 / 300, SOAK = 0.2, SIP = 0.08

/** Food holds water, which is all that a creature on land can drink. */
export const sip = (c: Creature, energy: number): void => { c.wet = Math.min(1, c.wet + SIP * energy / c.form.cells) }

/** Lets a creature dry out of the water, or soak in it. Returns whether it is still moist enough to live. */
function weather(c: Creature, dt: number, ashore: boolean): boolean {
  c.wet = ashore ? c.wet - DRYING * c.form.skin / c.form.cells * dt : Math.min(1, c.wet + SOAK * dt)
  if (ashore && c.wet < 1 - c.genome.instincts.ashore) c.homing = 1
  else if (!ashore && c.wet > 0.95) c.homing = 0
  return c.wet > 0
}

/** Whether creatures can die and breed. Studies of single bodies switch both off. */
export interface Rules { mortal: boolean; fertile: boolean; mutation?: number; coldBlood?: boolean; acid?: number }
export const NATURE: Rules = { mortal: true, fertile: true }

export interface Outcome { death?: Death; offspring?: Genome; grew?: boolean }

/** The rules of life, shared by live time and fast-forward. `water` is the temperature around the creature, and `ashore` whether it is out of the water. */
export function live(
  c: Creature, dt: number, water: number, effort: Effort, eaten: number, rng: Rng,
  rules: Rules = NATURE, ashore = false,
): Outcome {
  const { form } = c, out: Outcome = {}
  // Living slows by half for every ten degrees of body heat lost. It never quickens, or heat would feed on itself.
  c.vigour = rules.coldBlood ? Math.min(1, Math.max(0.1, 2 ** ((c.temp - BODY_TEMP) / 10))) : 1
  const target = rules.coldBlood ? c.genome.warmth : BODY_TEMP
  const running = form.upkeep * c.vigour + effort.thrust * THRUST_COST + effort.muscle * MUSCLE_COST
  const leak = Math.max(1e-6, LEAK * form.conductance), capacity = HEAT_CAPACITY * form.cells
  const heating = Math.min(0.4 + 0.1 * form.cells,
    Math.max(0, leak * (target - water) - running + capacity * (target - c.temp) * 0.3))
  const settle = water + (running + heating) / leak
  c.temp += (settle - c.temp) * (1 - Math.exp(-leak * dt / capacity))
  c.chill += (heating / (running + heating) - c.chill) * (1 - Math.exp(-dt / 15))
  const corroded = (rules.acid ?? 0) * form.conductance, spending = running + heating + corroded
  c.energy = Math.min(form.store, c.energy + eaten - spending * dt)
  c.eaten += eaten
  c.spent += spending * dt
  c.age += dt
  c.hurt *= Math.exp(-dt / 8)
  c.wear += c.vigour * (1 - EASE * c.mood) * dt
  c.mood *= Math.exp(-dt / MEMORY)
  const moist = weather(c, dt, ashore)

  if (rules.mortal) {
    if (c.energy <= 0) { out.death = corroded > 0.35 * spending ? 'dissolved' : c.chill > 0.35 ? 'froze' : 'starved'; return out }
    if (!moist) { out.death = 'dried'; return out }
    if (rng.chance(1 - Math.exp(-Math.max(0, c.temp - HOT) * 0.05 * dt))) { out.death = 'overheated'; return out }
    if (rng.chance(1 - Math.exp(-Math.max(0, NUMB - c.temp) * 0.05 * dt))) { out.death = 'froze'; return out }
    // Bigger bodies age more slowly, as they do in nature.
    const ageing = 0.001 + 0.0005 * Math.exp(c.wear / (40 * form.cells ** 0.25))
    if (rng.chance(1 - Math.exp(-ageing * c.vigour * dt))) { out.death = 'old age'; return out }
  }

  if (!c.adult) {
    const cost = TISSUES[c.body.cells[form.cells].tissue].build
    if (c.energy > cost + 8) { c.energy -= cost; c.growCell(); out.grew = true }
  } else if (rules.fertile) {
    const cost = c.genome.invest + c.birthCost()
    if (c.energy > cost + RESERVE - CAUTION * c.mood) { c.energy -= cost; c.children++; out.offspring = mutate(c.genome, rng, rules.mutation ?? MUTATION_RATE) }
  }
  return out
}
