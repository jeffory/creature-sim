import { beforeAll, expect, test } from 'vitest'
import { TANK } from '../src/sim/habitat.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { CELL_STRIDE, Session } from '../src/view/session.ts'

beforeAll(initPhysics)
const small = { ...TANK, size: [20, 16, 20] as [number, number, number], founders: 6, foodRate: 2 }

test('time only passes when it is not paused, and far faster in fast-forward', () => {
  const s = new Session(small, 1)
  s.tick(1000)
  expect(s.frame().time).toBe(0)
  s.setMode('live')
  for (let i = 0; i < 30; i++) s.tick(33)
  const live = s.frame().time
  expect(live).toBeGreaterThan(0.8)
  expect(live).toBeLessThan(1.2)
  s.setMode('fast')
  for (let i = 0; i < 30; i++) s.tick(33)
  expect(s.frame().time - live).toBeGreaterThan(50)
})

test('a frame draws every grown cell of every creature inside the tank', () => {
  const s = new Session(small, 2)
  s.setMode('fast')
  for (let i = 0; i < 40; i++) s.tick(33)
  for (const mode of ['fast', 'live'] as const) {
    s.setMode(mode)
    s.tick(33)
    const f = s.frame()
    expect(f.population).toBeGreaterThan(0)
    expect(f.owners.length).toBe(f.cells.length / CELL_STRIDE)
    expect(new Set(f.owners).size).toBe(f.population)
    expect([...f.cells].every(Number.isFinite)).toBe(true)
    for (let i = 0; i < f.cells.length; i += CELL_STRIDE) expect(f.cells[i]).toBeLessThan(small.size[0] + 6)
  }
})

test('a selected creature can be inspected until it dies', () => {
  const s = new Session(small, 3)
  s.select(1)
  expect(s.frame().selected).toMatchObject({ id: 1, generation: 0, cells: 1, adultCells: 1 })
  s.setMode('fast')
  for (let i = 0; i < 200; i++) s.tick(33)
  expect(s.frame().selected).toBeNull()
})

test('trait history grows with time and recent deaths are counted by cause', () => {
  const s = new Session(small, 4)
  s.setMode('fast')
  for (let i = 0; i < 120; i++) s.tick(33)
  const f = s.frame()
  expect(f.history.length).toBeGreaterThan(5)
  expect(f.history[0]).toHaveProperty('coat')
  expect(Object.values(f.recentDeaths).reduce((a, b) => a + b, 0)).toBeGreaterThan(0)
})

test('history covers the whole run without growing without limit', () => {
  const s = new Session(small, 5, 40)
  s.setMode('fast')
  for (let i = 0; i < 900 && s.frame().time < 25 * 90; i++) s.tick(33)
  const f = s.frame()
  expect(f.time).toBeGreaterThanOrEqual(25 * 90)
  expect(f.population).toBeGreaterThan(0)
  expect(f.history.length).toBeLessThanOrEqual(40)
  expect(f.history[0].time).toBe(0)
  expect(f.time - f.history.at(-1)!.time).toBeLessThan(250)
}, 20000)

/** Every creature adds up: founders and births, less all deaths. */
const settle = (s: Session) => { for (let i = 0; i < 40; i++) s.tick(33) }

for (const mode of ['paused', 'live', 'fast', 'paused after live', 'fast after a strike in live'] as const) {
  test(`a strike by hand removes the struck at once and for good: ${mode}`, () => {
    // Nothing breeds without food, so nobody new can take a struck creature's place.
    const s = new Session({ ...small, founders: 30, foodRate: 0 }, 6)
    if (mode !== 'paused') { s.setMode(mode === 'fast' ? 'fast' : 'live'); s.tick(33) }
    if (mode === 'paused after live') s.setMode('paused')
    const before = s.frame()
    s.strike([10, 8, 10])
    const after = s.frame(), struck = after.recentDeaths.struck
    expect(struck).toBeGreaterThan(0)
    expect(after.population).toBe(before.population - struck)
    expect(new Set(after.owners).size).toBe(after.population)
    expect(after.scars).toHaveLength(1)
    s.strike([10, 8, 10])
    expect(s.frame().recentDeaths.struck).toBe(struck)
    const alive = new Set(after.owners)
    s.setMode(mode === 'fast after a strike in live' ? 'fast' : 'live')
    settle(s)
    expect([...s.frame().owners].every(id => alive.has(id))).toBe(true)
    expect(s.frame().recentDeaths.struck).toBe(struck)
  })
}

test('settings changed while running show in the frame, and weed is planted by its share of the floor', () => {
  const s = new Session(small, 7)
  s.setMode('live'); s.tick(33)
  s.change({ temp: 6, plants: 1, foodRate: 40, light: 0.2 }, 0.3)
  settle(s)
  const f = s.frame()
  expect(f.water).toBeCloseTo(6)
  expect(f.plants.length).toBeGreaterThan(0)
  expect(f.plants.length % 4).toBe(0)
  expect(f.weed.reduce((a, w) => a + Math.PI * w.r ** 2, 0) / 400).toBeCloseTo(0.3)
  s.change({}, 0)
  expect(s.frame().weed).toEqual([])
})

test('history follows leaf share and variety, and details tell the newer traits', () => {
  const s = new Session({ ...small, coldBlood: true }, 8)
  s.select(1)
  const f = s.frame()
  expect(f.history[0]).toMatchObject({ leaf: 0, variety: 1 })
  expect(f.selected).toMatchObject({ warmth: 30, hatch: 1, invest: 12, gape: 0, swallows: 0, tears: 1 })
})

test('a frame tells how creatures make their living', () => {
  const s = new Session({ ...small, light: 0.2, coldBlood: true, biting: true }, 6)
  s.setMode('fast')
  for (let i = 0; i < 150; i++) s.tick(33)
  const { livings, population } = s.frame(), total = livings.light + livings.prey + livings.food
  expect(total).toBeGreaterThan(0)
  expect(total).toBeLessThanOrEqual(population)
})

test('the player can unleash an upheaval, which shows in the frame', () => {
  const s = new Session({ ...small, light: 0.3 }, 6)
  s.setMode('fast')
  expect(s.frame().upheaval).toBeNull()
  s.upheave('darkness')
  while (s.frame().time < 70) s.tick(33)
  const f = s.frame()
  expect(f.upheaval).toBe('darkness')
  expect(f.light).toBeLessThan(0.1)
})

test('the story tells what the player did once time has begun, in the words of the settings', () => {
  const s = new Session(small, 6), texts = () => s.frame().story.map(e => e.text)
  s.change({ temp: 20 })
  s.setMode('fast')
  s.tick(33)
  expect(texts()).toEqual([])
  s.change({ temp: 12 }); s.change({ temp: 9 }); s.change({ wall: true }); s.change({}, 0.2); s.change({ season: 0, light: 0 })
  expect(texts()).toEqual(['Water temperature set to 9°.', 'Glass wall set to on.', 'Weed set to 20%.', 'Settings put back.'])
  s.strike([-50, 8, -50])
  expect(texts().at(-1)).toBe('Your lightning hit nobody.')
})

test('the story follows a habitat through fast-forward', () => {
  const s = new Session({ ...small, light: 0.3 }, 6)
  s.setMode('fast')
  s.tick(33)
  s.upheave('famine')
  while (s.frame().time < 250) s.tick(33)
  expect(s.frame().story.some(e => /^A famine/.test(e.text) && e.time > 100)).toBe(true)
})
