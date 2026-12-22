import { beforeAll, expect, test } from 'vitest'
import { FastForward } from '../src/sim/fast.ts'
import { Habitat, type HabitatParams, TANK } from '../src/sim/habitat.ts'
import { Live } from '../src/sim/live.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'
import { UPHEAVALS, type Upheaval } from '../src/sim/upheaval.ts'

beforeAll(initPhysics)
const water = (p: Partial<HabitatParams> = {}, seed = 5) => new Habitat({ ...TANK, founders: 0, light: 0.3, ...p }, seed)
/** A habitat at the height of one kind of upheaval. */
const amid = (kind: Upheaval, p: Partial<HabitatParams> = {}) => {
  const h = water(p)
  h.upheave(kind, 100)
  h.time = 50
  h.weather(0)
  return h
}

test('upheavals come at the asked-for rate, each passes, and none come unless asked for', () => {
  const count = (upheavals: number) => {
    const h = water({ upheavals })
    let n = 0, calm = 0, last = h.upheaval
    for (; h.time < 100_000; h.time++) { h.weather(1); if (h.upheaval && h.upheaval !== last) n++; if (!h.upheaval) calm++; last = h.upheaval }
    return { n, calm }
  }
  const some = count(2)
  // They never overlap, so some are lost to those already under way.
  expect(some.n).toBeGreaterThan(110)
  expect(some.n).toBeLessThan(210)
  expect(some.calm).toBeGreaterThan(50_000)
  expect(count(0)).toEqual({ n: 0, calm: 100_000 })
})

test('every kind of upheaval happens, but darkness only where there is light to lose', () => {
  const kinds = (light: number) => {
    const h = water({ upheavals: 5, light }), seen = new Set<Upheaval>()
    for (; h.time < 60_000; h.time++) { h.weather(1); if (h.upheaval) seen.add(h.upheaval.kind) }
    return seen
  }
  expect([...kinds(0.3)].sort()).toEqual([...UPHEAVALS].sort())
  expect(kinds(0).has('darkness')).toBe(false)
})

test('each upheaval changes what it should, and only while it lasts', () => {
  const calm = water()
  expect(amid('cold snap').waterAt(10)).toBeLessThan(calm.waterAt(10) - 5)
  expect(amid('heat wave').waterAt(10)).toBeGreaterThan(calm.waterAt(10) + 4)
  expect(amid('famine').plenty()).toBeLessThan(0.3)
  expect(amid('feast').plenty()).toBeGreaterThan(2)
  expect(amid('acid rain').rules.acid).toBeGreaterThan(0.005)
  const dark = amid('darkness'), leaf = { form: { leaves: 1 }, pos: [10, 20, 10] } as never
  expect(dark.sunlight([leaf])[0]).toBeLessThan(0.3 * calm.sunlight([leaf])[0])
  for (const kind of UPHEAVALS) {
    const h = amid(kind)
    h.time = 101
    h.weather(1)
    expect(h.upheaval).toBeNull()
    expect([h.waterAt(10), h.plenty(), h.rules.acid]).toEqual([calm.waterAt(10), 1, 0])
  }
})

test('lightning strikes again and again in a thunderstorm', () => {
  const strikes = (kind: Upheaval) => {
    const h = amid(kind)
    let n = 0
    for (let t = 0; t < 30; t++) { h.scars = []; h.storm(1); n += h.scars.length }
    return n
  }
  expect(strikes('thunderstorm')).toBeGreaterThan(1)
  expect(strikes('feast')).toBe(0)
})

test('acid set by hand while acid rain falls outlasts it', () => {
  const h = amid('acid rain')
  h.change({ acid: 0.02 })
  expect(h.rules.acid).toBeGreaterThan(0.02)
  h.time = 101
  h.weather(1)
  expect(h.rules.acid).toBe(0.02)
})

for (const live of [false, true]) test(`upheavals come in ${live ? 'live' : 'fast-forward'}`, () => {
  const h = water({ upheavals: 200, founders: 5 }), l = live ? new Live(h) : null, f = new FastForward(h, new AbilityCache())
  let seen = false
  for (let t = 0; t < 40; t++) { if (l) l.run(1); else f.step(); seen ||= !!h.upheaval }
  l?.dispose()
  expect(seen).toBe(true)
})
