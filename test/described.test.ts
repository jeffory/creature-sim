import { beforeAll, expect, test } from 'vitest'
import { TANK } from '../src/sim/habitat.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { Session } from '../src/view/session.ts'

beforeAll(initPhysics)

test('describes each creature once, and everyone again after a saved session is tried out', () => {
  const s = new Session({ ...TANK, founders: 5 }, 3)
  expect(s.frame().fresh).toHaveLength(5)
  expect(s.frame().fresh).toHaveLength(0)

  // Those born since are described, and nobody else.
  const before = new Set(s.save().habitat.creatures.map(c => c.id))
  s.setMode('fast')
  for (let i = 0; i < 40; i++) s.tick(33)
  s.setMode('paused')
  const now = s.save().habitat.creatures.map(c => c.id)
  expect(now.some(id => !before.has(id))).toBe(true)
  expect(s.frame().fresh.map(f => f.id).sort()).toEqual(now.filter(id => !before.has(id)).sort())

  // The worker draws a frame of a saved session to find out whether it is sound, and nobody sees that one.
  const again = Session.resume(s.save())
  again.probe()
  expect(again.frame().fresh).toHaveLength(now.length)
})

test('being drawn does not change what happens', () => {
  const run = (draw: boolean) => {
    const s = new Session({ ...TANK, founders: 12 }, 6841)
    s.setMode('live')
    // A fixed number of steps, however long they take.
    for (let i = 0; i < 300; i++) { (s as unknown as { live: { step(): void } }).live.step(); if (draw) s.frame() }
    return JSON.stringify(s.save().habitat)
  }
  expect(run(true)).toBe(run(false))
})

test('describes everyone again when asked', () => {
  const s = new Session({ ...TANK, founders: 4 }, 3)
  s.frame()
  s.describe()
  expect(s.frame().fresh).toHaveLength(4)
})
