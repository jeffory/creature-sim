import type { Vec3 } from '../sim/growth.ts'
import { KIN_STRIDE } from './session.ts'
import { SIZE } from './scenery.ts'

/**
 * Gathers creatures that are alike and close together into shoals, each drawn as one larger body. It only
 * changes what is drawn: the simulation knows nothing of it.
 */

/** How near two shoals must be to join, and how far from the middle a member may stray. */
const NEAR = 11, FAR = 16
/** How unlike they may be to join and to stay, where 1 is a doubling of size or 0.35 of the body in other tissues. */
const ALIKE = 1.1, STAY = 1.5
/** Milliseconds that they must want to join or part before they do. */
const JOIN_MS = 1500, PART_MS = 3000
const LOOK_MS = 200, EASE_MS = 250, MOST_SCALE = 3
/** Long bodies are not enlarged beyond this reach, or they would lie across everything. */
const REACH = 4.5
/** How much of its reach a body needs to itself, how far a shoal may be moved to give it that, and how often that is tried. */
const ROOM = 0.6, MOST_MOVE = 6, TRIES = 6
/** How close the viewer must come for a shoal to open, and go for it to close. */
const OPEN = 45, SHUT = 52
/** Smaller bodies are too simple to tell apart. */
const TELLING = 5

interface One { id: number; pos: Vec3; hue: number; zone: number; size: number; reach: number; mix: number[] }
interface Shoal { id: number; leader: number; members: Set<number>; open: boolean; centre: Vec3; drawn: Vec3; hue: number; zone: number; size: number; mix: number[] }
/** How a creature is drawn: moved by this much, at this many times its size. */
export interface Place { by: Vec3; scale: number }
export interface Seen {
  /** Where the tank is seen from. */
  eye: Vec3
  selected: number
  /** Whether to move things at once rather than glide. */
  calm: boolean
  /** Whether time runs so fast that nobody can wait to join or part. */
  quick: boolean
  /** Whether to draw everyone where they really are, as when the player is about to strike. */
  apart: boolean
  /** Which part of the tank a place is in. No shoal spans two, such as land and water. */
  zone: (p: Vec3) => number
}
interface Look { pull: number; scale: number; to: Vec3 }

const far = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
/** What most of them are. */
function common(xs: number[]): number {
  const n = new Map<number, number>()
  for (const x of xs) n.set(x, (n.get(x) ?? 0) + 1)
  return [...n].reduce((a, b) => (b[1] > a[1] ? b : a))[0]
}
type Form = Pick<Shoal, 'hue' | 'zone' | 'size' | 'mix'>
function unlike(a: Form, b: Form): number {
  if (a.hue !== b.hue || a.zone !== b.zone) return Infinity
  if (Math.max(a.size, b.size) < Math.log2(TELLING)) return 0
  return Math.max(Math.abs(a.size - b.size), a.mix.reduce((s, x, i) => s + Math.abs(x - b.mix[i]), 0) / 2 / 0.35)
}

/** How many times its size a creature is drawn when it stands for this many. */
const enlarged = (count: number, reach: number) => Math.min(MOST_SCALE, Math.cbrt(count), Math.max(1, REACH / (SIZE * reach)))

export class Shoals {
  private all = new Map<number, Shoal>()
  private of = new Map<number, number>()
  private looks = new Map<number, Look>()
  private since = new Map<string, number>()
  private lookedAt = -Infinity
  private last = -Infinity

  /** Those drawn as one body: who stands for them and how many they are, the largest first. */
  get shown(): { leader: number; count: number }[] {
    return [...this.all.values()].filter(s => !s.open && s.members.size > 1).map(s => ({ leader: s.leader, count: s.members.size })).sort((a, b) => b.count - a.count)
  }
  /** Bodies now seen, counting everyone in an open shoal. */
  get bodies(): number { return [...this.all.values()].reduce((n, s) => n + (s.open ? s.members.size : 1), 0) }

  clear(): void { this.all.clear(); this.of.clear(); this.looks.clear(); this.since.clear(); this.lookedAt = this.last = -Infinity }

  /** Follows everyone to a new frame, and says how each is to be drawn. */
  update(kin: Float32Array, now: number, { eye, selected, calm, quick, apart, zone }: Seen): Map<number, Place> {
    const ones = new Map<number, One>()
    for (let o = 0; o < kin.length; o += KIN_STRIDE) {
      const size = kin[o + 5], pos: Vec3 = [kin[o + 1], kin[o + 2], kin[o + 3]]
      // The core is in every body, so it tells nothing.
      ones.set(kin[o], { id: kin[o], pos, hue: kin[o + 4], zone: zone(pos), size: Math.log2(size), reach: kin[o + 6], mix: Array.from(kin.subarray(o + 7, o + KIN_STRIDE), n => n / size) })
    }
    // After a new start or a long gap everyone finds their place at once.
    // In fast-forward a life is over in a second or two, so nobody can wait there either.
    const fresh = now - this.last > 2000, first = quick || fresh
    this.follow(ones)
    if (fresh || now - this.lookedAt > LOOK_MS) { this.lookedAt = now; this.part(ones, now, first); this.join(now, first) }
    const k = first || calm ? 1 : 1 - Math.exp((this.last - now) / EASE_MS)
    this.last = now
    const places = new Map<number, Place>()
    for (const s of this.all.values()) s.open = apart || s.members.has(selected) || far(s.centre, eye) < (s.open ? SHUT : OPEN)
    const goals = this.spread(ones, zone)
    for (const s of this.all.values()) {
      const goal = goals.get(s) ?? s.centre
      s.drawn = s.drawn.map((x, a) => x + k * (goal[a] - x)) as Vec3
      for (const id of s.members) {
        const l = this.looks.get(id)!, whole = s.open || s.members.size === 1, { pos: own, reach } = ones.get(id)!
        l.scale += k * ((whole ? 1 : id === s.leader ? enlarged(s.members.size, reach) : 0) - l.scale)
        l.pull += k * (Number(!whole) - l.pull)
        // One that left still sets out from where its shoal was.
        if (!whole) l.to = s.drawn
        places.set(id, { by: own.map((x, a) => l.pull * (l.to[a] - x)) as Vec3, scale: l.scale })
      }
    }
    return places
  }

  /** Where to draw each shoal so that large ones do not run through each other: as near to its middle as leaves room. */
  private spread(ones: Map<number, One>, zone: Seen['zone']): Map<Shoal, Vec3> {
    const list = [...this.all.values()].filter(s => !s.open && s.members.size > 1), at = list.map(s => [...s.centre] as Vec3)
    const room = list.map(s => { const { reach } = ones.get(s.leader)!; return ROOM * SIZE * reach * enlarged(s.members.size, reach) })
    const move = (i: number, by: Vec3) => {
      const to = at[i].map((x, a) => x + by[a]) as Vec3
      if (far(to, list[i].centre) <= MOST_MOVE && zone(to) === list[i].zone) at[i] = to
    }
    for (let t = 0; t < TRIES; t++) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const d = far(at[i], at[j]), short = room[i] + room[j] - d
      if (short <= 0) continue
      const way = (d > 0.01 ? at[i].map((x, a) => (x - at[j][a]) / d) : [1, 0, 0]) as Vec3, n = list[i].members.size, m = list[j].members.size
      // The larger one, which stands for more, moves less.
      move(i, way.map(x => x * short * m / (n + m)) as Vec3); move(j, way.map(x => -x * short * n / (n + m)) as Vec3)
    }
    return new Map(list.map((s, i) => [s, at[i]]))
  }

  /** Lets go of the dead, takes in the newly born and finds where each shoal is now. */
  private follow(ones: Map<number, One>): void {
    for (const s of [...this.all.values()]) {
      const lost = this.looks.get(s.leader)
      for (const id of s.members) if (!ones.has(id)) { s.members.delete(id); this.of.delete(id); this.looks.delete(id) }
      if (!s.members.size) { this.all.delete(s.id); continue }
      this.measure(s, ones, lost)
    }
    for (const o of ones.values()) if (!this.of.has(o.id)) { this.looks.set(o.id, { pull: 0, scale: 1, to: o.pos }); this.alone(o) }
  }

  private alone(o: One): void {
    this.all.set(o.id, { id: o.id, leader: o.id, members: new Set([o.id]), open: false, centre: o.pos, drawn: o.pos, hue: o.hue, zone: o.zone, size: o.size, mix: o.mix })
    this.of.set(o.id, o.id)
  }

  private measure(s: Shoal, ones: Map<number, One>, lost?: Look): void {
    const its = [...s.members].map(id => ones.get(id)!), mean = (f: (o: One) => number) => its.reduce((n, o) => n + f(o), 0) / its.length
    s.centre = [0, 1, 2].map(a => mean(o => o.pos[a])) as Vec3
    s.hue = common(its.map(o => o.hue)); s.zone = common(its.map(o => o.zone)); s.size = mean(o => o.size); s.mix = its[0].mix.map((_, i) => mean(o => o.mix[i]))
    if (s.members.has(s.leader)) return
    // The most typical takes over, at the size of the one before.
    s.leader = its.reduce((a, b) => (unlike(b, s) < unlike(a, s) ? b : a)).id
    if (lost && its.length > 1) this.looks.set(s.leader, { ...lost })
  }

  /** Whether something has gone on being so for long enough. */
  private lasts(key: string, so: boolean, ms: number, now: number, seen: Set<string>): boolean {
    if (!so) return false
    seen.add(key)
    if (!this.since.has(key)) this.since.set(key, now)
    return now - this.since.get(key)! >= ms
  }

  private part(ones: Map<number, One>, now: number, first: boolean): void {
    const seen = new Set<string>()
    for (const s of [...this.all.values()]) {
      if (s.members.size === 1) continue
      for (const id of [...s.members]) {
        const o = ones.get(id)!
        if (s.members.size === 1 || !this.lasts(`part ${id}`, unlike(o, s) > STAY || far(o.pos, s.centre) > FAR, first ? 0 : PART_MS, now, seen)) continue
        const before = this.looks.get(s.leader)
        s.members.delete(id)
        this.measure(s, ones, before)
        // A shoal is named after its first member, whose name must not be taken twice.
        if (s.id === id) { this.all.delete(id); s.id = s.leader; this.all.set(s.id, s); for (const m of s.members) this.of.set(m, s.id) }
        this.alone(o)
      }
    }
    for (const key of [...this.since.keys()]) if (key.startsWith('part') && !seen.has(key)) this.since.delete(key)
  }

  private join(now: number, first: boolean): void {
    const seen = new Set<string>(), fits = (a: Shoal, b: Shoal) => far(a.centre, b.centre) < NEAR && unlike(a, b) < ALIKE
    // Joining moves the middle, which may bring others within reach, so at first it goes on until nobody is left to join.
    for (let more = true; more; more = more && first) {
      more = false
      const list = [...this.all.values()], pairs: { a: Shoal; b: Shoal; d: number }[] = []
      for (let i = 0; i < list.length; i++) for (let k = i + 1; k < list.length; k++) if (fits(list[i], list[k])) pairs.push({ a: list[i], b: list[k], d: far(list[i].centre, list[k].centre) })
      for (const { a, b } of pairs.sort((p, q) => p.d - q.d)) {
        const lasted = this.lasts(`join ${Math.min(a.id, b.id)} ${Math.max(a.id, b.id)}`, true, first ? 0 : JOIN_MS, now, seen)
        if (!lasted || !this.all.has(a.id) || !this.all.has(b.id) || !fits(a, b)) continue
        const [big, small] = a.members.size >= b.members.size ? [a, b] : [b, a], n = big.members.size, m = small.members.size, mean = (x: number, y: number) => (n * x + m * y) / (n + m)
        for (const id of small.members) { big.members.add(id); this.of.set(id, big.id) }
        big.centre = big.centre.map((x, a) => mean(x, small.centre[a])) as Vec3
        big.size = mean(big.size, small.size); big.mix = big.mix.map((x, i) => mean(x, small.mix[i]))
        this.all.delete(small.id)
        more = true
      }
    }
    for (const key of [...this.since.keys()]) if (key.startsWith('join') && !seen.has(key)) this.since.delete(key)
  }
}
