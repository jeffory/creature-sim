import type { Habitat, Meal } from '../sim/habitat.ts'
import type { Creature } from '../sim/life.ts'
import type { Tissue } from '../sim/tissue.ts'
import type { Upheaval } from '../sim/upheaval.ts'

/** Handfuls of food less than this many seconds apart count as one feeding. */
const FEEDING = 60, FULL = 'The water holds no more loose food.'
const FED: Record<Meal, [string, string]> = { loose: ['You dropped in ', ' pieces of food.'], plants: ['You put in ', ' plants.'], darters: ['You let in ', ' darters.'], buried: ['You buried ', ' pieces of food.'] }
/** `cause` marks what was done to a habitat, rather than what came of it. If that went on for a while, it began at `since`. */
export interface Entry { time: number; text: string; cause?: boolean; since?: number }
export type Living = 'light' | 'prey' | 'food'

const MOST = 100
/** Share of creatures that must carry a feature for it to have caught on, and the fewest creatures that count as a crowd. */
const COMMON = 0.3, CROWD = 10
const MILESTONES = [5, 10, 20, 40, 80]
/** A crash is a fall by half within this many seconds. */
const CRASH_SECONDS = 120

/** Core and flesh are too plain to be news. */
const FEATURES: Partial<Record<Tissue, string>> = {
  muscle: 'Muscles', flagellum: 'Flagella', mouth: 'Extra mouths', insulation: 'Insulation', leaf: 'Leaves', armour: 'Armour', spike: 'Spikes', eye: 'Eyes',
}
const LIVINGS: Record<Living, string> = { light: 'light', prey: 'each other', food: 'food and plants' }

/** What a creature that has eaten has lived on most. */
export const livingOf = (c: Creature): Living => (c.sunned > c.eaten / 2 ? 'light' : c.hunted > c.eaten / 2 ? 'prey' : 'food')
/** What each creature has lived on most. */
export function livings(h: Habitat): Record<Living, number> {
  const n = { light: 0, prey: 0, food: 0 }
  for (const c of h.creatures) if (c.eaten > 0) n[livingOf(c)]++
  return n
}

/** How many live on dry land, leaving out those the tide has stranded. */
export const dwellers = (h: Habitat): number => (h.params.land ? h.creatures.filter(c => h.ashore(c.pos) && c.genome.instincts.ashore > 0.05).length : 0)
/** Shares of a population ashore that are news. */
const LANDED = 0.1, MOSTLY = 0.55

/** Tells the story of one habitat: what evolved, what went wrong and what the player did. */
export class Chronicle {
  entries: Entry[] = []
  private common = new Set<Tissue>()
  private milestone = 0
  private living: Living = 'food'
  private alive = true
  /** Population over the last couple of minutes. */
  private recent: { time: number; n: number }[] = []
  private trial: { kind: Upheaval; from?: number; until: number; before: number; low: number; high: number } | null = null
  private slider = ''
  /** Whether a line of newcomers lives here, and whether it has taken over. */
  private newcomers: 'none' | 'here' | 'over' = 'none'
  /** How far life has got ashore. */
  private landed: 'none' | 'some' | 'most' = 'none'

  save(): object { return structuredClone({ entries: this.entries, common: [...this.common], milestone: this.milestone, living: this.living, alive: this.alive, recent: this.recent, trial: this.trial, newcomers: this.newcomers, landed: this.landed }) }
  static resume(saved: any): Chronicle {
    const { common, ...rest } = structuredClone(saved)
    return Object.assign(new Chronicle(), rest, { common: new Set(common) })
  }

  /** Notes whatever is new since the last look. */
  watch(h: Habitat): void {
    const n = h.creatures.length
    this.weather(h, n)
    if (!n) {
      this.newcomers = 'none'
      if (this.alive) this.add(h, 'The population died out.')
      this.alive = false
      this.common.clear(); this.milestone = 0; this.living = 'food'; this.landed = 'none'; this.recent = []
      return
    }
    if (!this.alive) { this.alive = true; this.add(h, 'Life returned from a spore.') }
    this.lineage(h, n)
    this.crash(h, n)
    this.features(h, n)
    if (n >= CROWD) { this.size(h, n); this.ways(h); this.shore(h, n) }
  }

  changed(h: Habitat, name: string, value: string): void {
    // Dragging a slider reports every step; only where it ends up matters.
    if (this.slider === name) this.entries.pop()
    this.cause(h, `${name} set to ${value}.`)
    this.slider = name
  }

  sent(h: Habitat, n: number, left: readonly Creature[]): void {
    this.cause(h, n === 1 ? 'One creature was sent to the other habitat.' : `${n} creatures were sent to the other habitat.`)
    // Those sent away are not dead, so nothing that follows may count them as lost.
    this.recent = []
    if (this.trial) { this.trial.before -= n; this.trial.low -= n; this.trial.high -= n }
    for (const t of this.common) if (!left.some(c => c.body.cells.some(x => x.tissue === t))) this.common.delete(t)
    if (!left.some(c => c.line)) this.newcomers = 'none'
    if (!left.length) this.alive = false
  }

  /** `natives` is how many already lived here. */
  arrived(h: Habitat, n: number, natives: number): void {
    if (!n) return
    this.cause(h, n === 1 ? 'A newcomer arrived from the other habitat.' : `${n} newcomers arrived from the other habitat.`)
    // Newcomers to an empty habitat bring it back to life; that needs no second telling.
    // Where nobody lived, there is nobody to take over from.
    if (this.newcomers === 'none') this.newcomers = natives ? 'here' : 'over'
    this.alive = true
  }

  /** `n` of a species were brought back from the fossil record. */
  returned(h: Habitat, n: number, name: string, natives: number): void {
    this.cause(h, `${n} ${name} were brought back from the fossil record.`)
    if (this.newcomers === 'none') this.newcomers = natives ? 'here' : 'over'
    this.alive = true
  }

  putBack(h: Habitat): void { this.cause(h, 'Settings put back.') }

  struck(h: Habitat, killed: number): void { this.cause(h, killed ? `Your lightning killed ${killed}.` : 'Your lightning hit nobody.'); this.recent = [] }

  /** Handfuls given in quick succession are told as one. */
  fed(h: Habitat, pieces: number, meal: Meal = 'loose'): void {
    const [start, end] = FED[meal], last = this.entries.at(-1)
    const before = last && h.time - last.time < FEEDING && last.text.startsWith(start) ? parseInt(last.text.slice(start.length)) : 0
    if (!pieces) { if (last?.text !== FULL) this.add(h, FULL); return }
    if (before) this.entries.pop()
    const n = before + pieces
    this.cause(h, start + n + (n === 1 ? end.replace('pieces', 'piece') : end), before ? last!.since ?? last!.time : undefined)
  }

  /** News from elsewhere that belongs in the story. */
  tell(h: Habitat, text: string): void { this.add(h, text) }

  private cause(h: Habitat, text: string, since?: number): void { this.add(h, text, { cause: true, ...(since === undefined ? {} : { since }) }) }

  private add(h: Habitat, text: string, more: Partial<Entry> = {}): void {
    this.slider = ''
    this.entries.push({ time: h.time, text, ...more })
    if (this.entries.length > MOST) this.entries.shift()
  }

  private weather(h: Habitat, n: number): void {
    const now = h.upheaval, t = this.trial
    if (t) { t.low = Math.min(t.low, n); t.high = Math.max(t.high, n) }
    if (t && now?.kind === t.kind && now.until === t.until) return
    if (t && t.before > 0) {
      const spell = `A ${t.kind}`.replace(/^A (?=[aeiou])/, 'An ').replace('An acid', 'Acid').replace('A darkness', 'Darkness')
      if (t.kind === 'feast') this.cause(h, t.high > 1.2 * t.before ? `${spell} raised the population from ${t.before} to ${t.high}.` : `${spell} passed without much gain.`, t.from)
      else this.cause(h, t.low < 0.8 * t.before ? `${spell} cut the population from ${t.before} to ${t.low}.` : `${spell} passed without much harm.`, t.from)
      // What it did is told; the fall must not be told again as a crash.
      this.recent = []
    }
    const before = this.recent.at(-1)?.n ?? n
    this.trial = now ? { kind: now.kind, from: now.from, until: now.until, before, low: n, high: n } : null
  }

  private lineage(h: Habitat, n: number): void {
    if (this.newcomers === 'none') return
    const line = h.creatures.filter(c => c.line), share = line.filter(c => c.parent).length / n
    if (!line.length) { this.newcomers = 'none'; this.add(h, 'The line of the newcomers died out.') }
    else if (this.newcomers === 'here' && n >= CROWD && share > 0.6) { this.newcomers = 'over'; this.add(h, 'Descendants of the newcomers took over.') }
  }

  private crash(h: Habitat, n: number): void {
    this.recent.push({ time: h.time, n })
    while (this.recent[0].time < h.time - CRASH_SECONDS) this.recent.shift()
    if (this.trial) return
    const most = this.recent.reduce((a, b) => (b.n > a.n ? b : a)).n
    if (most >= 2 * CROWD && n < most / 2) { this.add(h, `The population crashed from ${most} to ${n}.`); this.recent = [{ time: h.time, n }] }
  }

  private features(h: Habitat, n: number): void {
    const carriers = new Map<Tissue, number>()
    for (const c of h.creatures) for (const t of new Set(c.body.cells.map(x => x.tissue))) carriers.set(t, (carriers.get(t) ?? 0) + 1)
    for (const [tissue, name] of Object.entries(FEATURES) as [Tissue, string][]) {
      const has = carriers.get(tissue) ?? 0
      if (!this.common.has(tissue) && n >= CROWD && has >= COMMON * n) { this.common.add(tissue); this.add(h, `${name} became common.`) }
      if (this.common.has(tissue) && !has) { this.common.delete(tissue); this.add(h, `${name} died out.`) }
    }
  }

  private size(h: Habitat, n: number): void {
    const cells = h.creatures.reduce((s, c) => s + c.body.cells.length, 0) / n
    let passed = 0
    while (this.milestone < MILESTONES.length && cells >= MILESTONES[this.milestone]) passed = MILESTONES[this.milestone++]
    if (passed) this.add(h, `Bodies reached ${passed} cells on average.`)
  }

  private shore(h: Habitat, n: number): void {
    const ashore = dwellers(h)
    if (this.landed === 'none' && ashore >= LANDED * n) { this.landed = 'some'; this.add(h, 'Life left the water and settled on land.') }
    else if (this.landed === 'some' && ashore > MOSTLY * n) { this.landed = 'most'; this.add(h, 'Most creatures now live on land.') }
    else if (this.landed !== 'none' && !ashore) { this.landed = 'none'; this.add(h, 'Nobody lives on land any more.') }
  }

  private ways(h: Habitat): void {
    const n = livings(h), total = n.light + n.prey + n.food
    for (const way of ['light', 'prey', 'food'] as const) {
      // Well over half, so that a population near the line does not go back and forth.
      if (way !== this.living && n[way] > 0.6 * total) { this.living = way; this.add(h, `Most creatures now live on ${LIVINGS[way]}.`) }
    }
  }
}
