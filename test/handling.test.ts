import { beforeAll, expect, test } from 'vitest'
import { ancestor } from '../src/sim/genome.ts'
import { bully, pet } from '../src/sim/handling.ts'
import { type Habitat, TANK } from '../src/sim/habitat.ts'
import { born, type Creature, live } from '../src/sim/life.ts'
import { Rng } from '../src/sim/rng.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { Session } from '../src/view/session.ts'

beforeAll(initPhysics)
const REST = { thrust: 0, muscle: 0 }
function one(flee: number, mood = 0): Creature {
  const a = ancestor(), c = born(1, { ...a, instincts: { ...a.instincts, flee } }, 15, [0, 0, 0])
  c.mood = mood
  return c
}
/** Bodily age after a minute of steady mood. */
function worn(mood: number): number {
  const c = one(0.3), rng = new Rng(1)
  for (let t = 0; t < 60; t++) { c.energy = 15; c.mood = mood; live(c, 1, 18, REST, 0, rng, { mortal: false, fertile: false }) }
  return c.wear
}

test('petting calms the bold and frightens the timid', () => {
  const bold = one(0), usual = one(0.3), timid = one(1.5)
  for (const c of [bold, usual, timid]) pet(c)
  expect(bold.mood).toBeGreaterThan(usual.mood)
  expect(usual.mood).toBeGreaterThan(0)
  expect(timid.mood).toBeLessThan(0)
  for (let i = 0; i < 50; i++) { pet(bold); pet(timid) }
  expect([bold.mood, timid.mood]).toEqual([1, -1])
})

test('bullying stresses and does minor harm, never kills, and the timid dodge it more often', () => {
  const hits = (flee: number) => { const rng = new Rng(3); let n = 0; for (let i = 0; i < 400; i++) { const c = one(flee); if (bully(c, rng)) n++; expect(c.mood).toBeLessThan(0) } return n }
  expect(hits(0)).toBe(400)
  expect(hits(1.5)).toBeLessThan(0.5 * hits(0.3))
  expect(hits(3)).toBeGreaterThan(0)
  const c = one(0), rng = new Rng(1)
  bully(c, rng)
  expect(c.energy).toBeLessThan(15)
  expect(c.hurt).toBe(1)
  for (let i = 0; i < 200; i++) bully(c, rng)
  expect(c.energy).toBeGreaterThan(0)
})

test('the calm age more slowly and the stressed faster, at no gain in energy', () => {
  expect(worn(1)).toBeLessThan(0.7 * worn(0))
  expect(worn(-1)).toBeGreaterThan(1.3 * worn(0))
  const [calm, plain] = [1, 0].map(mood => { const c = one(0, mood); live(c, 1, 18, REST, 0, new Rng(1), { mortal: false, fertile: false }); return c.energy })
  expect(calm).toBe(plain)
})

test('the calm breed on a smaller reserve than the stressed', () => {
  const breeds = (mood: number, spare: number) => { const c = one(0, mood); c.energy = c.genome.invest + c.birthCost() + spare; return !!live(c, 0.01, 18, REST, 0, new Rng(1), { mortal: false, fertile: true }).offspring }
  expect([breeds(1, 4), breeds(0, 4), breeds(0, 6), breeds(-1, 6)]).toEqual([true, false, true, false])
})

test('handling is soon forgotten, and never passed on', () => {
  const c = one(0, 1), rng = new Rng(1), genome = JSON.stringify(c.genome)
  for (let t = 0; t < 180; t++) { c.energy = 15; live(c, 1, 18, REST, 0, rng, { mortal: false, fertile: false }) }
  expect(c.mood).toBeLessThan(0.1)
  pet(c); bully(c, rng)
  expect(JSON.stringify(c.genome)).toBe(genome)
  expect(one(0).mood).toBe(0)
})

test('a creature can be handled in live time only, and the page is told its mood', () => {
  const s = new Session({ ...TANK, founders: 5 }, 1), h = (s as unknown as { habitat: Habitat }).habitat, id = h.creatures[0].id
  s.select(id)
  for (const mode of ['paused', 'fast'] as const) { s.setMode(mode); s.handle(id, 'pet'); expect(h.creatures[0].mood).toBe(0) }
  s.setMode('live')
  s.handle(id, 'pet')
  expect(s.frame().selected!.mood).toBeGreaterThan(0)
  s.handle(id, 'bully'); s.handle(id, 'bully'); s.handle(id, 'bully')
  expect(s.frame().selected!.mood).toBeLessThan(0)
  expect(() => s.handle(99999, 'pet')).not.toThrow()
  s.dispose()
})

test('a touch reaches everyone nearby, but nobody further off, through glass or already struck down', () => {
  for (const touch of ['pet', 'bully'] as const) {
    const s = new Session({ ...TANK, founders: 6, wall: true }, 1), h = (s as unknown as { habitat: Habitat }).habitat, [touched, near, far, behind, doomed, edge] = h.creatures
    const put = (c: Creature, x: number, y = 10) => { c.pos = [x, y, 20]; Object.assign(c, { genome: { ...c.genome, instincts: { ...c.genome.instincts, flee: 0 } }, mood: 0 }) }
    put(touched, 18); put(near, 14); put(far, 6); put(behind, 22); put(doomed, 17); put(edge, 18, 15.5)
    h.doomed.add(doomed.id)
    s.setMode('live'); s.select(touched.id)
    expect(s.frame().selected!.nearby).toBe(2)
    s.handle(touched.id, touch)
    for (const c of [touched, near, edge]) expect(Math.sign(c.mood)).toBe(touch === 'pet' ? 1 : -1)
    for (const c of [far, behind, doomed]) expect(c.mood).toBe(0)
    s.dispose()
  }
})
