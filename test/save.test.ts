import { beforeAll, expect, test } from 'vitest'
import { FastForward } from '../src/sim/fast.ts'
import { Habitat, type HabitatParams, TANK } from '../src/sim/habitat.ts'
import { Live } from '../src/sim/live.ts'
import { pack, unpack } from '../src/sim/save.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'
import { Session } from '../src/view/session.ts'

beforeAll(initPhysics)
const RICH: Partial<HabitatParams> = { coldBlood: true, light: 0.3, plants: 0.3, darters: 0.3, mutation: 2, spores: 20, upheavals: 8, strikes: 5, vents: 2 }
const again = <T>(x: T): T => JSON.parse(JSON.stringify(x))
function run(h: Habitat, seconds: number): Habitat { const f = new FastForward(h, new AbilityCache()); for (let t = 0; t < seconds; t++) f.step(); return h }

test('a habitat reopened from its save lives exactly the future it would have had', () => {
  const h = run(new Habitat({ ...TANK, ...RICH }, 7), 150), copy = unpack(again(pack(h)))
  expect(copy.creatures.length).toBe(h.creatures.length)
  run(h, 150); run(copy, 150)
  expect(pack(copy)).toEqual(pack(h))
  expect(h.creatures.length).toBeGreaterThan(5)
})

test('a save shares nothing with the habitat it came from', () => {
  const h = run(new Habitat({ ...TANK, ...RICH }, 7), 50), saved = pack(h), before = JSON.stringify(saved), copy = unpack(saved)
  run(h, 20); run(copy, 20)
  expect(JSON.stringify(saved)).toBe(before)
})

test('a creature half grown or wounded stays so', () => {
  const h = run(new Habitat({ ...TANK, mutation: 3 }, 3), 150), young = h.creatures.find(c => c.body.cells.length > 2)!
  young.lose(1); young.hurt = 0.7
  const c = unpack(again(pack(h))).creatures.find(c => c.id === young.id)!
  expect([c.form.cells, c.adult, c.hurt]).toEqual([young.form.cells, false, 0.7])
})

test('nothing about a creature is left out of a save', () => {
  const h = run(new Habitat({ ...TANK, mutation: 3 }, 3), 100), c = h.creatures[0]
  // Give every number its own value, including any added after this was written. `bearing` only remembers a sum.
  let n = 0
  for (const k of Object.keys(c)) if (typeof (c as any)[k] === 'number' && k !== 'id' && k !== 'bearing') (c as any)[k] = 0.01 * ++n
  c.birthCost()
  const copy = unpack(again(pack(h))).creatures[0]
  copy.birthCost()
  expect({ ...copy }).toEqual({ ...c })
})

test('a save from before a setting or an instinct existed opens with its usual value', () => {
  const saved = again(pack(run(new Habitat({ ...TANK }, 3), 20))) as any
  delete saved.params.darters; delete saved.darters; delete saved.creatures[0].genome.instincts.upstream
  const h = unpack(saved)
  expect(h.params.darters).toBe(0)
  expect(h.creatures[0].genome.instincts.upstream).toBe(0)
  run(h, 5)
})

test('anything that is not a save is refused', () => {
  for (const bad of [null, {}, { version: 99 }, { version: 1, creatures: 'x' }, 'hello']) expect(() => unpack(bad as any)).toThrow()
  const saved = again(pack(run(new Habitat({ ...TANK, mutation: 3 }, 3), 200))) as any
  saved.creatures.find((c: any) => c.genome.genes.length).genome.genes[0].tissue = '<b>'
  expect(() => unpack(saved)).toThrow()
})

test('a session keeps its story, its chart and its settings, and carries on in live', () => {
  const s = new Session({ ...TANK, founders: 10, light: 0.3 }, 6)
  s.setMode('fast')
  while (s.frame().time < 200) s.tick(33)
  s.change({ temp: 9 })
  const saved = again(s.save()), copy = Session.resume(saved), a = s.frame(), b = copy.frame()
  expect([b.time, b.population, b.story, b.history, b.recentDeaths, b.water]).toEqual([a.time, a.population, a.story, a.history, a.recentDeaths, a.water])
  copy.setMode('live')
  copy.tick(50)
  expect(copy.frame().time).toBeGreaterThan(b.time)
  copy.change({ temp: 5 })
  expect(copy.frame().story.at(-1)!.text).toBe('Water temperature set to 5°.')
})

test('saving in the middle of live keeps creatures where they are drawn', () => {
  const h = new Habitat({ ...TANK, founders: 5 }, 2), l = new Live(h)
  l.run(1.3)
  const at = new Map(l.view().map(v => [v.creature.id, v.poses[0].pos]))
  l.settle()
  for (const c of unpack(again(pack(h))).creatures) c.pos.forEach((v, k) => expect(v).toBeCloseTo(at.get(c.id)![k], 1))
  l.dispose()
})

test('a save made just as an upheaval ends reopens with sound weather', () => {
  const h = new Habitat({ ...TANK, light: 0.3 }, 2)
  h.upheave('darkness', 10); h.time = 5; h.weather(0); h.time = 10.5
  const copy = unpack(again(pack(h)))
  for (const v of [copy.waterAt(10), copy.shining, copy.plenty()]) expect(v).not.toBeNaN()
})
