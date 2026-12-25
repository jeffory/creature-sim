import { MARGIN } from '../sim/darters.ts'
import { FastForward } from '../sim/fast.ts'
import type { Genome } from '../sim/genome.ts'
import type { Vec3 } from '../sim/growth.ts'
import { bully, nearby, pet, type Touch } from '../sim/handling.ts'
import { Habitat, type HabitatParams, type Meal } from '../sim/habitat.ts'
import { born, type Creature, type Death } from '../sim/life.ts'
import { largestPrey, relatedness } from '../sim/hunting.ts'
import { Live } from '../sim/live.ts'
import { dig, pull } from '../sim/plants.ts'
import { Rng } from '../sim/rng.ts'
import { bodyTraits, mean, type Traits } from '../sim/stats.ts'
import { DT, type Pose } from '../sim/swim.ts'
import type { Tissue } from '../sim/tissue.ts'
import { AbilityCache } from '../sim/trial.ts'
import { SPELL, type Upheaval } from '../sim/upheaval.ts'
import { pack, packCreature, type SavedCreature, type SavedHabitat, unpack } from '../sim/save.ts'
import { plantWeed, type Weed } from '../sim/weed.ts'
import { Chronicle, dwellers, type Entry, livings } from './chronicle.ts'
import { Finds } from './discoveries.ts'
import { Families, type Kind, type Pass, type SavedFamilies } from './families.ts'
import { CONTROLS, read } from './settings.ts'
import { leafShare, variety } from './variety.ts'

export type Mode = 'paused' | 'live' | 'fast'
export const TISSUE_ORDER: readonly Tissue[] = ['core', 'flesh', 'muscle', 'flagellum', 'mouth', 'insulation', 'leaf', 'armour', 'spike', 'eye']
/** Numbers per cell in a frame: position, rotation quaternion, tissue index. */
export const CELL_STRIDE = 8
/** Numbers per creature in `Frame.kin`: id, position, species colour, adult cells, how far it reaches from its core,
 * then how many of each tissue but core. */
export const KIN_STRIDE = 16
/** Simulated seconds per tick in fast-forward, unless the time budget runs out first. */
const FAST_STEPS = 5, BUDGET_MS = 28
/** The most that are introduced at once, and how alike in scent they must be to go together. */
const PARTY = 10, KIN = 0.5
const SAMPLE_SECONDS = 25, WATCH_SECONDS = 5, RECENT_SECONDS = 300
/** History is thinned to half beyond this, since every frame carries it to the page. */
const MOST_HISTORY = 400

export interface HistoryPoint extends Traits { time: number; leaf: number; variety: number }
export interface Details {
  id: number; generation: number; parent: number; children: number; genome: Genome
  species?: { name: string; hue: number }
  age: number; energy: number; store: number; temp: number
  cells: number; adultCells: number; tissues: Partial<Record<Tissue, number>>
  instincts: Genome['instincts']; pos: [number, number, number]
  /** How much of its water it still holds, from 0 to 1. */
  wet: number
  mood: number; warmth: number; hatch: number; invest: number; gape: number
  /** The most cells it can swallow at once, the toughest plant it can tear, and how deep it can dig. */
  swallows: number; tears: number; digs: number
  /** The fastest darter it can run down now, if the habitat has any. */
  outruns: number
  /** How many others a touch on it would reach. */
  nearby: number
}
export interface Frame {
  /** How many creatures live mostly on light, on others, and on drifting food and plants. */
  livings: { light: number; prey: number; food: number }
  /** Share of creatures descended from introductions. */
  newcomers: number
  time: number; mode: Mode; population: number; generation: number
  /** Every species this habitat has had, and the colour of its species for each cell. */
  kinds: Kind[]; hues: Uint8Array
  cells: Float32Array; owners: Int32Array; food: Float32Array
  /** For each creature: its id, cells and rigid parts, then the position and rotation of each part. Empty in fast-forward. */
  bodies: Float32Array
  /** What tells kinds apart, for each creature: see `KIN_STRIDE`. */
  kin: Float32Array
  /** Genomes of creatures not described before. Each is sent once, unless `describe` asks for them again. */
  fresh: { id: number; genome: Genome }[]
  /** Position and toughness of each plant. */
  plants: Float32Array
  /** Whether the floor is sand, and where in it something lies buried: x, z and depth. */
  sand: boolean
  buried: Float32Array
  /** Position, top speed and heading of each darter. */
  darters: Float32Array
  weed: Weed[]; vents: readonly Vec3[]; upheaval: Upheaval | null; light: number; acid: number; current: number; seasonal: number; surface: number; wall: boolean; contrast: number; scars: Habitat['scars']
  /** The corners of the ground, where it meets the water now, and how many creatures live ashore, if there is dry land. */
  land: { corners: [number, number][]; waterline: number; dwellers: number } | null
  /** Height of the water at high tide. */
  brim: number
  /** Temperature at mid-depth now, and how fast food arrives compared with its average. */
  water: number; plenty: number
  story: readonly Entry[]
  /** What this habitat has done that belongs in the field guide, and when. */
  found: readonly [string, number][]
  /** How much of the time away is still to be played out, or null if none is. */
  away: Away | null
  history: HistoryPoint[]; recentDeaths: Record<Death, number>; selected: Details | null
}

/** Time away being played out: seconds left of how many, and how it ended. */
export interface Away { left: number; total: number; from: number; before: number; done?: 'played' | 'spared' }
/** How often a copy is kept while time away is played out, in seconds of the habitat, and how long each go may take. */
const COPY_SECONDS = 60, AWAY_MS = 90
/** How many of a fossil are brought back. */
const REVIVED = 10

const STILL = { x: 0, y: 0, z: 0, w: 1 }

/** A session as plain data. */
export interface SavedSession { habitat: SavedHabitat; seed: number; history: HistoryPoint[]; historyGap: number; tolls: Session['tolls']; story: object; species?: SavedFamilies }
/** A creature on its way to another habitat, with the name of its species. */
export type Traveller = SavedCreature & { species?: Pass }

/** One habitat being watched: moves its time on and describes it for drawing. */
export class Session {
  private habitat: Habitat
  private live: Live | null = null
  private fast: FastForward | null = null
  private mode: Mode = 'paused'
  private abilities = new AbilityCache()
  private owed = 0
  private watched = 0
  /** Creatures already described to the page. */
  private met = new Set<number>()
  private chronicle = new Chronicle()
  private families: Families
  private looked = -Infinity
  private finds = new Finds()
  private away: Away | null = null
  private copy: SavedSession | null = null
  private history: HistoryPoint[] = []
  private historyGap = SAMPLE_SECONDS
  tolls: { time: number; deaths: Record<Death, number> }[] = []

  private mostHistory: number
  private seed: number

  constructor(params: HabitatParams, seed: number, mostHistory = MOST_HISTORY) {
    this.mostHistory = mostHistory
    this.seed = seed
    this.habitat = new Habitat(params, seed)
    this.families = new Families(`${seed} ${JSON.stringify({ ...params, weed: 0 })}`)
    this.sample()
  }

  save(): SavedSession {
    this.live?.settle()
    return { habitat: pack(this.habitat), ...structuredClone({ seed: this.seed, history: this.history, historyGap: this.historyGap, tolls: this.tolls }), story: this.chronicle.save(), species: this.families.save(this.habitat) }
  }

  /** Takes up a saved session, paused. Throws if it is not one. */
  static resume(saved: SavedSession): Session {
    const habitat = unpack(saved.habitat), s = new Session({ ...habitat.params, founders: 0 }, saved.seed), { history, historyGap, tolls } = structuredClone(saved)
    // Saves from before species were followed have none; their tree begins now.
    if (saved.species) s.families = Families.resume(saved.species, habitat); else { s.families.observe(habitat); s.families.look(habitat) }
    return Object.assign(s, { habitat, history, historyGap, tolls, chronicle: Chronicle.resume(saved.story), looked: habitat.time })
  }

  setMode(mode: Mode): void {
    this.away = null; this.copy = null
    // Pausing keeps the live world, so creatures resume mid-stroke.
    if (mode === 'fast') { this.live?.settle(); this.live?.dispose(); this.live = null; this.fast ??= new FastForward(this.habitat, this.abilities) }
    if (mode === 'live') this.live ??= new Live(this.habitat, this.abilities)
    this.mode = mode
    this.owed = 0
  }

  select(id: number): void { this.watched = id }
  /** Picks out the oldest of a species. */
  selectKind(kind: number): void {
    const its = this.habitat.creatures.filter(c => !this.habitat.doomed.has(c.id) && this.families.kindOf(c.id)?.id === kind)
    this.watched = its.reduce<Creature | null>((a, c) => (!a || c.age > a.age ? c : a), null)?.id ?? 0
  }

  /** Changes settings while time runs. Weed is planted afresh when its share of the floor is given. */
  change(params: Partial<HabitatParams>, weedShare?: number): void {
    const weed = weedShare === undefined ? {} : { weed: plantWeed(this.habitat.params.size, weedShare, new Rng(this.seed)) }
    this.habitat.change({ ...params, ...weed })
    // Setting up before time begins is not part of the story.
    if (!this.habitat.time) return
    const keys = weedShare === undefined ? Object.keys(params) : ['weed']
    if (keys.length > 1) { this.chronicle.putBack(this.habitat); return }
    const c = CONTROLS.find(c => c.key === keys[0])
    if (!c) return
    const p = this.habitat.params
    this.chronicle.changed(this.habitat, c.name, c.kind === 'switch' ? (p[c.key] ? 'on' : 'off') : c.show(+read(c, p, weedShare ?? 0).toFixed(2)))
  }

  dispose(): void { this.live?.dispose(); this.live = null }

  /** Lightning from the player's hand. */
  strike(pos: Vec3): void {
    const before = this.habitat.doomed.size
    this.habitat.smite(pos)
    this.chronicle.struck(this.habitat, this.habitat.doomed.size - before)
  }

  /** A handful of food from the player. */
  feed(pos: Vec3, meal: Meal = 'loose'): void { this.chronicle.fed(this.habitat, this.habitat.feed(pos, meal), meal) }

  /** The player's hand on a creature and everyone near it, which needs time to pass at watching speed. */
  handle(id: number, touch: Touch): void {
    const c = this.habitat.creatures.find(c => c.id === id && !this.habitat.doomed.has(id))
    if (!c || this.mode !== 'live') return
    for (const o of nearby(this.habitat, c)) if (touch === 'pet') pet(o); else bully(o, this.habitat.rng)
  }

  /** Takes a creature out to be introduced elsewhere, perhaps with its nearest relatives. */
  send(id: number, relatives: boolean): Traveller[] {
    this.live?.settle()
    const here = this.habitat.creatures.filter(c => !this.habitat.doomed.has(c.id)), first = here.find(c => c.id === id)
    if (!first) return []
    const kin = here.filter(c => c !== first && relatives).map(c => ({ c, near: relatedness(first.genome, c.genome) })).filter(k => k.near > KIN).sort((a, b) => b.near - a.near)
    const going = [first, ...kin.slice(0, PARTY - 1).map(k => k.c)]
    for (const c of going) this.habitat.doomed.add(c.id)
    this.chronicle.sent(this.habitat, going.length, here.filter(c => !going.includes(c)))
    this.families.left(this.habitat)
    return going.map(c => ({ ...packCreature(c), species: this.families.pass(c.id) }))
  }

  /** Takes in creatures from elsewhere, and returns the number of the first. */
  receive(creatures: readonly Traveller[]): number {
    const natives = this.habitat.creatures.filter(c => !this.habitat.doomed.has(c.id)).length, came = this.habitat.welcome(creatures)
    if (this.live) this.live.admit(came); else this.habitat.creatures = [...this.habitat.creatures, ...came]
    this.families.admit(this.habitat, came, creatures.map(c => c.species))
    this.chronicle.arrived(this.habitat, came.length, natives)
    return came[0]?.id ?? 0
  }

  /** Brings back some of a species from the fossil record, and returns the number of the first. */
  revive(genome: Genome, species: Pass): number {
    const c = born(0, genome, 0, [0, 0, 0])
    while (!c.adult) c.growCell()
    c.energy = c.form.store / 2
    const natives = this.habitat.creatures.filter(o => !this.habitat.doomed.has(o.id)).length, came = this.habitat.welcome(Array.from({ length: REVIVED }, () => packCreature(c)))
    if (this.live) this.live.admit(came); else this.habitat.creatures = [...this.habitat.creatures, ...came]
    this.families.admit(this.habitat, came, came.map(() => species))
    this.chronicle.returned(this.habitat, came.length, species.name, natives)
    return came[0].id
  }

  /** Begins to play out time during which nobody was watching. */
  playOut(seconds: number): void {
    this.setMode('fast')
    const n = this.habitat.creatures.length
    this.away = { left: n ? seconds : 0, total: seconds, from: this.habitat.time, before: n }
    if (!n) this.away.done = 'played'
  }

  /** Moves time away on. Before everyone dies it stops, at the last copy. */
  private catchUp(away: Away): void {
    const until = performance.now() + AWAY_MS
    while (away.left > 0 && performance.now() < until) {
      if (!this.copy || (this.habitat.time - this.copy.habitat.time >= COPY_SECONDS)) this.copy = this.save()
      this.fast!.step(); this.sample()
      away.left--
      if (this.habitat.creatures.length) continue
      const back = Session.resume(this.copy)
      Object.assign(this, { habitat: back.habitat, history: back.history, historyGap: back.historyGap, tolls: back.tolls, chronicle: back.chronicle, families: back.families, looked: back.looked, fast: null })
      away.done = 'spared'
      break
    }
    if (away.left <= 0) away.done ??= 'played'
    if (away.done) { this.setMode('paused'); this.away = away }
  }

  /** An upheaval at the player's bidding, in place of any under way. */
  upheave(kind: Upheaval): void { this.habitat.upheave(kind, (SPELL[0] + SPELL[1]) / 2) }

  tick(elapsedMs: number): void {
    if (this.away && !this.away.done) { this.catchUp(this.away); return }
    const until = performance.now() + BUDGET_MS
    if (this.mode === 'live') {
      this.owed = Math.min(0.1, this.owed + elapsedMs / 1000)
      for (; this.owed >= DT && performance.now() < until; this.owed -= DT) this.live!.step()
    } else if (this.mode === 'fast') {
      for (let i = 0; i < FAST_STEPS && performance.now() < until; i++) { this.fast!.step(); this.sample() }
    }
    this.sample()
  }

  private sample(): void {
    this.families.observe(this.habitat)
    if (this.habitat.time - this.looked >= WATCH_SECONDS) { 
      this.looked = this.habitat.time
      this.chronicle.watch(this.habitat)
      for (const news of this.families.look(this.habitat)) this.chronicle.tell(this.habitat, news)
      this.finds.look(this.habitat, this.families.list(this.habitat))
    }
    const h = this.habitat, last = this.history.at(-1), toll = this.tolls.at(-1)
    // Once everyone has died the count stands, or it would soon say nothing of why.
    if (h.creatures.length && (!toll || h.time - toll.time >= SAMPLE_SECONDS)) {
      this.tolls.push({ time: h.time, deaths: { ...h.deaths } })
      while (this.tolls.length > 1 && this.tolls[1].time < h.time - RECENT_SECONDS) this.tolls.shift()
    }
    if (!h.creatures.length || (last && h.time - last.time < this.historyGap)) return
    this.history.push({ time: h.time, ...mean(h.creatures.map(c => bodyTraits(c.body))), leaf: leafShare(h.creatures.map(c => c.body)), variety: variety(h.creatures.map(c => c.body)) })
    if (this.history.length > this.mostHistory) {
      this.history = this.history.filter((_, i) => i % 2 === 0)
      this.historyGap *= 2
    }
  }

  /** Tries out drawing, which throws if the session is not sound, without counting anyone as described. */
  probe(): void { this.frame(); this.describe() }
  /** Describes everyone again in the next frame, for a page that missed somebody. */
  describe(): void { this.met.clear() }

  frame(): Frame {
    const h = this.habitat
    const all: { creature: Creature; poses: Pose[] | null }[] = this.live?.view() ?? h.creatures.map(creature => ({ creature, poses: null }))
    // The struck vanish at once, even if time is paused and nothing has removed them yet.
    const views = all.filter(v => !h.doomed.has(v.creature.id))
    const total = views.reduce((n, v) => n + v.creature.form.cells, 0)
    const cells = new Float32Array(total * CELL_STRIDE), owners = new Int32Array(total), hues = new Uint8Array(total)
    let n = 0
    for (const { creature: c, poses } of views) {
      const hue = this.families.kindOf(c.id)?.hue ?? 0
      for (let i = 0; i < c.form.cells; i++, n++) {
        const cell = c.body.cells[i], pose = poses?.[cell.part], q = pose?.rot ?? STILL, p = pose?.pos ?? c.pos
        const { x, y, z } = cell, o = n * CELL_STRIDE
        const tx = 2 * (q.y * z - q.z * y), ty = 2 * (q.z * x - q.x * z), tz = 2 * (q.x * y - q.y * x)
        cells[o] = p[0] + x + q.w * tx + q.y * tz - q.z * ty
        cells[o + 1] = p[1] + y + q.w * ty + q.z * tx - q.x * tz
        cells[o + 2] = p[2] + z + q.w * tz + q.x * ty - q.y * tx
        cells[o + 3] = q.x; cells[o + 4] = q.y; cells[o + 5] = q.z; cells[o + 6] = q.w
        cells[o + 7] = TISSUE_ORDER.indexOf(cell.tissue)
        owners[n] = c.id
        hues[n] = hue
      }
    }
    const bodies: number[] = [], fresh: Frame['fresh'] = []
    if (this.mode !== 'fast') {
      for (const { creature: c, poses } of views) {
        if (!this.met.has(c.id)) fresh.push({ id: c.id, genome: c.genome })
        const parts = c.form.parts.length
        bodies.push(c.id, c.form.cells, parts)
        for (let i = 0; i < parts; i++) { const q = poses?.[i]?.rot ?? STILL; bodies.push(...(poses?.[i]?.pos ?? c.pos), q.x, q.y, q.z, q.w) }
      }
      this.met = new Set(views.map(v => v.creature.id))
    }
    const kin = new Float32Array(views.length * KIN_STRIDE)
    views.forEach(({ creature: c, poses }, i) => {
      kin.set([c.id, ...(poses?.[0].pos ?? c.pos), this.families.kindOf(c.id)?.hue ?? 0, c.body.cells.length, Math.max(1, ...c.body.cells.map(x => Math.hypot(x.x, x.y, x.z)))], i * KIN_STRIDE)
      for (const x of c.body.cells) if (x.tissue !== 'core') kin[i * KIN_STRIDE + 6 + TISSUE_ORDER.indexOf(x.tissue)]++
    })
    const before = this.tolls[0]?.deaths
    const recentDeaths = Object.fromEntries(Object.entries(h.deaths)
      .map(([k, v]) => [k, v - (before?.[k as Death] ?? 0)])) as Record<Death, number>
    return {
      livings: livings(h), newcomers: views.filter(v => v.creature.line).length / Math.max(1, views.length), time: h.time, mode: this.mode, population: views.length,
      generation: h.creatures.reduce((m, c) => Math.max(m, c.generation), 0),
      kinds: this.families.list(h), hues, cells, owners, kin, bodies: new Float32Array(bodies), fresh, food: new Float32Array(h.food.flat()),
      plants: new Float32Array(h.plants.filter(p => !p.buried).flatMap(p => [...p.pos, p.tough])), sand: h.params.sand > 0 || h.plants.some(p => p.buried), buried: new Float32Array(h.plants.filter(p => p.buried).flatMap(p => [p.pos[0], p.pos[2], p.tough])), darters: new Float32Array(h.darters.flatMap(d => [...d.pos, d.speed, ...d.way])), weed: h.params.weed, vents: h.vents(), upheaval: h.upheaval?.kind ?? null, light: h.shining, acid: h.rules.acid ?? 0, current: h.flowing, seasonal: h.seasonal(), surface: h.surface, wall: h.params.wall, contrast: h.params.contrast, scars: h.scars,
      land: h.params.land ? { corners: h.corners(), waterline: h.waterline, dwellers: dwellers(h) } : null, brim: h.brim,
      water: h.waterAt(h.surface / 2), plenty: h.plenty(),
      found: this.finds.found, away: this.away && { ...this.away },
      story: this.chronicle.entries, history: this.history, recentDeaths,
      selected: this.details(views.find(v => v.creature.id === this.watched)),
    }
  }

  private details(v?: { creature: Creature; poses: Pose[] | null }): Details | null {
    if (!v) return null
    const c = v.creature, tissues: Details['tissues'] = {}, kind = this.families.kindOf(c.id)
    for (const cell of c.body.cells) tissues[cell.tissue] = (tissues[cell.tissue] ?? 0) + 1
    return {
      species: kind && { name: kind.name, hue: kind.hue }, id: c.id, generation: c.generation, parent: c.parent, children: c.children, genome: c.genome, age: c.age,
      energy: c.energy, store: c.form.store, temp: c.temp, cells: c.form.cells, adultCells: c.body.cells.length,
      tissues, instincts: c.genome.instincts, pos: v.poses?.[0].pos ?? c.pos,
      wet: c.wet, mood: c.mood, warmth: c.genome.warmth, hatch: c.genome.hatch, invest: c.genome.invest, gape: c.genome.gape,
      swallows: Math.floor(largestPrey(c)), tears: pull(c), digs: dig(c), outruns: this.habitat.params.darters || this.habitat.darters.length ? MARGIN * this.abilities.now(c).speed : 0,
      nearby: nearby(this.habitat, c).length - 1,
    }
  }
}
