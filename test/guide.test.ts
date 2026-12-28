import { beforeAll, expect, test } from 'vitest'
import { ancestor } from '../src/sim/genome.ts'
import { Habitat, TANK } from '../src/sim/habitat.ts'
import { born } from '../src/sim/life.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { DISCOVERIES, Finds } from '../src/view/discoveries.ts'
import type { SavedFamilies } from '../src/view/families.ts'
import { Guide, MOST_FOSSILS } from '../src/view/guide.ts'
import { PICTURED } from '../src/view/icons.ts'
import { outcome } from '../src/view/homecoming.ts'
import { keep, timeAway } from '../src/view/keeping.ts'
import { paramsOf, SCENARIOS } from '../src/view/scenarios.ts'
import { Session } from '../src/view/session.ts'

beforeAll(initPhysics)
const eyes = { ...ancestor(), genes: [{ parent: 0, dir: 1, size: [1, 1, 1] as [number, number, number], tissue: 'eye' as const, repeat: 1, mirror: false, shift: [0, 0] as [number, number], joint: null }] }
const crowd = (h: Habitat, n: number, genome = ancestor()) => { h.creatures = Array.from({ length: n }, (_, i) => born(i + 1, genome, 10, [i % 40, 5, 5])) }
const plain = { ...TANK, founders: 20 }

test('every discovery has a name and a hint, and none is made before anything has evolved', () => {
  expect(new Set(DISCOVERIES.map(d => d.id)).size).toBe(DISCOVERIES.length)
  for (const d of DISCOVERIES) expect(d.name && d.hint).toBeTruthy()
  expect(new Finds().look(new Habitat(plain, 1), [])).toEqual([])
})

test('a find is noted once, with the time, and one freak does not count', () => {
  const h = new Habitat(plain, 1), finds = new Finds()
  crowd(h, 40); h.creatures.push(...Array.from({ length: 9 }, (_, i) => born(100 + i, eyes, 10, [5, 5, 5]))); expect(finds.look(h, [])).toEqual([])
  h.time = 50; crowd(h, 12, eyes); expect(finds.look(h, [])).toEqual(['eye'])
  h.time = 90; expect(finds.look(h, [])).toEqual([])
  expect(finds.found).toEqual([['eye', 50]])
})

test('a comeback takes a brush with extinction, and extinction itself ends the chance', () => {
  const h = new Habitat(plain, 1), finds = new Finds()
  h.time = 5
  crowd(h, 60); expect(finds.look(h, [])).toEqual([])
  crowd(h, 0); finds.look(h, []); crowd(h, 60); expect(finds.look(h, [])).toEqual([])
  crowd(h, 3); finds.look(h, []); crowd(h, 50); expect(finds.look(h, [])).toEqual(['comeback'])
})

const species = (uid: string, at: number, gone?: number): SavedFamilies => ({ key: '', root: 1, nodes: [], past: [], species: [{ id: 1, uid, name: uid, hue: 0, from: 0, at, gone, alive: 5, living: 'food', cells: 3, specimen: ancestor(), most: 9 }] })

test('the guide keeps the first sighting, survives saving, and starts afresh from anything damaged', () => {
  const g = new Guide()
  expect(g.note([['eye', 50], ['nonsense', 1]], 'shore')).toEqual(['Eyes'])
  expect(g.note([['eye', 10]], 'reef')).toEqual([])
  g.dig(species('a', 0), 'reef', 1000)
  const again = Guide.read(g.save())
  expect(again.seen.get('eye')).toEqual({ scenario: 'shore', time: 50 })
  expect(again.fossils).toEqual(g.fossils)
  for (const bad of [null, '', '{', '{"seen":4}', '{"fossils":[{}]}']) expect(Guide.read(bad).fossils).toEqual([])
})

test('only species that last leave a fossil, the longest stay is kept, and the briefest make way', () => {
  const g = new Guide()
  expect(g.dig(species('a', 0, 800), 'reef', 5000)).toBe(false)
  expect(g.dig(species('a', 0), 'reef', 1000)).toBe(true)
  expect(g.dig(species('a', 0), 'web', 950)).toBe(false)
  expect(g.dig(species('a', 0), 'web', 2000)).toBe(true)
  expect(g.fossils).toMatchObject([{ uid: 'a', scenario: 'web', until: 2000, most: 9 }])
  for (let i = 0; i < MOST_FOSSILS + 5; i++) g.dig(species(`b${i}`, 0), 'web', 3000 + i)
  expect(g.fossils).toHaveLength(MOST_FOSSILS)
  expect(g.fossils.some(f => f.uid === 'a')).toBe(false)
})

for (const mode of ['live', 'fast', 'paused'] as const) test(`a fossil can be brought back while ${mode}, even after an extinction`, () => {
  const s = new Session({ ...plain, founders: 0, plants: 0.2 }, 3)
  s.setMode(mode)
  const id = s.revive(eyes, { uid: 'x', name: 'Zelium' }), f = s.frame()
  expect(f.population).toBe(10)
  s.select(id)
  expect(s.frame().selected).toMatchObject({ id, tissues: { core: 1, eye: 1 }, species: { name: 'Zelium' } })
  expect(f.story.at(-1)!.text).toBe('10 Zelium were brought back from the fossil record.')
  for (let i = 0; i < 20; i++) s.tick(33)
})

const playOut = (s: Session, seconds: number) => { s.playOut(seconds); for (let i = 0; i < 2000 && !s.frame().away?.done; i++) s.tick(33); return s.frame() }
test('time away is played out in full and then waits, paused', () => {
  const s = new Session(plain, 1), f = playOut(s, 200)
  expect(f.away).toMatchObject({ left: 0, total: 200, from: 0, before: 20, done: 'played' })
  expect(f.time).toBe(200)
  expect(f.mode).toBe('paused')
  expect(outcome(f)).toBe(`All 3 min went by. 20 alive then, ${f.population} now.`)
})

test('time away stops before an extinction, with somebody left alive', () => {
  // No food at all, so everyone starves.
  const s = new Session({ ...plain, foodRate: 0 }, 1), f = playOut(s, 5000)
  expect(f.away!.done).toBe('spared')
  expect(f.population).toBeGreaterThan(0)
  expect(f.time).toBeLessThan(5000)
  expect(outcome(f)).toMatch(/just before everyone died/)
  s.setMode('live'); s.tick(33)
  expect(s.frame().away).toBeNull()
})

test('stopping early keeps what has happened, and an empty habitat has nothing to play out', () => {
  const s = new Session(plain, 1)
  s.playOut(1e6); s.tick(33); s.setMode('paused')
  const t = s.frame().time
  expect(t).toBeGreaterThan(0)
  s.tick(33); expect(s.frame().time).toBe(t)
  expect(playOut(new Session({ ...plain, founders: 0 }, 1), 100).away).toMatchObject({ done: 'played', left: 0 })
})

test('time away counts only if time was passing, is long enough, and never exceeds eight hours', () => {
  const t = { scenario: SCENARIOS[0], seed: 1, weed: 0, changed: false }, saved = new Session(paramsOf(SCENARIOS[0], 1), 1).save(), now = Date.now()
  const after = (hours: number, running = true) => timeAway(keep(t, saved, running), now + hours * 3.6e6)
  expect(after(1) / 3600).toBeCloseTo(1, 1)
  expect(after(1, false)).toBe(0)
  expect(after(0.05)).toBe(0)
  expect(after(100)).toBe(8 * 3600)
  // Saves from before this existed say nothing of when.
  const { at: _, ...old } = keep(t, saved, true)
  expect(timeAway(old, now + 1e9)).toBe(0)
})

test('every discovery has a picture', () => { expect([...PICTURED].sort()).toEqual(DISCOVERIES.map(d => d.id).sort()) })
