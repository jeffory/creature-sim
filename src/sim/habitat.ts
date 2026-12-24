import { ancestor, type Genome } from './genome.ts'
import { anyWay, averageDarter, dart, DARTER_LIFE, type Darter, swiftness } from './darters.ts'
import type { Vec3 } from './growth.ts'
import { type Creature, type Death, MUTATION_RATE, NATURE, type Outcome, type Rules, born } from './life.ts'
import { averagePlant, type Plant, toughness } from './plants.ts'
import { Rng } from './rng.ts'
import { type SavedCreature, unpackCreature } from './save.ts'
import { INLAND } from './swim.ts'
import { CALM, effect, type Effect, SPELL, UPHEAVALS, type Upheaval } from './upheaval.ts'
import { inWeed, outOfWeed, type Weed } from './weed.ts'

export interface HabitatParams {
  size: Vec3
  /** Share of the floor that is dry land at high water, at most `MOST_LAND`. It rises from the water on the right. */
  land: number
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
  /** Share of the food energy that lies buried in sand, how deep it gets, and the most at once. */
  sand: number
  deepest: number
  maxBuried: number
  /** Share of the food energy that swims away from whoever comes near, how fast it gets, and the most at once. */
  darters: number
  swiftest: number
  maxDarters: number
  /** Whether bodies push each other aside in live time, instead of passing through. */
  solid: boolean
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
  /** Hot springs in the floor, at most `MOST_VENTS`, and how many degrees they add at their mouths. */
  vents: number
  ventHeat: number
  /** Speed of the current at the surface. It slows with depth and carries off what reaches the far side. */
  current: number
  /** Whether glass divides the habitat into a left and a right half. */
  wall: boolean
  /** How many degrees warmer the left side is than the right. */
  contrast: number
  /** Share of the depth that is lost at low tide, and seconds from one high tide to the next. */
  tide: number
  tideLength: number
  /** Random upheavals per 1,000 seconds. */
  upheavals: number
}

export const TANK: HabitatParams = {
  size: [40, 20, 40], land: 0, temp: 18, gradient: 4, foodRate: 6, foodEnergy: 5, maxFood: 300, founders: 30, swallowing: false, biting: false, weed: [],
  plants: 0, toughest: 20, maxPlants: 120, sand: 0, deepest: 20, maxBuried: 120, darters: 0, swiftest: 1.1, maxDarters: 200,
  mutation: MUTATION_RATE, coldBlood: false, solid: false,
  season: 0, seasonLength: 1200, bloom: 0, bloomLength: 400, light: 0, acid: 0, strikes: 0, spores: 0, vents: 0, ventHeat: 14, current: 0, wall: false, contrast: 0, tide: 0, tideLength: 900, upheavals: 0,
}

/** The most land there can be, and how high the water stands beside it, as a share of the habitat's height. */
export const MOST_LAND = 0.6
const SEA = 0.6
/** A beach slopes gently down to this far below high water, so that bodies can climb it whatever the tide. Below it the floor drops away. */
const BEACH = 3.6, STRAND = 0.3, DROP = 1
/** How far a strike reaches. */
export const BLAST = 10
/** Depth over which light fades to about a third, and leaf cells per square of surface that halve each other's light. */
const MURK = 7, SHADE = 0.2
/** Width of the squares of surface within which leaves shade each other. */
const PLOT = 8
/** How far a vent's heat reaches, how widely its food scatters, and the share of all food that rises from vents. */
export const MOST_VENTS = 4
const PLUME = 5, SCATTER = 3.5, VENTED = 0.5
/** What a player can drop in: loose food for anyone, or food that takes strong mouths, speed or muscle to get at. */
export type Meal = 'loose' | 'plants' | 'darters' | 'buried'
/** Pieces of loose food in one handful, and how widely they scatter. Handfuls of other kinds hold about as much energy. */
const HANDFUL = 25
export const SPRINKLE = 2.5
/** Distance over which warm and cold water blend where no wall parts them. */
const BLEND = 4
/** How much of the current gets through weed. */
const THROUGH_WEED = 0.2
/** Share of loose food that a current washes in from upstream. */
const INFLOW = 0.5
/** Past genomes kept as spores. */
const MOST_PAST = 200

/** One population and its water. Time is moved on by `Live` or `FastForward`. */
export class Habitat {
  readonly params: HabitatParams
  readonly seed: number
  readonly rng: Rng
  creatures: Creature[] = []
  food: Vec3[] = []
  plants: Plant[] = []
  darters: Darter[] = []
  time = 0
  rules: Rules
  births = 0
  /** Introductions so far. */
  lines = 0
  /** Pieces of food eaten, and darters caught. */
  eaten = 0
  caught = 0
  deaths: Record<Death, number> = { starved: 0, froze: 0, overheated: 0, 'old age': 0, unsound: 0, eaten: 0, struck: 0, dissolved: 0, swept: 0, dried: 0 }
  /** Where recent strikes landed, for drawing. */
  scars: { pos: Vec3; time: number }[] = []
  /** Genomes from this habitat's past, a random sample of all that ever lived here. */
  readonly past: Genome[] = []
  /** Struck by the player but still listed, until whoever moves time removes them. */
  readonly doomed = new Set<number>()
  /** The upheaval under way, if any. */
  upheaval: { kind: Upheaval; from: number; until: number } | null = null
  private now: Effect = CALM
  private readonly fate: Rng
  private nextId = 1
  /** Where vents can open, spread over the quarters of the floor. */
  private readonly spots: readonly Vec3[]

  constructor(params: HabitatParams, seed: number, founder: Genome = ancestor()) {
    this.params = { ...params }
    this.seed = seed
    this.rng = new Rng(seed)
    // Vents have their own dice, so that having them changes nothing else.
    const dice = new Rng(seed + 77777), [w, , d] = params.size, first = dice.int(MOST_VENTS)
    this.spots = [0, 3, 1, 2].map(i => (i + first) % MOST_VENTS).map(q => [w * (0.5 * (q % 2) + dice.range(0.15, 0.35)), 0, d * (0.5 * (q >> 1) + dice.range(0.15, 0.35))])
    // Upheavals have their own dice too.
    this.fate = new Rng(seed + 55555)
    this.rules = NATURE
    this.change({})
    for (let i = 0; i < params.founders; i++) this.creatures.push(born(this.nextId++, founder, founder.invest, this.anywhere()))
    this.past.push(founder)
    this.addFood(20)
  }

  /** The next creature's number and where the dice have got to, for saving. */
  counters(): { nextId: number; dice: [number, number] } { return { nextId: this.nextId, dice: [this.rng.state, this.fate.state] } }

  /** Takes up a saved habitat's numbering, dice and weather. */
  restore(nextId: number, [rng, fate]: [number, number]): void {
    this.nextId = nextId
    this.blow()
    this.rng.state = rng; this.fate.state = fate
  }

  /** How far each regular swing runs ahead of the clock, in radians, since settings were changed along the way. */
  readonly shifts = { tide: 0, season: 0, bloom: 0 }

  /** Changes settings while time runs. */
  change(params: Partial<HabitatParams>): void {
    // A swing given another length goes on from where it is, and one switched on starts at its beginning.
    for (const [kind, length] of [['tide', 'tideLength'], ['season', 'seasonLength'], ['bloom', 'bloomLength']] as const) {
      const was = this.params[length], will = params[length] ?? was, turns = 2 * Math.PI * this.time
      if (!this.params[kind] && params[kind]) this.shifts[kind] = -turns / will
      else if (will !== was) this.shifts[kind] = (this.shifts[kind] + turns / was - turns / will) % (2 * Math.PI)
    }
    const { mutation, coldBlood, acid } = Object.assign(this.params, params)
    this.rules = { ...this.rules, mutation, coldBlood, acid: acid + this.now.acid }
  }

  /** Starts an upheaval that lasts some seconds. */
  upheave(kind: Upheaval, seconds: number): void { this.upheaval = { kind, from: this.time, until: this.time + seconds } }

  /** Light at the surface now. */
  get shining(): number { return this.params.light * this.now.light }

  /** Lets upheavals come and go. `seconds` is the time since the last call. */
  weather(seconds: number): void {
    const { upheavals, light } = this.params
    if (this.upheaval && this.time >= this.upheaval.until) this.upheaval = null
    else if (!this.upheaval && upheavals && this.fate.chance(1 - Math.exp(-upheavals * seconds / 1000))) {
      this.upheave(this.fate.pick(UPHEAVALS.filter(k => k !== 'darkness' || light > 0)), this.fate.range(...SPELL))
    }
    this.blow()
    // Whatever drifts goes down with the tide.
    if (this.params.tide) for (const p of [...this.food, ...this.darters.map(d => d.pos)]) p[1] = Math.min(p[1], this.surface)
    if (this.params.land) this.lay()
  }

  /** Brings the weather into line with the upheaval under way. */
  private blow(): void {
    if (!this.upheaval && this.now === CALM) return
    const { kind, from, until } = this.upheaval ?? { kind: 'feast', from: 0, until: 0 }
    this.now = this.upheaval ? effect(kind, Math.max(0, Math.sin(Math.PI * (this.time - from) / (until - from))) ** 0.5) : CALM
    this.rules = { ...this.rules, acid: this.params.acid + this.now.acid }
  }

  /** Somewhere out of the weed. What needs strength to get at would be lost in there, where only single cells can go. */
  private clear(): Vec3 {
    let p = this.somewhere()
    for (let n = 0; n < 50 && this.params.weed.length && inWeed(p, this.params.weed); n++) p = this.somewhere()
    return p
  }

  /** Height of the water when it is highest. */
  get brim(): number { return this.params.size[1] * (this.params.land ? SEA : 1) }

  /** Height of the ground at a distance along the habitat. */
  ground(x: number): number {
    const { size, land } = this.params
    if (!land) return 0
    const inland = x - size[0] * (1 - land), wide = BEACH / STRAND
    return Math.max(0, this.brim + (inland >= 0 ? inland * INLAND : inland > -wide ? inland * STRAND : (inland + wide) * DROP - BEACH))
  }

  /** The corners of the ground, from well before the habitat to well past it. */
  corners(): [number, number][] {
    const { size, land } = this.params, shore = size[0] * (1 - land), edge = shore - BEACH / STRAND, foot = edge - (this.brim - BEACH) / DROP, end = size[0] + 40
    return [[foot - 80, 0], [foot, 0], [edge, this.brim - BEACH], [shore, this.brim], [end, this.ground(end)]]
  }

  /** How far along the habitat the water reaches now. All beyond is dry, and without land there is no beyond. */
  get waterline(): number {
    const { size, land } = this.params, out = this.brim - this.surface
    return land ? size[0] * (1 - land) - Math.min(out, BEACH) / STRAND - Math.max(0, out - BEACH) / DROP : Infinity
  }
  ashore(p: Vec3): boolean { return p[0] > this.waterline }

  /** Volume of water between two distances along the habitat. */
  volume(from = 0, to = this.params.size[0]): number {
    const { size, land } = this.params, top = this.surface
    if (!land) return (to - from) * top * size[2]
    // The whole depth between the start of the habitat and a point, less the ground that stands in it.
    const edge = this.waterline, corners = this.corners()
    const upTo = (x: number) => {
      const end = Math.min(x, edge)
      let sum = end * top
      for (let i = 1; i < corners.length; i++) {
        const a = Math.max(0, corners[i - 1][0]), b = Math.min(end, corners[i][0])
        if (b > a) sum -= (b - a) * (this.ground(a) + this.ground(b)) / 2
      }
      return sum
    }
    return Math.max(1e-6, upTo(to) - upTo(from)) * size[2]
  }

  /** Keeps what cannot swim on the ground or in the water, and darters off the beach. */
  private lay(): void {
    for (const p of this.food) this.rest(p)
    for (const d of this.darters) this.afloat(d.pos)
  }
  private rest(p: Vec3): void { const floor = this.ground(p[0]); p[1] = this.ashore(p) ? floor : Math.max(floor, p[1]) }
  private afloat(p: Vec3): void { if (this.params.land) { p[0] = Math.min(p[0], this.waterline - 1); p[1] = Math.max(p[1], this.ground(p[0])) } }

  /** Anywhere in the water. */
  anywhere(): Vec3 {
    let p = this.somewhere()
    while (this.params.land && p[0] > this.waterline - 1) p = this.somewhere()
    return p
  }

  /** Anywhere in the water or on the land, each square of floor being as likely. */
  private somewhere(): Vec3 {
    const p = this.params.size.map((s, k) => this.rng.range(0, k === 1 ? this.surface : s)) as Vec3
    if (this.params.land) { const floor = this.ground(p[0]); p[1] = this.ashore(p) ? floor : floor + p[1] / this.surface * (this.surface - floor) }
    return p
  }

  /** Height of the water now. */
  get surface(): number {
    const { tide, tideLength } = this.params
    return tide ? this.brim * (1 - tide * (1 - Math.cos(2 * Math.PI * this.time / tideLength + this.shifts.tide)) / 2) : this.brim
  }

  /** Whether the tide has left a point hanging above the water, where nobody can reach. What stands on dry land can be reached on foot. */
  dry(p: Vec3): boolean { return p[1] > this.surface && !(this.ashore(p) && p[1] < this.ground(p[0]) + 1) }

  /** How much the season warms or cools the water now. */
  seasonal(): number { return this.params.season * Math.sin(2 * Math.PI * this.time / this.params.seasonLength + this.shifts.season) }

  /** Temperature of open water at a height, away from any vent. */
  waterAt(y: number): number {
    const { temp, gradient } = this.params
    return temp + this.now.heat + this.seasonal() + gradient * (y / this.surface - 0.5)
  }

  /** Speed of the current at the surface, which a wall or a beach stops. */
  get flowing(): number { return this.params.wall || this.params.land ? 0 : this.params.current }

  /** Speed at which the water at a point moves, always along x. */
  flowAt(p: Vec3): number {
    const { weed } = this.params
    return this.flowing * p[1] / this.surface * (weed.length && inWeed(p, weed) ? THROUGH_WEED : 1)
  }

  private get middle(): number { return this.params.size[0] / 2 }

  /** Which half a point is in, or always the left if there is no wall. */
  rightOf(p: Vec3): boolean { return this.params.wall && p[0] > this.middle }

  /** Whether a wall stands between two points. */
  parted(a: Vec3, b: Vec3): boolean { return this.params.wall && a[0] > this.middle !== b[0] > this.middle }

  /** Keeps a point within one half, if there is a wall. */
  keepToSide(p: Vec3, right: boolean): void {
    if (this.params.wall) p[0] = right ? Math.max(this.middle + 1e-3, p[0]) : Math.min(this.middle, p[0])
  }

  /** Puts a creature too big for the weed outside it, on its own side of any wall. */
  clearOfWeed(p: Vec3, right: boolean): void {
    const { weed } = this.params
    if (!weed.length) return
    outOfWeed(p, weed)
    this.keepToSide(p, right)
    // Against the wall there is only one way out: along it.
    for (const w of weed) {
      const dx = p[0] - w.x, dz = p[2] - w.z
      if (Math.hypot(dx, dz) < w.r) p[2] = w.z + (dz < 0 ? -1 : 1) * Math.sqrt(w.r ** 2 - dx ** 2)
    }
    this.keepInside(p)
  }

  /** How far to the cold side a point is, from -1 to 1. */
  private coldward(p: Vec3): number { return this.params.wall ? (p[0] > this.middle ? 1 : -1) : Math.tanh((p[0] - this.middle) / BLEND) }

  /** Whether something has been carried out of the habitat. */
  sweptAway(p: Vec3): boolean { return this.flowing > 0 && p[0] >= this.params.size[0] }

  /** Lets loose food drift for some seconds. */
  carry(seconds: number): void {
    if (!this.flowing) return
    for (const p of this.food) p[0] += this.flowAt(p) * seconds
    this.food = this.food.filter(p => !this.sweptAway(p))
  }

  /** Lets darters swim for some seconds, away from any of these creatures that are close. */
  scatter(seconds: number, creatures: readonly Vec3[]): void {
    const dying = 1 - Math.exp(-seconds / DARTER_LIFE)
    this.darters = this.darters.filter(() => !this.rng.chance(dying))
    for (const d of this.darters) {
      const right = this.rightOf(d.pos)
      dart(d, creatures, seconds, this.rng)
      this.keepInside(d.pos)
      this.keepToSide(d.pos, right)
      this.afloat(d.pos)
    }
  }

  vents(): readonly Vec3[] { const open = this.spots.slice(0, this.params.vents); return this.params.land ? open.map(([x, , z]) => [x, this.ground(x), z] as Vec3) : open }

  /** Temperature at a point, with vents and contrast. */
  heatAt(p: Vec3): number {
    return this.vents().reduce((sum, v) => sum + this.plume(p, v), this.waterAt(this.params.land ? Math.min(p[1], this.surface) : p[1]) - this.params.contrast / 2 * this.coldward(p))
  }

  private plume(p: Vec3, v: Vec3): number {
    // Hot water rises, so a plume is taller than it is wide.
    return this.params.ventHeat * Math.exp(-((p[0] - v[0]) ** 2 + ((p[1] - v[1]) / 1.6) ** 2 + (p[2] - v[2]) ** 2) / (2 * PLUME ** 2))
  }

  /** The direction in which the water warms fastest. */
  warmer(p: Vec3): Vec3 {
    const { contrast, wall } = this.params
    if (!this.params.vents && (!contrast || wall)) return [0, 1, 0]
    const way: Vec3 = [wall ? 0 : -contrast / 2 * (1 - this.coldward(p) ** 2) / BLEND, this.params.gradient / this.surface, 0]
    for (const v of this.vents()) {
      const pull = this.plume(p, v) / PLUME ** 2
      way[0] += pull * (v[0] - p[0]); way[1] += pull * (v[1] - p[1]) / 1.6 ** 2; way[2] += pull * (v[2] - p[2])
    }
    const n = Math.hypot(...way)
    return n > 1e-6 ? [way[0] / n, way[1] / n, way[2] / n] : [0, 1, 0]
  }

  /** Where the next piece of food appears. */
  private source(): Vec3 {
    const vents = this.vents()
    if (!vents.length || !this.rng.chance(VENTED)) {
      const p = this.somewhere()
      if (this.flowing && this.rng.chance(INFLOW)) p[0] *= 0.1
      return p
    }
    const [x, y, z] = this.rng.pick(vents), p: Vec3 = [x + SCATTER * this.rng.gauss(), y + Math.abs(1.6 * SCATTER * this.rng.gauss()), z + SCATTER * this.rng.gauss()]
    this.keepInside(p)
    this.rest(p)
    return p
  }

  /** Energy per second that leaves make for each creature, in the same order. Leaves shade their neighbours. */
  sunlight(creatures: Creature[]): number[] {
    const { size } = this.params, light = this.shining, top = this.surface
    if (!light) return creatures.map(() => 0)
    const wide = Math.ceil(size[0] / PLOT), deep = Math.ceil(size[2] / PLOT), leaves = new Float64Array(wide * deep)
    const plot = (c: Creature) => Math.min(wide - 1, Math.floor(c.pos[0] / PLOT)) + wide * Math.min(deep - 1, Math.floor(c.pos[2] / PLOT))
    for (const c of creatures) leaves[plot(c)] += c.form.leaves
    return creatures.map(c => light * c.form.leaves * Math.exp(Math.min(0, c.pos[1] - top) / MURK) / (1 + leaves[plot(c)] / (SHADE * PLOT * PLOT)))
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

  /** A handful of food from the player, scattered round a point. Returns how many pieces the water still had room for. */
  feed(pos: Vec3, meal: Meal = 'loose'): number {
    if (meal !== 'loose') return this.serve(pos, meal)
    const { wall, maxFood } = this.params, right = this.rightOf(pos), there = wall ? this.food.filter(p => this.rightOf(p) === right).length : this.food.length
    const n = Math.max(0, Math.min(HANDFUL, (wall ? 1 : 2) * maxFood - there))
    for (let i = 0; i < n; i++) {
      const p = pos.map(v => v + SPRINKLE * this.rng.gauss()) as Vec3
      this.keepInside(p)
      this.keepToSide(p, right)
      this.rest(p)
      this.food.push(p)
    }
    return n
  }

  /** A handful that takes some getting. As in nature most of it is easy, and the hardest is rare and rich. The oldest makes room if there is too much. */
  private serve(at: Vec3, meal: Exclude<Meal, 'loose'>): number {
    const { foodEnergy, toughest, deepest, swiftest, maxPlants, maxBuried, maxDarters, weed } = this.params, right = this.rightOf(at), buried = meal === 'buried'
    const each = meal === 'darters' ? averageDarter(swiftest) : averagePlant(buried ? deepest : toughest), n = Math.round(HANDFUL * foodEnergy / each)
    const makeRoom = <T>(all: T[], alike: (x: T) => boolean, most: number) => { if (all.filter(alike).length >= (this.params.wall ? 1 : 2) * most) all.splice(all.findIndex(alike), 1) }
    for (let i = 0; i < n; i++) {
      let pos = at.map(v => v + SPRINKLE * this.rng.gauss()) as Vec3
      const settle = () => { this.keepInside(pos); this.keepToSide(pos, right); this.rest(pos) }
      settle()
      if (meal === 'darters') {
        makeRoom(this.darters, d => !this.parted(d.pos, pos), maxDarters)
        this.afloat(pos)
        this.darters.push({ pos, speed: swiftness(swiftest, this.rng), way: anyWay(this.rng) })
        continue
      }
      if (weed.length) { outOfWeed(pos, weed); settle() }
      for (let k = 0; k < 50 && inWeed(pos, weed); k++) { pos = this.clear(); settle() }
      if (buried) pos[1] = this.ground(pos[0])
      makeRoom(this.plants, p => !!p.buried === buried && !this.parted(p.pos, pos), buried ? maxBuried : maxPlants)
      this.plants.push(buried ? { pos, tough: toughness(deepest, this.rng), buried } : { pos, tough: toughness(toughest, this.rng) })
    }
    return n
  }

  /** Everyone struck within some seconds, by chance or by the player since the last call. */
  storm(seconds: number): Set<number> {
    const strikes = this.params.strikes + this.now.strikes, hit = new Set(this.doomed)
    this.doomed.clear()
    if (!strikes) return hit
    for (let n = this.rng.poisson(strikes * seconds / 1000); n > 0; n--) for (const id of this.strike(this.somewhere(), hit)) hit.add(id)
    return hit
  }

  /** How fast food arrives now, compared with its average. */
  plenty(): number { return this.now.plenty * (1 + this.params.bloom * Math.sin(2 * Math.PI * this.time / this.params.bloomLength + this.shifts.bloom)) }

  addFood(seconds: number): void {
    const { foodRate, foodEnergy, maxFood, plants, toughest, maxPlants, sand, deepest, maxBuried, darters, swiftest, maxDarters } = this.params
    seconds *= this.plenty()
    // Shares that add up to more than everything are scaled down to fit.
    const fit = 1 / Math.max(1, plants + darters + sand)
    if (plants > 0) {
      const rate = fit * plants * foodRate * foodEnergy / averagePlant(toughest), full = this.fullness(this.plants.filter(p => !p.buried).map(p => p.pos), maxPlants)
      for (let n = this.rng.poisson(rate * seconds); n > 0; n--) {
        if (full.everywhere()) break
        const pos = this.clear(), tough = toughness(toughest, this.rng)
        if (full.take(pos)) this.plants.push({ pos, tough })
      }
    }
    if (sand > 0) {
      const rate = fit * sand * foodRate * foodEnergy / averagePlant(deepest), full = this.fullness(this.plants.filter(p => p.buried).map(p => p.pos), maxBuried)
      for (let n = this.rng.poisson(rate * seconds); n > 0; n--) {
        const [x, , z] = this.clear(), pos: Vec3 = [x, this.ground(x), z], tough = toughness(deepest, this.rng)
        // The oldest rots away to make room, or what lies too deep for anyone would in time keep everything else out.
        if (!full.take(pos)) this.plants.splice(this.plants.findIndex(p => p.buried && this.plot(p.pos) === this.plot(pos)), 1)
        this.plants.push({ pos, tough, buried: true })
      }
    }
    if (darters > 0) {
      const rate = fit * darters * foodRate * foodEnergy / averageDarter(swiftest), full = this.fullness(this.darters.map(d => d.pos), maxDarters)
      for (let n = this.rng.poisson(rate * seconds); n > 0; n--) {
        if (full.everywhere()) break
        const pos = this.anywhere(), speed = swiftness(swiftest, this.rng)
        if (full.take(pos)) this.darters.push({ pos, speed, way: anyWay(this.rng) })
      }
    }
    const full = this.fullness(this.food, maxFood)
    for (let n = this.rng.poisson(foodRate * Math.max(0, 1 - plants - darters - sand) * seconds); n > 0; n--) {
      if (full.everywhere()) break
      const pos = this.source()
      if (full.take(pos)) this.food.push(pos)
    }
  }

  /** Which part of the habitat a point is in, of those that nothing drifts between: either side of the glass, and dry land. */
  private plot(p: Vec3): number { return +this.rightOf(p) + (this.ashore(p) ? 2 : 0) }

  /** Keeps count against a limit, of which each part has its own share, or what nobody fetches from one would fill them all. */
  private fullness(there: Vec3[], most: number): { everywhere: () => boolean; take: (p: Vec3) => boolean } {
    const { size, wall, land } = this.params, dry = land ? Math.min(1, 1 - this.waterline / size[0]) : 0
    const right = Math.min(0.5, dry), room = wall ? [0.5 - (dry - right), 0.5 - right, dry - right, right].map(s => s * most) : [most * (1 - dry), 0, most * dry, 0]
    for (const p of there) room[this.plot(p)]--
    return { everywhere: () => room.every(r => r < 1), take: p => room[this.plot(p)] >= 1 && room[this.plot(p)]-- >= 1 }
  }

  /** Bodies on land stand above it, by however much they are tall. */
  keepInside(p: Vec3): void {
    const { size, land } = this.params
    size.forEach((s, k) => { p[k] = Math.min(k === 1 && !land ? this.surface : s, Math.max(0, p[k])) })
    if (land) { const floor = this.ground(p[0]); p[1] = Math.max(floor, this.ashore(p) ? p[1] : Math.min(Math.max(this.surface, floor + 1), p[1])) }
  }

  /** Records what happened to a creature; returns its newborn, if any. Removing the dead is up to the caller. */
  apply(c: Creature, o: Outcome): Creature | null {
    if (o.death) this.deaths[o.death]++
    if (!o.offspring) return null
    this.births++
    const pos = c.pos.map(v => v + this.rng.range(-3, 3)) as Vec3
    this.keepInside(pos)
    this.keepToSide(pos, this.rightOf(c.pos))
    // The young of those in the water are born there too.
    if (this.params.land) { if (this.ashore(c.pos)) this.rest(pos); else pos[0] = Math.min(pos[0], this.waterline) }
    const child = born(this.nextId++, o.offspring, c.genome.invest, pos), paid = c.genome.invest + c.birthCost()
    // A mutant may need more building than its parent paid for. It is born smaller, or with less to live on.
    while (child.form.cells > 1 && paid - child.form.build < c.genome.invest / 2) child.lose(1)
    child.energy = Math.min(child.form.store, paid - child.form.build)
    child.generation = c.generation + 1
    child.parent = c.id
    child.line = c.line
    if (this.params.spores && this.births % 20 === 0) {
      if (this.past.length < MOST_PAST) this.past.push(o.offspring)
      else this.past[this.rng.int(MOST_PAST)] = o.offspring
    }
    return child
  }

  /** Takes in creatures from elsewhere, spread out on one side of any glass. Close together they would starve each other. They are numbered afresh and form a line of their own. */
  welcome(newcomers: readonly SavedCreature[]): Creature[] {
    const right = this.rightOf(this.anywhere()), line = ++this.lines
    return newcomers.map(saved => {
      const c = unpackCreature({ ...saved, id: this.nextId++ }), at = this.anywhere()
      // On the wrong side of the glass, they take the same place mirrored.
      const pos: Vec3 = this.params.wall && this.rightOf(at) !== right ? [this.params.size[0] - at[0], at[1], at[2]] : at
      this.afloat(pos)
      return Object.assign(c, { parent: 0, line, pos })
    })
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
