import { beforeAll, expect, test } from 'vitest'
import { Habitat, TANK } from '../src/sim/habitat.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { plantWeed } from '../src/sim/weed.ts'
import { Rng } from '../src/sim/rng.ts'
import { Session } from '../src/view/session.ts'

beforeAll(initPhysics)

test('food given by hand lands around the spot, inside the water and on that side of any glass', () => {
  const h = new Habitat({ ...TANK, wall: true, foodRate: 0, weed: plantWeed(TANK.size, 0.3, new Rng(1)) }, 1)
  h.food = []
  const n = h.feed([19.5, 19.5, 1])
  expect(n).toBeGreaterThan(10)
  expect(h.food).toHaveLength(n)
  for (const p of h.food) {
    expect(h.rightOf(p)).toBe(false)
    p.forEach((v, k) => { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(h.params.size[k]) })
    expect(Math.hypot(p[0] - 19.5, p[1] - 19.5, p[2] - 1)).toBeLessThan(15)
  }
})

test('there is a limit to how much food the water holds', () => {
  const h = new Habitat(TANK, 1)
  for (let i = 0; i < 200; i++) h.feed([10, 10, 10])
  expect(h.food.length).toBeLessThanOrEqual(2 * h.params.maxFood)
  expect(h.feed([10, 10, 10])).toBe(0)
})

for (const mode of ['live', 'fast'] as const) test(`feeding keeps a starving population alive: ${mode}`, () => {
  const alive = (fed: boolean) => {
    const s = new Session({ ...TANK, size: [20, 16, 20], founders: 12, foodRate: 0 }, 3)
    s.setMode(mode)
    for (let i = 0; i < 6000 && s.frame().time < 90; i++) {
      if (fed && i % (mode === 'live' ? 100 : 1) === 0) s.feed([10, 8, 10])
      s.tick(100)
    }
    return s.frame().population
  }
  expect(alive(true)).toBeGreaterThan(alive(false) + 5)
}, 60000)

test('the story adds up food given in quick succession, and tells of it once', () => {
  const s = new Session({ ...TANK, foodRate: 0 }, 1)
  s.feed([10, 10, 10]); s.feed([10, 10, 10])
  s.setMode('fast'); s.tick(33)
  s.feed([10, 10, 10])
  const story = s.frame().story
  expect(story).toHaveLength(1)
  expect(story[0].text).toMatch(/^You dropped in \d+ pieces of food\.$/)
  expect(story[0].cause).toBe(true)
  const told = Number(story[0].text.match(/\d+/)![0])
  expect(told).toBeGreaterThan(60)
  s.change({ temp: 10 })
  s.feed([10, 10, 10])
  expect(s.frame().story).toHaveLength(3)
})

test('the story and the picture tell what kind of food was given', () => {
  const s = new Session({ ...TANK, foodRate: 0 }, 1)
  expect(s.frame().sand).toBe(false)
  s.feed([10, 10, 10], 'buried'); s.feed([10, 10, 10], 'buried'); s.feed([10, 10, 10], 'plants'); s.feed([10, 10, 10], 'darters'); s.feed([10, 10, 10])
  const f = s.frame(), n = f.buried.length / 3
  expect(f.sand).toBe(true)
  expect(f.story.map(e => e.text)).toEqual([`You buried ${n} pieces of food.`, `You put in ${f.plants.length / 4} plants.`, `You let in ${f.darters.length / 7} darters.`, 'You dropped in 25 pieces of food.'])
})

test('loose food on one side of the glass leaves the other side its own room, and the story says when there is none', () => {
  const s = new Session({ ...TANK, foodRate: 0, wall: true }, 1), h = (s as unknown as { habitat: Habitat }).habitat
  h.food = []
  for (let i = 0; i < 40; i++) s.feed([10, 10, 20])
  expect(h.food.length).toBeLessThanOrEqual(TANK.maxFood)
  expect(h.feed([30, 10, 20])).toBe(25)
  s.feed([10, 10, 20]); s.feed([10, 10, 20])
  const texts = s.frame().story.map(e => e.text)
  expect(texts.filter(t => t === 'The water holds no more loose food.')).toHaveLength(1)
})

test('long feeding is told with its beginning, and one piece is one piece', () => {
  const s = new Session({ ...TANK, foodRate: 0 }, 1), h = (s as unknown as { habitat: Habitat }).habitat
  h.time = 600
  for (let i = 0; i < 5; i++) { h.food = []; s.feed([10, 10, 10]); h.time += 20 }
  const [only, ...rest] = s.frame().story
  expect(rest).toEqual([])
  expect(only).toMatchObject({ time: 680, since: 600, text: 'You dropped in 125 pieces of food.' })
  h.time = 2000
  h.food = Array.from({ length: 2 * TANK.maxFood - 1 }, () => [1, 1, 1])
  s.feed([10, 10, 10])
  expect(s.frame().story.at(-1)!.text).toBe('You dropped in 1 piece of food.')
})
