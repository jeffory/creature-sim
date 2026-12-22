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
