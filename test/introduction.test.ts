import { beforeAll, expect, test } from 'vitest'
import { type Habitat, TANK } from '../src/sim/habitat.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { type Mode, Session } from '../src/view/session.ts'

beforeAll(initPhysics)
const inside = (s: Session) => (s as unknown as { habitat: Habitat }).habitat
function begin(seed: number, mode: Mode, p = {}): Session {
  const s = new Session({ ...TANK, founders: 20, ...p }, seed)
  s.setMode('fast')
  while (s.frame().time < 60) s.tick(33)
  s.setMode(mode)
  return s
}
const dead = (h: Habitat) => Object.values(h.deaths).reduce((a, b) => a + b, 0)

for (const mode of ['paused', 'live', 'fast'] as const) {
  test(`a creature sent across leaves one habitat and lives on in the other, while ${mode}`, () => {
    const a = begin(1, mode), b = begin(2, mode), c = inside(a).creatures[3], had = [a.frame().population, b.frame().population], deaths = dead(inside(a))
    c.age = 77
    const sent = JSON.parse(JSON.stringify(a.send(c.id, false)))
    expect(sent).toHaveLength(1)
    const id = b.receive(sent)
    expect([a.frame().population, b.frame().population]).toEqual([had[0] - 1, had[1] + 1])
    expect(dead(inside(a))).toBe(deaths)
    const there = inside(b).creatures.find(o => o.id === id)!
    expect(there.genome).toEqual(c.genome)
    expect(there.age).toBeCloseTo(77)
    expect(inside(b).creatures.filter(o => o.id === id)).toHaveLength(1)
    // A paused habitat strikes the sent off its list once time moves again.
    if (mode === 'paused') { a.setMode('live'); b.setMode('live') }
    for (let i = 0; i < 5; i++) { a.tick(40); b.tick(40) }
    expect(inside(a).creatures.some(o => o.id === c.id)).toBe(false)
    expect(a.frame().story.at(-1)!.text).toBe('One creature was sent to the other habitat.')
  })
}

test('its nearest relatives can go with it, ten in all, and they arrive spread out', () => {
  const a = begin(1, 'paused'), b = begin(2, 'paused'), h = inside(a)
  h.creatures.forEach((c, i) => { Object.assign(c, { genome: { ...c.genome, scent: [i < 14 ? 0.01 * i : 50, 0, 0] } }) })
  const sent = a.send(h.creatures[0].id, true)
  expect(sent.map(c => c.genome.scent[0]).sort((x, y) => x - y)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => 0.01 * i))
  b.receive(sent)
  const came = inside(b).creatures.slice(-10)
  // Bunched together they would starve each other.
  for (const [k, size] of TANK.size.entries()) { const at = came.map(c => c.pos[k]); expect(Math.max(...at) - Math.min(...at)).toBeGreaterThan(size / 3) }
  expect(b.frame().story.at(-1)!.text).toBe('10 newcomers arrived from the other habitat.')
})

test('newcomers all arrive on the same side of any glass', () => {
  const a = begin(1, 'paused'), h = inside(a)
  for (const c of h.creatures) Object.assign(c, { genome: { ...c.genome, scent: [0, 0, 0] } })
  const sent = a.send(h.creatures[0].id, true), sides = new Set<boolean>()
  // The side is a toss that depends on how fast the computer is, so there are enough to see both.
  for (const seed of Array.from({ length: 14 }, (_, i) => i + 2)) {
    const b = begin(seed, 'paused', { wall: true })
    b.receive(sent)
    const came = inside(b).creatures.slice(-10).map(c => inside(b).rightOf(c.pos))
    expect(new Set(came).size).toBe(1)
    expect(new Set(inside(b).creatures.slice(-10).map(c => c.pos[0])).size).toBe(10)
    sides.add(came[0])
  }
  expect(sides.size).toBe(2)
})

test('strangers are left behind, and nobody goes for a creature that is gone', () => {
  const a = begin(1, 'paused'), h = inside(a)
  h.creatures.forEach((c, i) => { Object.assign(c, { genome: { ...c.genome, scent: [50 * i, 0, 0] } }) })
  expect(a.send(h.creatures[2].id, true)).toHaveLength(1)
  expect(a.send(99999, true)).toEqual([])
})

test('the story follows the line of newcomers, whether it takes over or dies out', () => {
  const a = begin(1, 'paused'), b = begin(2, 'fast'), h = inside(b)
  b.receive(a.send(inside(a).creatures[0].id, false))
  const line = h.creatures.at(-1)!.line, texts = () => b.frame().story.map(e => e.text)
  expect(line).toBeGreaterThan(0)
  const child = h.apply(h.creatures.at(-1)!, { offspring: h.creatures.at(-1)!.genome })!
  expect(child.line).toBe(line)
  expect(b.frame().newcomers).toBeCloseTo(1 / h.creatures.length)
  for (const c of h.creatures) Object.assign(c, { line, parent: 1 })
  while (h.time < 80) b.tick(33)
  expect(texts()).toContain('Descendants of the newcomers took over.')
  for (const c of h.creatures) c.line = 0
  while (h.time < 100) b.tick(33)
  expect(texts()).toContain('The line of the newcomers died out.')
  expect(texts().filter(t => /line of the newcomers/.test(t))).toHaveLength(1)
})

test('arrivals are not taken for their descendants, and a line takes over only once', () => {
  const a = begin(1, 'paused'), b = begin(2, 'fast', { founders: 12 }), h = inside(b), told = () => b.frame().story.filter(e => /took over/.test(e.text)).length
  const until = (t: number) => { while (h.time < t) b.tick(33) }
  h.creatures.splice(4)
  b.receive(a.send(inside(a).creatures[0].id, true))
  for (const c of h.creatures) if (c.line) c.parent = 0
  h.rules = { ...h.rules, mortal: false, fertile: false }
  until(80)
  expect(told()).toBe(0)
  for (const c of h.creatures) if (c.line) c.parent = 1
  until(100)
  expect(told()).toBe(1)
  b.receive(a.send(inside(a).creatures.at(-1)!.id, false))
  until(120)
  expect(told()).toBe(1)
})

test('sending creatures away is never told as deaths', () => {
  const a = begin(1, 'fast'), h = inside(a), told = () => a.frame().story.map(e => e.text).join(' ')
  h.rules = { ...h.rules, mortal: false, fertile: false }
  const from = h.creatures.length
  a.upheave('famine')
  a.tick(33)
  while (h.creatures.length - h.doomed.size > 10) a.send(h.creatures.find(c => !h.doomed.has(c.id))!.id, false)
  while (h.time < 260) a.tick(33)
  expect(from).toBeGreaterThan(15)
  expect(told()).toMatch(/famine passed without much harm/)
  while (h.creatures.length - h.doomed.size) a.send(h.creatures.find(c => !h.doomed.has(c.id))!.id, false)
  while (h.time < 280) a.tick(33)
  expect(told()).not.toMatch(/died out|crashed/)
})

test('a newcomer sent home again has not died out', () => {
  const a = begin(1, 'paused'), b = begin(2, 'fast')
  const id = b.receive(a.send(inside(a).creatures[0].id, false))
  b.send(id, false)
  const until = inside(b).time + 20
  while (inside(b).time < until) b.tick(33)
  expect(b.frame().story.map(e => e.text).join(' ')).not.toMatch(/line of the newcomers/)
})

test('what a creature has just swallowed goes with it', () => {
  const s = begin(1, 'live'), h = inside(s), live = (s as unknown as { live: { actors: { creature: object; eaten: number }[] } }).live, c = h.creatures[0]
  c.energy = 10
  live.actors.find(a => a.creature === c)!.eaten = 5
  const before = c.eaten, [sent] = s.send(c.id, false)
  expect([sent.energy, sent.eaten]).toEqual([15, before + 5])
})
