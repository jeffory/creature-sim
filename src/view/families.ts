import { clock } from './trend.ts'
import type { Genome } from '../sim/genome.ts'
import type { Habitat } from '../sim/habitat.ts'
import type { Creature } from '../sim/life.ts'
import { type Living, livingOf } from './chronicle.ts'

/** Colours for species, told apart from each other and from the water. */
/** Neither the orange nor the blue that stand for the two habitats. */
export const HUES = ['#d1495b', '#1a9c8c', '#c9b21a', '#4f8f2c', '#8a46b0', '#8d9aa0', '#5d4a3a', '#d977b8', '#3b2a66', '#9fc24a']
/** The share of the population that each side of a split must hold, and the fewest creatures. */
const SHARE = 0.1, FEWEST = 5
/** The latest absences of a species that are remembered. */
const MOST_GAPS = 20
/** Seconds that both sides must have held it. */
export const APART = 900
/** How unlike two branches must be: in the share living on light or prey, in doublings of size, or in the share of the body that is of other tissues. */
export const UNLIKE = { living: 0.4, size: 1, tissue: 0.35 }
/** Bodies smaller than this, in cells, are too simple to tell apart: one cell more or less would make another kind. */
const TELLING = 5
/** Species remembered, beyond those still needed. */
const MOST = 30

/** A species as the page shows it. `from` is the species it split from, or 0. */
export interface Kind {
  id: number; /** The same wherever it is sent. */ uid: string; name: string; hue: number; from: number; at: number
  /** When its last member died, or was sent away. */
  gone?: number; left?: boolean
  /** Spells with nobody alive, from which it came back. */
  gaps?: [number, number][]
  alive: number; living: Living; cells: number
}
/** What a creature sent elsewhere shows on arrival. */
export interface Pass { uid: string; name: string }
/** `faint` is one that came back from a spore, but has yet to gain a foothold. Its comings and goings are not news. */
/** `specimen` is the genome of a typical member, and `most` is how many there were at its height. */
type Species = Kind & { uid: string; faint?: boolean; specimen?: Genome; most?: number }
/**
 * A creature that is alive, or left a spore, or from which living branches part. Those between are dropped, and `at` is
 * then when the first of them was born. `since` is when its branch and the rest of its species both became sizeable.
 */
interface Node { parent: number; at: number; species: number; since?: number }
export interface SavedFamilies { key: string; species: Species[]; root: number; nodes: [number, Node][]; past: number[] }

function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  h = Math.imul(h ^ h >>> 15, 2246822507)
  return (h ^ h >>> 13) >>> 0
}
const HEAD = 'Vel Mor Tar Os Lin Pra Cal Ner Quil Sab Dor Fen Hal Ist Jun Kry Lum Myr Nax Pel Rho Syl Thal Umb Ves Wen Xan Yar Zel Bri'.split(' ')
const TAIL = 'ia da su era ora ix una ella is ona ara eth ium ula os ine eda oma us ita'.split(' ')

interface Profile { light: number; prey: number; size: number; tissues: Map<string, number> }
function profile(cs: Creature[]): Profile {
  const fed = cs.filter(c => c.eaten > 0), tissues = new Map<string, number>()
  const share = (way: Living) => fed.filter(c => livingOf(c) === way).length / Math.max(1, fed.length)
  for (const c of cs) for (const x of c.body.cells) if (x.tissue !== 'core') tissues.set(x.tissue, (tissues.get(x.tissue) ?? 0) + 1 / c.body.cells.length / cs.length)
  return { light: share('light'), prey: share('prey'), size: cs.reduce((s, c) => s + Math.log2(c.body.cells.length), 0) / cs.length, tissues }
}
/** How unlike two groups are, where 1 is just enough to be two species. */
export function unlikeness(a: Creature[], b: Creature[]): number {
  const p = profile(a), q = profile(b)
  const tissue = [...new Set([...p.tissues.keys(), ...q.tissues.keys()])].reduce((s, t) => s + Math.abs((p.tissues.get(t) ?? 0) - (q.tissues.get(t) ?? 0)), 0) / 2
  const body = Math.max(p.size, q.size) < Math.log2(TELLING) ? 0 : Math.max(Math.abs(p.size - q.size) / UNLIKE.size, tissue / UNLIKE.tissue)
  return Math.max(Math.abs(p.light - q.light) / UNLIKE.living, Math.abs(p.prey - q.prey) / UNLIKE.living, body)
}

/**
 * Follows who descends from whom in one habitat, and names each branch that lasts and lives differently. Creatures do
 * not mate, so a branch is as near to a species as they come. It only watches: nothing in the simulation may read it.
 */
export class Families {
  private key: string
  private species = new Map<number, Species>()
  /** The species of anyone whose descent is unknown. */
  private root = 0
  private nodes = new Map<number, Node>()
  /** Which creature each genome was first seen in. Spores hatch with the very genome that was put by. */
  private origin = new WeakMap<Genome, number>()

  /** `key` settles the names, so that the same run always gives the same ones. */
  constructor(key: string) { this.key = key }

  /** Takes note of the newly born. Must see every creature before it breeds, so call it at every step. */
  observe(h: Habitat): void {
    for (const c of h.creatures) {
      if (this.nodes.has(c.id)) continue
      const parent = this.nodes.has(c.parent) ? c.parent : c.parent ? 0 : this.origin.get(c.genome) ?? 0, known = this.nodes.get(parent)
      if (!known && !this.root) this.root = this.add(0, h.time).id
      this.nodes.set(c.id, { parent: known ? parent : 0, at: h.time, species: known?.species ?? this.root })
      if (!this.origin.has(c.genome)) this.origin.set(c.genome, c.id)
    }
  }

  /** Finds new species and lost ones, and tells of them. */
  look(h: Habitat): string[] {
    const alive = this.living(h), news: string[] = []
    this.prune(alive, h)
    for (const s of [...this.species.values()]) {
      const members = alive.filter(c => this.nodes.get(c.id)!.species === s.id)
      const made = this.split(s, members, alive.length, h.time)
      if (made) news.push(`${made.name}, which split from ${s.name} at ${clock(made.at)}, is now a species of its own.`)
    }
    for (const s of this.species.values()) {
      const members = alive.filter(c => this.nodes.get(c.id)!.species === s.id)
      s.alive = members.length
      if (members.length) {
        if (s.gone !== undefined) { s.gaps = [...s.gaps ?? [], [s.gone, h.time] as [number, number]].slice(-MOST_GAPS); delete s.gone; delete s.left; s.faint = true }
        if (s.faint && members.length >= FEWEST) { delete s.faint; news.push(`${s.name} returned from a spore.`) }
        const ways: Record<Living, number> = { light: 0, prey: 0, food: 0 }
        for (const c of members) if (c.eaten > 0) ways[livingOf(c)]++
        s.living = (Object.keys(ways) as Living[]).reduce((a, b) => (ways[b] > ways[a] ? b : a), 'food')
        s.cells = members.reduce((n, c) => n + c.body.cells.length, 0) / members.length
        s.most = Math.max(s.most ?? 0, members.length)
        const off = (c: Creature) => Math.abs(c.body.cells.length - s.cells)
        // Once only a few are left, they may no longer be typical.
        if (!s.specimen || members.length >= FEWEST) s.specimen = members.reduce((a, b) => (off(b) < off(a) ? b : a)).genome
      } else if (s.gone === undefined) {
        s.gone = h.time
        // When everyone dies, that is told once.
        if (alive.length && !s.faint) news.push(`${s.name} died out.`)
        delete s.faint
      }
    }
    this.forget()
    return news
  }

  /** The species of a creature, if it has been seen. */
  kindOf(id: number): Kind | undefined { return this.species.get(this.nodes.get(id)?.species ?? 0) }
  /** Every species remembered, with how many of each are alive now. */
  list(h: Habitat): Kind[] { this.count(h); return [...this.species.values()].map(({ faint: _, specimen: __, most: ___, ...k }) => k) }

  pass(id: number): Pass | undefined {
    const s = this.species.get(this.nodes.get(id)?.species ?? 0)
    return s && { uid: s.uid, name: s.name }
  }
  /** Creatures from elsewhere keep their species. One that is already known here is taken up again. */
  admit(h: Habitat, came: readonly Creature[], passes: readonly (Pass | undefined)[]): void {
    came.forEach((c, i) => {
      const pass = passes[i]
      const s = !pass ? this.add(0, h.time) : [...this.species.values()].find(s => s.uid === pass.uid) ?? this.add(0, h.time, pass)
      if (s.gone !== undefined) s.gaps = [...s.gaps ?? [], [s.gone, h.time] as [number, number]].slice(-MOST_GAPS)
      delete s.gone; delete s.left; delete s.faint
      this.root ||= s.id
      this.nodes.set(c.id, { parent: 0, at: h.time, species: s.id })
      this.origin.set(c.genome, c.id)
    })
    this.count(h)
  }
  /** Some were just sent away. A species with nobody left has gone, not died. */
  left(h: Habitat): void {
    this.count(h)
    for (const s of this.species.values()) if (!s.alive && s.gone === undefined) { s.gone = h.time; s.left = true }
  }

  save(h: Habitat): SavedFamilies {
    return structuredClone({ key: this.key, species: [...this.species.values()], root: this.root, nodes: [...this.nodes], past: h.past.map(g => this.origin.get(g) ?? 0) })
  }
  static resume(saved: SavedFamilies, h: Habitat): Families {
    const s = structuredClone(saved), f = new Families(s.key)
    f.root = s.root
    f.species = new Map(s.species.map(x => [x.id, x]))
    f.nodes = new Map(s.nodes)
    s.past.forEach((id, i) => { if (id && h.past[i]) f.origin.set(h.past[i], id) })
    f.observe(h)
    f.count(h)
    return f
  }

  private living(h: Habitat): Creature[] { return h.creatures.filter(c => !h.doomed.has(c.id) && this.nodes.has(c.id)) }
  private count(h: Habitat): void {
    for (const s of this.species.values()) s.alive = 0
    for (const c of this.living(h)) this.species.get(this.nodes.get(c.id)!.species)!.alive++
  }

  private add(from: number, at: number, pass?: Pass): Species {
    const id = Math.max(0, ...this.species.keys()) + 1, names = new Set([...this.species.values()].map(s => s.name))
    let name = pass?.name ?? ''
    for (let i = 0; !name || names.has(name); i++) { const n = hash(`${this.key} ${id} ${at} ${i}`); name = HEAD[n % HEAD.length] + TAIL[Math.floor(n / HEAD.length) % TAIL.length] }
    // The colour fewest of the living have. The long dead do not hold on to theirs.
    // Each habitat begins with one of its own, since two habitats are seen side by side.
    const first = hash(this.key) % HUES.length, used = HUES.map((_, i) => [...this.species.values()].filter(s => s.hue === i).reduce((n, s) => n + (s.gone === undefined ? 100 : 1), 0))
    const s: Species = { id, uid: pass?.uid ?? hash(`${this.key} ${id} ${at}`).toString(36) + name, name, hue: used.map((n, i) => ({ n, i, after: (i - first + HUES.length) % HUES.length })).sort((a, b) => a.n - b.n || a.after - b.after)[0].i, from, at, alive: 0, living: 'food', cells: 1 }
    this.species.set(id, s)
    return s
  }

  /** Names a branch of a species, if one has lasted and lives differently. */
  private split(s: Species, members: Creature[], population: number, now: number): Species | null {
    const least = Math.max(FEWEST, SHARE * population), total = members.length, under = new Map<number, Creature[]>()
    // A species is one piece of the tree, so going up from its members until it ends passes all of it.
    if (total >= least) for (const c of members) {
      for (let id = c.id, n = this.nodes.get(id); n?.species === s.id; id = n.parent, n = this.nodes.get(id)) under.set(id, [...(under.get(id) ?? []), c])
    }
    let best: { id: number; score: number } | null = null
    for (const [id, n] of this.nodes) {
      if (n.species !== s.id) continue
      const size = under.get(id)?.length ?? 0, smaller = Math.min(size, total - size)
      if (smaller >= least) n.since ??= now
      // A brief dip does not undo it.
      else if (smaller < least / 2) delete n.since
      if (n.since === undefined || smaller < least || now - n.since < APART) continue
      const inside = new Set(under.get(id)), score = unlikeness([...inside], members.filter(c => !inside.has(c)))
      if (score >= 1 && (!best || score > best.score)) best = { id, score }
    }
    if (!best) return null
    const made = this.add(s.id, this.nodes.get(best.id)!.since!), branch = new Set<number>()
    // Everyone who descends from it within the species, the dead included.
    for (const id of this.nodes.keys()) {
      for (let at = id; this.nodes.get(at)?.species === s.id; at = this.nodes.get(at)!.parent) if (at === best.id) { branch.add(id); break }
    }
    const smaller = under.get(best.id)!.length <= total / 2
    for (const [id, n] of this.nodes) if (n.species === s.id) { delete n.since; if (branch.has(id) === smaller) n.species = -1 }
    for (const n of this.nodes.values()) if (n.species === -1) n.species = made.id
    return made
  }

  /** Drops all who have no living descendants or spores, and all from whom no branches part. */
  private prune(alive: Creature[], h: Habitat): void {
    const wanted = new Set(alive.map(c => c.id)), keep = new Set<number>(), children = new Map<number, number>()
    for (const g of h.past) { const id = this.origin.get(g); if (id && this.nodes.has(id)) wanted.add(id) }
    for (const w of wanted) for (let id = w; id && !keep.has(id); id = this.nodes.get(id)!.parent) keep.add(id)
    for (const id of this.nodes.keys()) if (!keep.has(id)) this.nodes.delete(id)
    for (const n of this.nodes.values()) children.set(n.parent, (children.get(n.parent) ?? 0) + 1)
    for (const n of this.nodes.values()) {
      for (let p = this.nodes.get(n.parent); p && !wanted.has(n.parent) && children.get(n.parent) === 1; p = this.nodes.get(n.parent)) {
        this.nodes.delete(n.parent)
        if (p.species === n.species) { n.at = p.at; if (p.since !== undefined) n.since = Math.min(p.since, n.since ?? Infinity) }
        n.parent = p.parent
      }
    }
  }

  /** Forgets the longest gone, unless a spore or another species leads back to them. */
  private forget(): void {
    if (this.species.size <= MOST) return
    const needed = new Set([this.root, ...[...this.nodes.values()].map(n => n.species)])
    for (const s of [...this.species.values()].filter(s => s.gone !== undefined && !needed.has(s.id)).sort((a, b) => a.gone! - b.gone!)) {
      if (this.species.size <= MOST) return
      this.species.delete(s.id)
      for (const o of this.species.values()) if (o.from === s.id) o.from = s.from
    }
  }
}
