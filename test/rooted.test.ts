import { beforeAll, expect, test } from 'vitest'
import { ancestor, type Gene } from '../src/sim/genome.ts'
import type { Vec3 } from '../src/sim/growth.ts'
import { Habitat, type HabitatParams, TANK } from '../src/sim/habitat.ts'
import { born } from '../src/sim/life.ts'
import { Live } from '../src/sim/live.ts'
import { girth } from '../src/sim/plants.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { REACH } from '../src/sim/trial.ts'

beforeAll(initPhysics)
const gene = (g: Partial<Gene>): Gene => ({ parent: 0, dir: 1, size: [1, 1, 1], tissue: 'flesh', repeat: 1, mirror: false, shift: [0, 0], joint: null, ...g })
const BIG = [gene({ size: [3, 3, 3] })], LONG = [gene({ dir: 0, size: [5, 1, 1] })]

/** One creature, sated unless `energy` is given, in a tank where nothing else happens. */
function tank(params: Partial<HabitatParams>, genes: Gene[], pos: Vec3, energy = Infinity): Habitat {
  const h = new Habitat({ ...TANK, founders: 0, foodRate: 0, solid: true, ...params }, 1)
  h.rules = { ...h.rules, mortal: false, fertile: false }
  h.food = []
  const c = born(1, { ...ancestor(), genes }, 1e6, pos)
  while (!c.adult) c.growCell()
  c.energy = Math.min(energy, c.form.store)
  h.creatures.push(c)
  return h
}
/** Where every cell of the only creature is. */
const cells = (l: Live): Vec3[] => {
  const { creature: c, poses } = l.view()[0]
  return c.body.cells.slice(0, c.form.cells).map(x => {
    const { pos: p, rot: q } = poses[x.part], tx = 2 * (q.y * x.z - q.z * x.y), ty = 2 * (q.z * x.x - q.x * x.z), tz = 2 * (q.x * x.y - q.y * x.x)
    return [p[0] + x.x + q.w * tx + q.y * tz - q.z * ty, p[1] + x.y + q.w * ty + q.z * tx - q.x * tz, p[2] + x.z + q.w * tz + q.x * ty - q.y * tx]
  })
}
const nearest = (l: Live, to: Vec3) => Math.min(...cells(l).map(c => Math.hypot(c[0] - to[0], c[1] - to[1], c[2] - to[2])))

test('any plant can be reached by a mouth that it keeps out', () => {
  for (const tough of [1.5, 5, 20, 60]) { expect(girth(tough)).toBeGreaterThan(0.6); expect(girth(tough)).toBeLessThan(REACH - 0.2) }
})

test('a creature eases off a plant it is not eating, unless bodies are not solid', () => {
  for (const [genes, tough] of [[[], 20], [BIG, 60]] as const) for (const solid of [true, false]) {
    const h = tank({ solid }, [...genes], [20, 10, 20]), at: Vec3 = [20.3, 10, 20]
    h.plants = [{ pos: at, tough }]
    const l = new Live(h)
    l.run(3)
    if (solid) expect(nearest(l, at)).toBeGreaterThan(girth(tough) * 0.9); else expect(nearest(l, at)).toBeLessThan(0.7)
    expect(h.deaths.unsound).toBe(0)
    l.dispose()
  }
})

test('a hungry creature still eats a plant it can tear', () => {
  for (const genes of [BIG, [...BIG, gene({ dir: 0, tissue: 'mouth' })]]) {
    const h = tank({}, genes, [20, 10, 20], 5)
    h.plants = [{ pos: [26, 10, 20], tough: 5 }]
    const l = new Live(h)
    for (let t = 0; t < 60 && h.plants.length; t++) { h.creatures[0].energy = 5; l.run(1) }
    expect(h.plants).toHaveLength(0)
    l.dispose()
  }
})

test('things buried in the sand are in nobody\'s way', () => {
  const h = tank({}, [], [20, 0.2, 20])
  h.plants = [{ pos: [20, 0, 20], tough: 20, buried: true }]
  const l = new Live(h)
  l.run(2)
  expect(nearest(l, [20, 0.2, 20])).toBeLessThan(0.3)
  l.dispose()
})

test('weed keeps every cell of a big creature near its edge, and lets a small one in', () => {
  const weed = [{ x: 10, z: 20, r: 5 }], deepest = (l: Live) => Math.min(...cells(l).map(c => Math.hypot(c[0] - 10, c[2] - 20)))
  // Its core is outside, and the rest of it reaches in.
  const big = new Live(tank({ weed }, LONG, [15.2, 10, 20])), small = new Live(tank({ weed }, [], [12, 10, 20]))
  const turned = tank({ weed }, [gene({ dir: 1, size: [5, 1, 1] })], [16, 10, 20]), other = new Live(turned)
  for (const l of [big, small, other]) l.run(3)
  expect(deepest(big)).toBeGreaterThan(3.3)
  expect(deepest(other)).toBeGreaterThan(3.3)
  expect(deepest(small)).toBeLessThan(3)
  for (const l of [big, small, other]) { expect(l.habitat.deaths.unsound).toBe(0); l.dispose() }
})

test('nobody is pushed through the glass by a plant or by weed', () => {
  for (const weed of [[], [{ x: 17, z: 20, r: 3.2 }]]) {
    const h = tank({ wall: true, weed }, BIG, [19.8, 10, 20])
    h.plants = [{ pos: [19.2, 10, 20], tough: 60 }]
    const l = new Live(h)
    for (let t = 0; t < 20; t++) { l.run(0.1); expect(l.view()[0].poses[0].pos[0]).toBeLessThanOrEqual(20) }
    l.dispose()
  }
})
