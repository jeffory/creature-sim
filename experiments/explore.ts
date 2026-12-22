/**
 * One exploratory fast-forward run with any settings. Usage: explore.ts <seed> <seconds> <out.json> '<settings as JSON>'
 * Settings are habitat parameters, plus `weedShare` (floor under weed) and `gape` (founders' mouths).
 * Prints one line: size, variety, survival and what killed creatures in the last quarter.
 */
import { writeFileSync } from 'node:fs'
import { FastForward } from '../src/sim/fast.ts'
import { ancestor } from '../src/sim/genome.ts'
import type { Body } from '../src/sim/growth.ts'
import { Habitat, TANK } from '../src/sim/habitat.ts'
import { Rng } from '../src/sim/rng.ts'
import type { Creature } from '../src/sim/life.ts'
import { bodyTraits, mean, type Traits } from '../src/sim/stats.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'
import { plantWeed } from '../src/sim/weed.ts'

await initPhysics()
const [seed, seconds] = process.argv.slice(2, 4).map(Number), out = process.argv[4]
const { weedShare = 0, gape = 0, ...settings } = JSON.parse(process.argv[5] ?? '{}')
const h = new Habitat({ ...TANK, weed: plantWeed(TANK.size, weedShare, new Rng(seed)), ...settings }, seed, { ...ancestor(), gape })
const f = new FastForward(h, new AbilityCache())

/** A coarse kind of body: how big it is, and which tissue it has most of besides its core. */
function kind(b: Body): string {
  const n = new Map<string, number>()
  for (const c of b.cells) if (c.tissue !== 'core') n.set(c.tissue, (n.get(c.tissue) ?? 0) + 1)
  return `${Math.round(Math.log2(b.cells.length))}${[...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'bare'}`
}
/** Number of equally common kinds that would be as varied as this population. */
function variety(bodies: Body[]): number {
  const n = new Map<string, number>()
  for (const b of bodies) { const k = kind(b); n.set(k, (n.get(k) ?? 0) + 1) }
  return Math.exp(-[...n.values()].reduce((s, v) => s + v / bodies.length * Math.log(v / bodies.length), 0))
}

/** How creatures make their living, by where most of their energy came from. */
function trades(cs: Creature[]): Record<string, number> {
  const n: Record<string, number> = { leaf: 0, prey: 0, drift: 0 }
  for (const c of cs) if (c.eaten > 5) n[c.sunned > 0.5 * c.eaten ? 'leaf' : c.hunted > 0.5 * c.eaten ? 'prey' : 'drift']++
  const total = Math.max(1, Object.values(n).reduce((a, b) => a + b, 0))
  return Object.fromEntries(Object.entries(n).map(([k, v]) => [k, v / total]))
}

/** Those that live beside a vent, and all others: how many, how big, how warm they keep and how well wrapped they are. */
const places = { vent: [0, 0, 0, 0], open: [0, 0, 0, 0] }
function census(): void {
  const vents = h.vents()
  for (const c of h.creatures) {
    const p = places[vents.some(v => Math.hypot(c.pos[0] - v[0], c.pos[2] - v[2]) < 8 && c.pos[1] < 13) ? 'vent' : 'open']
    p[0]++; p[1] += Math.log2(c.body.cells.length); p[2] += c.genome.warmth; p[3] += bodyTraits(c.body).coat
  }
}

/** How the two halves of a habitat differ. */
function halves() {
  const tell = (cs: Creature[]) => {
    const n = Math.max(1, cs.length), avg = (g: (c: Creature) => number) => cs.reduce((s, c) => s + g(c), 0) / n
    return { n: cs.length, cells: +(2 ** avg(c => Math.log2(c.body.cells.length))).toFixed(1), coat: +avg(c => bodyTraits(c.body).coat).toFixed(2), warmth: +avg(c => c.genome.warmth).toFixed(0), leaf: +avg(c => c.body.cells.filter(x => x.tissue === 'leaf').length / c.body.cells.length).toFixed(2), scent: [0, 1, 2].map(k => +avg(c => c.genome.scent[k]).toFixed(2)) }
  }
  const mid = h.params.size[0] / 2
  return { left: tell(h.creatures.filter(c => c.pos[0] <= mid)), right: tell(h.creatures.filter(c => c.pos[0] > mid)) }
}

const history: (Traits & { time: number; population: number; variety: number; largest: number; trades: Record<string, number> })[] = []
let late = { ...h.deaths }, lowest = Infinity
for (let t = 1; t <= seconds && (h.creatures.length || h.params.spores); t++) {
  f.step()
  if (t > 500) lowest = Math.min(lowest, h.creatures.length)
  if (t === Math.floor(seconds * 0.75)) late = { ...h.deaths }
  if (t % 100 === 0 && t > seconds * 0.75) census()
  if (t % 100 === 0 && h.creatures.length) {
    const bodies = h.creatures.map(c => c.body)
    history.push({ time: t, population: bodies.length, variety: variety(bodies), trades: trades(h.creatures), largest: Math.max(...bodies.map(b => b.cells.length)), ...mean(bodies.map(bodyTraits)) })
  }
}
const last = history.filter(x => x.time > seconds * 0.75), alive = h.creatures.length > 0
const avg = (g: (x: typeof history[number]) => number) => last.reduce((s, x) => s + g(x), 0) / Math.max(1, last.length)
const deaths = Object.fromEntries(Object.entries(h.deaths).map(([k, v]) => [k, v - late[k as keyof typeof late]]))
const total = Math.max(1, Object.values(deaths).reduce((a, b) => a + b, 0)), common = new Map<string, { n: number; genome: unknown }>()
for (const c of h.creatures) {
  const k = JSON.stringify(c.body), e = common.get(k)
  if (e) e.n++; else common.set(k, { n: 1, genome: c.genome })
}
const brief = {
  seed, alive, extinctAt: alive ? null : h.time, population: h.creatures.length, lowest,
  cells: +(2 ** avg(x => x.size)).toFixed(2), largest: Math.round(avg(x => x.largest)), variety: +avg(x => x.variety).toFixed(1),
  muscle: +avg(x => x.muscle).toFixed(3), mouths: +avg(x => x.mouths).toFixed(3), flagella: +avg(x => x.flagella).toFixed(3), flesh: +avg(x => x.flesh).toFixed(3), coat: +avg(x => x.coat).toFixed(2),
  upstream: +(h.creatures.reduce((s, c) => s + c.genome.instincts.upstream, 0) / Math.max(1, h.creatures.length)).toFixed(2), across: Math.round(h.creatures.reduce((s, c) => s + c.pos[0], 0) / Math.max(1, h.creatures.length)), deep: Math.round(h.creatures.reduce((s, c) => s + c.pos[1], 0) / Math.max(1, h.creatures.length)),
  living: Object.fromEntries(['leaf', 'prey', 'drift'].map(k => [k, `${Math.round(100 * avg(x => x.trades[k]))}%`])),
  ...(h.params.vents ? { places: Object.fromEntries(Object.entries(places).map(([k, [n, size, warmth, coat]]) => [k, { n: Math.round(n / (seconds / 400)), cells: +(2 ** (size / n)).toFixed(1), warmth: +(warmth / n).toFixed(1), coat: +(coat / n).toFixed(2) }])) } : {}),
  ...(h.params.wall || h.params.contrast ? { halves: halves() } : {}),
  deaths: Object.fromEntries(Object.entries(deaths).filter(([, v]) => v).map(([k, v]) => [k, `${Math.round(100 * v / total)}%`])),
}
if (out) writeFileSync(out, JSON.stringify({ ...brief, settings: process.argv[5], history, bodies: [...common.values()].sort((a, b) => b.n - a.n).slice(0, 6) }))
console.log(JSON.stringify(brief))
