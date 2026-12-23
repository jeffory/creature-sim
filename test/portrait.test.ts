import { beforeAll, expect, test } from 'vitest'
import { ancestor, type Genome } from '../src/sim/genome.ts'
import { grow } from '../src/sim/growth.ts'
import { TANK } from '../src/sim/habitat.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { dress } from '../src/view/looks.ts'
import { Portrait } from '../src/view/portrait.ts'
import { Session } from '../src/view/session.ts'

beforeAll(initPhysics)

const long: Genome = { ...ancestor(), genes: [{ parent: 0, dir: 1, size: [6, 1, 1], tissue: 'muscle', repeat: 1, mirror: false, shift: [0, 0], joint: null }] }

test('whoever is watched can be portrayed, in fast-forward too', () => {
  const s = new Session({ ...TANK, founders: 3 }, 3), { id, genome } = s.frame().fresh[0]
  s.select(id)
  s.setMode('fast')
  expect(s.frame().selected?.genome).toEqual(genome)
})

test('a portrait asks for a shape once, and again when its sitter grows or changes', () => {
  const p = new Portrait(), sit = (id: number, genome: Genome, cells: number) => { p.show({ id, genome, cells }); return p.next() }
  expect(sit(1, long, 3)).toMatchObject({ count: 3, genome: long })
  expect(sit(1, long, 3)).toBeNull()
  expect(sit(1, long, 7)).toMatchObject({ count: 7 })
  expect(sit(2, long, 7)).toMatchObject({ count: 7 })
  // The other tank has a creature of the same number.
  expect(sit(2, ancestor(), 1)).toMatchObject({ count: 1 })
  p.show(null)
  expect(p.next()).toBeNull()
})

test('the whole of a body fits in its portrait, however it is turned', () => {
  // One portrait for all, since each must fit whoever sat before.
  const p = new Portrait()
  for (const [genome, aspect] of [[long, 2], [ancestor(), 2], [long, 0.7]] as const) {
    const body = grow(genome)
    p.show({ id: 1, genome, cells: body.cells.length })
    const job = p.next()!, parts = dress(body, genome)
    expect(p.fit(job, parts)).toBe(true)
    let widest = 0
    for (let turn = 0; turn < 6.3; turn += 0.3) for (const [x, y] of p.outline(turn, aspect)) { expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThan(1); widest = Math.max(widest, Math.abs(x), Math.abs(y)) }
    // It is not lost in the middle either.
    expect(widest).toBeGreaterThan(0.5)
  }
})
