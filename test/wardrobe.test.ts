import type { Mesh } from 'three'
import { expect, test } from 'vitest'
import { ancestor } from '../src/sim/genome.ts'
import { COARSE, FINE, Pace } from '../src/view/pace.ts'
import { Wardrobe } from '../src/view/wardrobe.ts'

const genome = ancestor(), shape = () => [{ position: new Float32Array(9), normal: new Float32Array(9), color: new Float32Array(9), index: new Uint32Array([0, 1, 2]) }]
/** Frame data for creatures of one part: id and cells of each. */
const bodies = (...all: [number, number][]) => new Float32Array(all.flatMap(([id, cells]) => [id, cells, 1, 5, 6, 7, 0, 0, 0, 1]))

test('creatures are bare until their looks are made, and then stay dressed while they grow', () => {
  const w = new Wardrobe(1)
  w.meet([{ id: 1, genome }])
  expect([...w.pose(bodies([1, 2])).bare]).toEqual([1])
  const job = w.next(5, 0)!
  expect([job.count, job.detail]).toEqual([2, 5])
  // It is not asked for twice.
  expect(w.next(5, 0)).toBeNull()
  w.fit(job, shape())
  expect(w.pose(bodies([1, 2])).bare.size).toBe(0)
  expect(w.group.children[0].position.toArray()).toEqual([5, 6, 7])
  // One cell more needs a new shape, and the old one is worn until it comes.
  expect(w.pose(bodies([1, 3])).bare.size).toBe(0)
  expect(w.next(5, 0)!.count).toBe(3)
  expect(w.group.children).toHaveLength(1)
})

test('the watched come first, then the bare, then the largest', () => {
  const w = new Wardrobe(1)
  w.meet([{ id: 1, genome }])
  w.pose(bodies([1, 4]))
  w.fit(w.next(5, 0)!, shape())
  w.meet([2, 3, 4].map(id => ({ id, genome })))
  w.pose(bodies([1, 9], [2, 3], [3, 5], [4, 1]))
  expect([w.next(5, 4), w.next(5, 4), w.next(5, 4), w.next(5, 4)].map(j => j!.count)).toEqual([1, 5, 3, 9])
})

test('the dead are cleared away, and shapes that arrive too late for them are dropped', () => {
  const w = new Wardrobe(1)
  w.meet([{ id: 1, genome }, { id: 2, genome }])
  w.pose(bodies([1, 1], [2, 1]))
  const a = w.next(5, 0)!, b = w.next(5, 0)!
  w.fit(a, shape())
  let freed = 0
  ;(w.group.children[0] as Mesh).geometry.addEventListener('dispose', () => freed++)
  w.pose(bodies([2, 1]))
  expect(w.group.children).toHaveLength(0)
  expect(freed).toBe(1)
  // A new tank may use the same number for someone else.
  w.meet([{ id: 2, genome: { ...genome, gape: 1 } }])
  w.fit(b, shape())
  expect(w.group.children).toHaveLength(0)
  expect(w.pose(bodies([2, 1])).bare.has(2)).toBe(true)
})

test('it says when it has never heard of somebody, and makes everything again at another detail', () => {
  const w = new Wardrobe(1)
  expect(w.pose(bodies([7, 1])).unknown).toBe(true)
  w.meet([{ id: 7, genome }])
  expect(w.pose(bodies([7, 1])).unknown).toBe(false)
  w.fit(w.next(5, 0)!, shape())
  expect(w.next(5, 0)).toBeNull()
  expect(w.next(3, 0)!.detail).toBe(3)
})

/** Draws at a steady gap for some time, and returns the detail at the end and the time it got to. */
function run(p: Pace, from: number, gap: number, ms: number): [number, number] {
  let detail = FINE, t = from
  for (; t < from + ms; t += gap) detail = p.beat(t)
  return [detail, t]
}

test('detail drops only when slowness lasts, and not while the page is hidden', () => {
  expect(run(new Pace(), 0, 16.7, 10000)[0]).toBe(FINE)
  expect(run(new Pace(), 0, 40, 2000)[0]).toBe(FINE)
  expect(run(new Pace(), 0, 40, 4000)[0]).toBe(COARSE)
  const p = new Pace()
  run(p, 0, 16.7, 1000)
  expect(p.beat(60000)).toBe(FINE)
  expect(run(p, 60016, 16.7, 4000)[0]).toBe(FINE)
})

test('detail comes back after a busy moment, and later each time that it fails', () => {
  const p = new Pace(), wait = (from: number) => { let t = from; while (p.beat(t) === COARSE && t < from + 600_000) t += 16.7; return t - from }
  let [detail, t] = run(p, 0, 40, 4000)
  expect(detail).toBe(COARSE)
  const first = wait(t)
  expect(first).toBeGreaterThan(8000)
  expect(first).toBeLessThan(30000);
  [detail, t] = run(p, t + first, 40, 7000)
  expect(detail).toBe(COARSE)
  expect(wait(t)).toBeGreaterThan(1.7 * first)
})

test('detail that makes no difference is not given up for long', () => {
  // A screen that only ever shows 30 pictures a second.
  const p = new Pace()
  let coarse = 0, all = 0
  for (let t = 0; t < 300_000; t += 1000 / 30) { all++; if (p.beat(t) === COARSE) coarse++ }
  expect(coarse / all).toBeLessThan(0.15)
  expect(p.beat(300_000)).toBe(FINE)
})

test('being described again undresses nobody, and the dead are forgotten even if nothing is drawn', () => {
  const w = new Wardrobe(1)
  w.meet([{ id: 1, genome }], bodies([1, 1]))
  w.pose(bodies([1, 1]))
  w.fit(w.next(5, 0)!, shape())
  w.meet([{ id: 1, genome: structuredClone(genome) }], bodies([1, 1]))
  expect(w.pose(bodies([1, 1])).bare.size).toBe(0)
  w.meet([{ id: 2, genome }], bodies([2, 1]))
  expect(w.known).toBe(1)
})
