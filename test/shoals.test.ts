import { expect, test } from 'vitest'
import { KIN_STRIDE } from '../src/view/session.ts'
import { type Seen, Shoals } from '../src/view/shoals.ts'

/** Ten cells, `leaf` of them leaf and the others mouth. */
const kin = (all: { id: number; x: number; leaf?: number }[]) => new Float32Array(all.flatMap(({ id, x, leaf = 0 }) => {
  const c = new Array(KIN_STRIDE).fill(0)
  c.splice(0, 7, id, x, 5, 5, 0, 10, 2)
  c[10] = 9 - leaf; c[12] = leaf
  return c
}))
const seen: Seen = { eye: [0, 0, 500], selected: 0, calm: false, quick: false, apart: false, zone: () => 0 }
const five = [1, 2, 3, 4, 5].map(id => ({ id, x: id }))
const sizes = (s: Shoals) => s.shown.map(x => x.count).sort()
/** Follows the same creatures for some seconds, as the page would. */
const watch = (s: Shoals, k: Float32Array, from: number, seconds: number, over: Partial<Seen> = {}) => { let p; for (let t = 0; t <= seconds * 1000; t += 33) p = s.update(k, from + t, { ...seen, ...over }); return p! }

test('creatures alike and close together are drawn as one, which stands for them all', () => {
  const s = new Shoals(), places = watch(s, kin(five), 0, 3)
  expect(sizes(s)).toEqual([5])
  expect([...places.values()].filter(p => p.scale > 0.03)).toHaveLength(1)
})

test('one born different stays out, and one born alike joins', () => {
  const s = new Shoals()
  watch(s, kin(five), 0, 3)
  watch(s, kin([...five, { id: 6, x: 3, leaf: 9 }, { id: 7, x: 3 }]), 3033, 4)
  expect(sizes(s)).toEqual([6]); expect(s.bodies).toBe(2)
})

test('one that strays leaves, but not at once', () => {
  const s = new Shoals(), strayed = kin([...five.slice(0, 4), { id: 5, x: 38 }])
  watch(s, kin(five), 0, 3)
  watch(s, strayed, 3033, 1)
  expect(sizes(s)).toEqual([5])
  watch(s, strayed, 4066, 4)
  expect(sizes(s)).toEqual([4]); expect(s.bodies).toBe(2)
})

test('choosing a member opens its shoal, and the death of whoever stands for it does not end it', () => {
  const s = new Shoals()
  watch(s, kin(five), 0, 3)
  const lead = s.shown[0].leader
  watch(s, kin(five.filter(c => c.id !== lead)), 3033, 1)
  expect(sizes(s)).toEqual([4])
  const places = watch(s, kin(five.filter(c => c.id !== lead)), 4066, 3, { selected: lead === 1 ? 2 : 1 })
  expect(sizes(s)).toEqual([]); expect([...places.values()].every(p => p.scale > 0.9)).toBe(true)
})

test('no shoal spans land and water, and it parts when the tide comes between', () => {
  const s = new Shoals(), all = kin(five), shore = (at: number) => ({ zone: (p: [number, number, number]) => Number(p[0] > at) })
  watch(s, all, 0, 3, shore(2.5))
  expect(sizes(s)).toEqual([2, 3])
  watch(s, all, 3033, 6, shore(1.5))
  expect(sizes(s)).toEqual([4])
})

test('everyone is where they really are while the player aims, and in fast-forward nobody waits to join', () => {
  const s = new Shoals()
  watch(s, kin(five), 0, 3)
  const places = watch(s, kin(five), 3033, 3, { apart: true })
  expect([...places.values()].every(p => p.scale > 0.9 && Math.hypot(...p.by) < 0.1)).toBe(true)
  watch(s, kin([...five, { id: 6, x: 3 }]), 6066, 0.3, { quick: true })
  expect(sizes(s)).toEqual([6])
})

test('large shoals in the same place are drawn beside each other, but not across the waterline', () => {
  const many = (from: number, leaf: number) => Array.from({ length: 27 }, (_, i) => ({ id: from + i, x: 5, leaf })), both = kin([...many(1, 0), ...many(101, 9)])
  const apart = (over: Partial<Seen>) => { const s = new Shoals(), places = watch(s, both, 0, 4, over), [a, b] = s.shown.map(x => places.get(x.leader)!.by); return { gap: Math.hypot(...a.map((x, i) => x - b[i])), a, b } }
  expect(apart({}).gap).toBeGreaterThan(4)
  const wet = apart({ zone: p => Number(p[0] > 5.5) })
  expect(Math.max(wet.a[0], wet.b[0])).toBeLessThanOrEqual(0.5)
})
