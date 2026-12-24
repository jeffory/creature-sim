import { beforeAll, describe, expect, test } from 'vitest'
import { FastForward } from '../src/sim/fast.ts'
import { ancestor, type Gene, type Genome } from '../src/sim/genome.ts'
import { grow, type Vec3 } from '../src/sim/growth.ts'
import { Habitat, type HabitatParams, MOST_LAND, TANK } from '../src/sim/habitat.ts'
import { born, type Creature, live } from '../src/sim/life.ts'
import { Live } from '../src/sim/live.ts'
import { physique } from '../src/sim/physique.ts'
import { Rng } from '../src/sim/rng.ts'
import { pack, unpack } from '../src/sim/save.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache, runCrawl } from '../src/sim/trial.ts'
import { Chronicle } from '../src/view/chronicle.ts'
import { heightAt } from '../src/view/scenery.ts'
import { Session } from '../src/view/session.ts'

beforeAll(initPhysics)
const gene = (g: Partial<Gene>): Gene => ({ parent: 0, dir: 1, size: [1, 1, 1], tissue: 'flesh', repeat: 1, mirror: false, shift: [0, 0], joint: null, ...g })
const still = { food: 0, comfort: 0, hunt: 0, flee: 0, restraint: 0, light: 0, upstream: 0, ashore: 0 }
const beach = (more: Partial<HabitatParams> = {}, seed = 1) => new Habitat({ ...TANK, land: 0.4, ...more }, seed)
function put(h: Habitat, id: number, pos: Vec3, genes: Gene[] = [], instincts: Partial<Genome['instincts']> = {}, energy = 20): Creature {
  const c = born(id, { ...ancestor(), genes, instincts: { ...still, ...instincts } }, energy, pos)
  while (!c.adult) c.growCell()
  h.creatures.push(c)
  return c
}
const run = (h: Habitat, speed: 'live' | 'fast', seconds: number, each = () => {}) => {
  const l = speed === 'live' ? new Live(h) : null, f = new FastForward(h, new AbilityCache())
  for (let t = 0; t < seconds; t++) { if (l) l.run(1); else f.step(); each() }
  l?.settle(); l?.dispose()
}
const legs = gene({ dir: 1, tissue: 'muscle', joint: { axis: 1, freq: 2, amp: 0.9, phase: 0 } })

test('the ground rises from the floor, meets the water at the shore, and climbs gently inland', () => {
  const h = beach()
  expect(h.surface).toBe(12)
  expect(h.ground(0)).toBe(0)
  expect(h.ground(24)).toBeCloseTo(12)
  expect(h.waterline).toBeCloseTo(24)
  expect(h.ground(40)).toBeGreaterThan(14)
  for (let x = 0; x < 40; x++) expect(h.ground(x + 1)).toBeGreaterThanOrEqual(h.ground(x))
  expect(new Habitat(TANK, 1).waterline).toBe(Infinity)
})

test('the volume of water adds up, and shrinks as the tide goes out', () => {
  const h = beach({ tide: 0.5, tideLength: 400 }), sum = () => { let v = 0; for (let x = 0.005; x < 40; x += 0.01) v += Math.max(0, h.surface - h.ground(x)) * 0.01 * 40; return v }
  expect(h.volume()).toBeCloseTo(sum(), -1)
  expect(h.volume(0, 15) + h.volume(15, 40)).toBeCloseTo(h.volume(), 3)
  h.time = 200
  expect(h.surface).toBeCloseTo(6)
  expect(h.volume()).toBeCloseTo(sum(), -1)
  expect(h.waterline).toBeLessThan(10)
  h.time = 100
  expect(h.ground(h.waterline)).toBeCloseTo(h.surface)
})

test('food falls on land and in water alike, and neither fills the other', () => {
  const h = beach({ founders: 0, plants: 0.3, sand: 0.2, darters: 0.2 })
  h.addFood(2000)
  const dry = h.food.filter(p => h.ashore(p))
  expect(dry.length).toBe(120)
  expect(h.food.length).toBe(300)
  for (const p of dry) expect(p[1]).toBeCloseTo(h.ground(p[0]))
  for (const p of [...h.food, ...h.plants.map(p => p.pos), ...h.darters.map(d => d.pos)]) expect(p[1]).toBeGreaterThanOrEqual(h.ground(p[0]) - 1e-9)
  for (const d of h.darters) expect(h.ashore(d.pos)).toBe(false)
  expect(h.plants.some(p => p.buried && h.ashore(p.pos))).toBe(true)
  for (const p of h.plants) expect(h.dry(p.pos)).toBe(false)
})

test('life begins in the water', () => { for (let seed = 1; seed < 8; seed++) for (const c of beach({ land: MOST_LAND }, seed).creatures) expect(c.pos[0]).toBeLessThan(16) })

describe('drying', () => {
  const dryFor = (genes: Gene[]) => {
    const c = born(1, { ...ancestor(), genes }, 40, [0, 0, 0])
    while (!c.adult) c.growCell()
    let t = 0
    for (; t < 5000; t++) { c.energy = 30; if (live(c, 1, 25, { thrust: 0, muscle: 0 }, 0, new Rng(1), { mortal: true, fertile: false }, true).death === 'dried') return t; c.wear = 0 }
    return t
  }
  test('bare cells dry fastest, big bodies slower, and armour holds water in', () => {
    const bare = dryFor([]), big = dryFor([gene({ size: [3, 3, 3] })]), shelled = dryFor([gene({ size: [3, 3, 3], tissue: 'armour' })])
    expect(bare).toBeGreaterThan(60); expect(bare).toBeLessThan(160)
    expect(big).toBeGreaterThan(2 * bare)
    expect(shelled).toBeGreaterThan(2 * big)
  })
  test('in the water nobody dries, and the dry soak it up again', () => {
    const c = born(1, ancestor(), 40, [0, 0, 0])
    c.wet = 0.1; c.homing = 1
    for (let t = 0; t < 10; t++) live(c, 1, 25, { thrust: 0, muscle: 0 }, 0, new Rng(1))
    expect(c.wet).toBe(1); expect(c.homing).toBe(0)
  })
})

for (const speed of ['live', 'fast'] as const) describe(speed, () => {
  const quiet = { founders: 0, foodRate: 0 }
  const safe = (h: Habitat) => { h.rules = { ...h.rules, mortal: false, fertile: false }; h.food = [] }

  test('only the willing leave the water for food', () => {
    const eaten = (ashore: number) => {
      const h = beach(quiet)
      safe(h)
      h.food = Array.from({ length: 10 }, (_, i) => [25.5, h.ground(25.5), 16 + i] as Vec3)
      for (let i = 0; i < 5; i++) put(h, i + 1, [21, 11, 16 + 2 * i], [], { food: 1, ashore }, 15)
      run(h, speed, 60, () => { for (const c of h.creatures) c.energy = 10 })
      return 10 - h.food.length
    }
    expect(eaten(0)).toBe(0)
    expect(eaten(1)).toBeGreaterThan(3)
  })

  test('whoever has dried as much as it dares goes back to the water', () => {
    const h = beach(quiet)
    safe(h)
    const c = put(h, 1, [25.5, 13, 20], [], { food: 1, ashore: 0.3 })
    c.wet = 0.6
    let wettest = 0
    run(h, speed, 60, () => { if (!h.ashore(c.pos)) wettest = Math.max(wettest, c.wet) })
    expect(wettest).toBeGreaterThan(0.95)
  })

  test('nothing sinks into the ground or walks off the edge', () => {
    const h = beach({ founders: 0, foodRate: 8, tide: 0.5, tideLength: 60 })
    h.rules = { ...h.rules, mortal: false, fertile: false }
    for (let i = 0; i < 12; i++) put(h, i + 1, [20 + i, h.ground(20 + i) + 3, 3 * i + 2], i % 2 ? [legs, gene({ dir: 0, size: [2, 1, 1] })] : [], { food: 1, ashore: 1 })
    run(h, speed, 40, () => { for (const c of h.creatures) { c.energy = 10; expect(c.pos[1]).toBeGreaterThan(h.ground(c.pos[0]) - 0.6); expect(c.pos[0]).toBeLessThanOrEqual(40) } })
    expect(h.creatures).toHaveLength(12)
  })

  test('buried and rooted food on land can be got at by those with the strength', () => {
    const h = beach(quiet)
    safe(h)
    h.plants = [{ pos: [28, h.ground(28), 20], tough: 5, buried: true }, { pos: [28, h.ground(28), 22], tough: 1.6 }]
    put(h, 1, [29, h.ground(29) + 1, 21], [legs, gene({ dir: 0, tissue: 'mouth' })], { food: 1, ashore: 1 }, 10)
    // Fast-forward goes by averages, so two lone plants take it longer.
    run(h, speed, speed === 'live' ? 60 : 600, () => { h.creatures[0].energy = 6; h.creatures[0].wet = 1 })
    expect(h.plants).toHaveLength(0)
  })
})

test('muscle crawls faster than a bare cell, and a tail is no use on land', () => {
  const speed = (genes: Gene[]) => runCrawl(grow({ ...ancestor(), genes })).speed
  const bare = speed([]), muscled = speed([legs]), tailed = speed([gene({ tissue: 'flagellum' })])
  expect(bare).toBeGreaterThan(0.1)
  expect(muscled).toBeGreaterThan(1.3 * bare)
  expect(tailed).toBeLessThan(bare)
})

test('raising land under a living habitat lifts everyone clear of it, and lowering it drops them in the water', () => {
  const h = new Habitat({ ...TANK, founders: 20 }, 1), l = new Live(h)
  l.run(1); h.change({ land: 0.5 }); l.run(3)
  expect(h.creatures.length).toBeGreaterThan(10)
  for (const c of h.creatures) expect(c.pos[1]).toBeGreaterThan(h.ground(c.pos[0]) - 0.6)
  h.change({ land: 0 }); l.run(2)
  expect(h.creatures.length).toBeGreaterThan(8)
  l.dispose()
})

test('a saved shore goes on where it was', () => {
  const h = beach({ founders: 30, tide: 0.4 }), f = new FastForward(h, new AbilityCache())
  for (const c of h.creatures) c.genome.instincts.ashore = 0.6
  for (let t = 0; t < 60; t++) f.step()
  const again = unpack(pack(h)), g = new FastForward(again, new AbilityCache())
  for (let t = 0; t < 60; t++) { f.step(); g.step() }
  expect(pack(again)).toEqual(pack(h))
})

test('eyes are counted only where they can see out, and see further', async () => {
  const { senses } = await import('../src/sim/senses.ts')
  const eye = gene({ tissue: 'eye' }), one = born(1, { ...ancestor(), genes: [eye] }, 9, [0, 0, 0]), blind = born(2, ancestor(), 9, [0, 0, 0])
  one.growCell()
  expect(physique(grow({ ...ancestor(), genes: [eye] })).eyes).toBe(1)
  expect(senses(one, false)).toBeGreaterThan(senses(blind, false))
  expect(senses(blind, true)).toBeLessThan(senses(blind, false))
  expect(senses(one, true)).toBeGreaterThan(1.5 * senses(blind, true))
})

test('the ground is drawn where the simulation has it', () => {
  const h = beach({ land: 0.35 })
  for (let x = -1; x <= 41; x += 0.5) expect(heightAt(h.corners(), x)).toBeCloseTo(h.ground(x))
})

test('a frame tells of the land and who lives there, and says nothing where there is none', () => {
  expect(new Session(TANK, 1).frame().land).toBeNull()
  const f = new Session({ ...TANK, land: 0.4 }, 1).frame()
  expect(f.land).toMatchObject({ waterline: 24, dwellers: 0 })
  expect(f.brim).toBe(12)
})

test('the story tells when life settles on land, takes to it, and leaves it, once each', () => {
  const h = beach({ founders: 0 }), told = new Chronicle(), texts = () => told.entries.map(e => e.text).filter(t => /land/.test(t))
  for (let i = 0; i < 20; i++) put(h, i + 1, [5, 5, i], [], { ashore: 0.5 })
  const ashore = (n: number) => { h.creatures.forEach((c, i) => { c.pos = i < n ? [30, 14, i] : [5, 5, i] }); told.watch(h); told.watch(h) }
  ashore(1); expect(texts()).toEqual([])
  ashore(4); ashore(14); ashore(0)
  expect(texts()).toEqual(['Life left the water and settled on land.', 'Most creatures now live on land.', 'Nobody lives on land any more.'])
  // Those the tide has stranded do not live there.
  for (const c of h.creatures) c.genome.instincts.ashore = 0
  ashore(20); expect(texts()).toHaveLength(3)
})
