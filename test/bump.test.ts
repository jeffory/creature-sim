import { beforeAll, expect, test } from 'vitest'
import { ancestor, type Gene } from '../src/sim/genome.ts'
import type { Vec3 } from '../src/sim/growth.ts'
import { Habitat, TANK } from '../src/sim/habitat.ts'
import { born } from '../src/sim/life.ts'
import { Live } from '../src/sim/live.ts'
import { initPhysics } from '../src/sim/swim.ts'

beforeAll(initPhysics)
const gene = (g: Partial<Gene>): Gene => ({ parent: 0, dir: 1, size: [1, 1, 1], tissue: 'flesh', repeat: 1, mirror: false, shift: [0, 0], joint: null, ...g })
const BIG = [gene({ size: [3, 3, 3] })]
function tank(solid: boolean, bodies: [Gene[], Vec3][]): Habitat {
  const h = new Habitat({ ...TANK, founders: 0, foodRate: 0, solid }, 1)
  h.rules = { ...h.rules, mortal: false, fertile: false }
  h.food = []
  bodies.forEach(([genes, pos], i) => {
    // Sated, so that they lie still.
    const c = born(i + 1, { ...ancestor(), genes }, 1e6, pos)
    while (!c.adult) c.growCell()
    c.energy = c.form.store
    h.creatures.push(c)
  })
  return h
}
/** The least distance between cells of different creatures. */
function nearest(l: Live): number {
  let least = Infinity
  const cells = l.view().map(({ creature: c, poses }) => c.body.cells.slice(0, c.form.cells).map(x => {
    const { pos: p, rot: q } = poses[x.part], tx = 2 * (q.y * x.z - q.z * x.y), ty = 2 * (q.z * x.x - q.x * x.z), tz = 2 * (q.x * x.y - q.y * x.x)
    return [p[0] + x.x + q.w * tx + q.y * tz - q.z * ty, p[1] + x.y + q.w * ty + q.z * tx - q.x * tz, p[2] + x.z + q.w * tz + q.x * ty - q.y * tx]
  }))
  cells.forEach((a, i) => cells.slice(i + 1).forEach(b => a.forEach(p => b.forEach(q => { least = Math.min(least, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])) }))))
  return least
}

test('solid bodies ease apart, even from the very same spot, and others do not', () => {
  for (const [solid, apart] of [[true, true], [false, false]] as const) {
    const l = new Live(tank(solid, [[[], [20, 10, 20]], [[], [20, 10, 20]], [BIG, [10, 10, 10]], [[], [11, 10, 10]]]))
    l.run(2)
    if (apart) expect(nearest(l)).toBeGreaterThan(0.85); else expect(nearest(l)).toBeLessThan(0.5)
    l.dispose()
  }
})

test('the big one hardly moves for the small one', () => {
  const h = tank(true, [[BIG, [20, 10, 20]], [[], [18, 10, 20]]]), l = new Live(h)
  l.run(2)
  const [big, small] = l.view().map(v => v.poses[0].pos)
  expect(Math.hypot(big[0] - 20, big[1] - 10, big[2] - 20)).toBeLessThan(0.15 * Math.hypot(small[0] - 18, small[1] - 10, small[2] - 20))
  l.dispose()
})

test('a crowd of solid bodies stays sound and inside, with nobody pushed through the wall', () => {
  const h = new Habitat({ ...TANK, size: [16, 12, 12], founders: 60, solid: true, wall: true, foodRate: 20 }, 3), l = new Live(h), side = new Map(h.creatures.map(c => [c.id, h.rightOf(c.pos)]))
  h.rules = { ...h.rules, mortal: false, fertile: false }
  for (let t = 0; t < 20; t++) { for (const c of h.creatures) c.energy = 8; l.run(1) }
  expect(h.deaths.unsound).toBe(0)
  expect(h.creatures).toHaveLength(60)
  for (const c of h.creatures) { expect(h.rightOf(c.pos)).toBe(side.get(c.id)); c.pos.forEach((v, k) => { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(h.params.size[k]) }) }
  l.dispose()
})

test('solid bodies are not pushed through the glass, nor by those behind it', () => {
  const h = tank(true, [[[], [19.8, 10, 20]], [[], [20.2, 10, 20]], [[], [19.9, 10, 30]], [BIG, [18, 10, 30]]]), l = new Live(h)
  h.params.wall = true
  l.run(0.4)
  const [left, right, pinned] = l.view().map(v => v.poses[0].pos)
  expect([left[0], right[0]].map(x => +x.toFixed(1))).toEqual([19.8, 20.2])
  expect(pinned[0]).toBeLessThanOrEqual(20)
  l.dispose()
})

test('a bump does not carry anyone over the downstream edge', () => {
  const h = tank(true, [[[], [39.8, 0.1, 20]], [[gene({ dir: 0, size: [4, 4, 4] })], [35.2, 0.1, 20]]]), l = new Live(h)
  h.params.current = 0.05
  l.run(5)
  expect(h.deaths.swept).toBe(0)
  l.dispose()
})
