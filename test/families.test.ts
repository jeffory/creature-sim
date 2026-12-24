import { beforeAll, expect, test } from 'vitest'
import { ancestor, type Genome } from '../src/sim/genome.ts'
import { Habitat, TANK } from '../src/sim/habitat.ts'
import { born, type Creature } from '../src/sim/life.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { APART, Families, HUES } from '../src/view/families.ts'
import { Session } from '../src/view/session.ts'

beforeAll(initPhysics)

/** A habitat whose births and deaths the test decides. */
function world(founders = 1) {
  const h = new Habitat({ ...TANK, founders }, 1), f = new Families('test')
  let id = 1000
  const birth = (parent: Creature | null, way: 'light' | 'prey' | 'food' = 'food', genome: Genome = ancestor()): Creature => {
    const c = born(++id, genome, 10, [1, 1, 1])
    Object.assign(c, { parent: parent?.id ?? 0, eaten: 10, sunned: way === 'light' ? 10 : 0, hunted: way === 'prey' ? 10 : 0 })
    h.creatures.push(c); f.observe(h)
    return c
  }
  const die = (...cs: Creature[]) => { h.creatures = h.creatures.filter(c => !cs.includes(c)) }
  /** Looks every so often for some seconds, and gives the news. */
  const pass = (seconds: number) => { const news: string[] = []; for (const end = h.time + seconds; h.time < end;) { h.time += 5; f.observe(h); news.push(...f.look(h)) } return news }
  f.observe(h)
  return { h, f, birth, die, pass, first: h.creatures[0] }
}
/** Two branches from one founder, `a` and `b` strong. */
function forked(a: number, b: number, wayA: 'light' | 'food', wayB: 'light' | 'food') {
  const w = world(), left = w.birth(w.first, wayA), right = w.birth(w.first, wayB)
  const as = [left, ...Array.from({ length: a - 1 }, () => w.birth(left, wayA))], bs = [right, ...Array.from({ length: b - 1 }, () => w.birth(right, wayB))]
  w.die(w.first)
  return { ...w, as, bs }
}

test('a branch that lasts and lives differently becomes a species, and the larger keeps the name', () => {
  const { f, pass, as, bs } = forked(20, 10, 'light', 'food'), old = f.kindOf(as[0].id)!.name
  expect(pass(APART - 10)).toEqual([])
  const news = pass(30), made = f.kindOf(bs[3].id)!
  expect(news).toEqual([expect.stringMatching(new RegExp(`^${made.name}, which split from ${old} at .+, is now a species of its own.$`))])
  expect(f.kindOf(as[5].id)!.name).toBe(old)
  expect(made).toMatchObject({ from: f.kindOf(as[0].id)!.id, alive: 10, living: 'food' })
  expect(made.hue).not.toBe(f.kindOf(as[0].id)!.hue)
  // Once made, it is not made again.
  expect(pass(3 * APART)).toEqual([])
})

test('a branch that lives the same way, or stays small, is not a species', () => {
  expect(forked(20, 20, 'food', 'food').pass(3 * APART)).toEqual([])
  expect(forked(60, 4, 'light', 'food').pass(3 * APART)).toEqual([])
})

test('one cell more or less does not make a species of the simplest bodies', () => {
  const { h, f, birth, die, pass, first } = world(), tailed: Genome = { ...ancestor(), genes: [] }
  const a = birth(first), b = birth(first)
  for (let i = 0; i < 9; i++) { birth(a); birth(b) }
  die(first)
  // Two cells against one: twice the size, and half of it another tissue.
  for (const c of h.creatures) if (c === b || c.parent === b.id) Object.assign(c, { body: { ...c.body, cells: [c.body.cells[0], { ...c.body.cells[0], x: 1, tissue: 'flesh' }] }, genome: tailed })
  expect(f.kindOf(b.id)!.id).toBe(f.kindOf(a.id)!.id)
  expect(pass(3 * APART)).toEqual([])
})

test('the young belong to the species of their parent', () => {
  const { f, pass, birth, bs, as } = forked(12, 10, 'light', 'food')
  pass(APART + 20)
  expect(f.kindOf(birth(bs[2]).id)).toEqual(f.kindOf(bs[0].id))
  expect(f.kindOf(birth(as[2]).id)!.id).not.toBe(f.kindOf(bs[0].id)!.id)
})

test('a species dies out, and returns from a spore as itself', () => {
  const { h, f, pass, die, birth, bs } = forked(12, 10, 'light', 'food')
  pass(APART + 20)
  const { name, id } = f.kindOf(bs[0].id)!
  h.past.push(bs[4].genome)
  die(...bs)
  expect(pass(5)).toEqual([`${name} died out.`])
  expect(f.list(h).find(k => k.id === id)).toMatchObject({ gone: h.time, alive: 0 })
  pass(500)
  const hatched = birth(null, 'food', bs[4].genome)
  expect(f.kindOf(hatched.id)!.name).toBe(name)
  // One hatchling is not news, nor is its death.
  expect(pass(5)).toEqual([])
  die(hatched)
  expect(pass(5)).toEqual([])
  for (let i = 0; i < 5; i++) birth(null, 'food', bs[4].genome)
  expect(pass(10)).toEqual([`${name} returned from a spore.`])
  const { gaps, gone } = f.list(h).find(k => k.id === id)!
  expect(gone).toBeUndefined()
  expect(gaps!.length).toBe(2)
  for (const [from, to] of gaps!) expect(to).toBeGreaterThan(from)
})

test('when everyone dies no species is told of, and life from a spore keeps its name', () => {
  const { h, f, pass, die, first, birth } = world(), name = f.kindOf(first.id)!.name
  h.past.push(first.genome)
  pass(10); die(first)
  expect(pass(5)).toEqual([])
  expect(f.kindOf(birth(null, 'food', first.genome).id)!.name).toBe(name)
})

test('the record holds little more than the living, however many have lived', () => {
  const { h, f, pass, birth, die, first } = world()
  h.past.length = 0
  let line = Array.from({ length: 10 }, () => birth(first))
  die(first)
  for (let g = 0; g < 300; g++) { const next = line.map((_, i) => birth(line[i % 5])); die(...line); line = next; pass(5) }
  expect(f.save(h).nodes.length).toBeLessThan(25)
})

test('a save takes up the tree where it was, spores included', () => {
  const { h, f, pass, bs, as } = forked(12, 10, 'light', 'food')
  h.past.push(bs[4].genome)
  pass(APART - 100)
  const g = Families.resume(JSON.parse(JSON.stringify(f.save(h))), h)
  const news = (x: Families) => { const t = h.time, out: string[] = []; while (h.time < t + 200) { h.time += 5; x.observe(h); out.push(...x.look(h)) } h.time = t; return out }
  expect(news(g)).toEqual(news(f))
  expect(g.list(h)).toEqual(f.list(h))
  expect(g.kindOf(as[0].id)!.id).not.toBe(g.kindOf(bs[0].id)!.id)
  const spore = born(5000, h.past.at(-1)!, 10, [1, 1, 1])
  h.creatures.push(spore); g.observe(h)
  expect(g.kindOf(5000)!.id).toBe(g.kindOf(bs[0].id)!.id)
})

test('there may be more species than colours, and all names differ', () => {
  const { h, f } = world(0)
  const came = Array.from({ length: HUES.length + 5 }, (_, i) => born(i + 1, ancestor(), 10, [1, 1, 1]))
  h.creatures.push(...came)
  f.admit(h, came, came.map((_, i) => ({ uid: String(i), name: 'Velia' })))
  expect(new Set(f.list(h).map(k => k.name)).size).toBe(came.length)
  expect(new Set(f.list(h).map(k => k.hue)).size).toBe(HUES.length)
})

const run = (seed: number, seconds: number): Session => {
  const s = new Session({ ...TANK, founders: 20, spores: 5 }, seed)
  s.setMode('fast')
  while (s.frame().time < seconds) s.tick(33)
  s.setMode('paused')
  return s
}
const inside = (s: Session) => (s as unknown as { habitat: Habitat }).habitat

test('a species sent across keeps its name there, and again when it comes home', () => {
  const a = run(1, 60), b = run(2, 60), name = a.frame().kinds[0].name
  let sent = a.send(inside(a).creatures[0].id, false)
  const id = b.receive(JSON.parse(JSON.stringify(sent)))
  expect(b.frame().kinds.map(k => [k.name, k.alive > 0])).toContainEqual([name, true])
  b.select(id)
  expect(b.frame().selected!.species!.name).toBe(name)
  sent = b.send(id, false)
  expect(b.frame().kinds.find(k => k.name === name)).toMatchObject({ alive: 0, left: true })
  a.receive(sent)
  expect(a.frame().kinds).toHaveLength(1)
})

test('a session shows a colour for every cell, keeps its species, and can pick one out', () => {
  const s = run(3, 200), f = s.frame()
  expect(f.hues.length).toBe(f.owners.length)
  expect(f.kinds.reduce((n, k) => n + k.alive, 0)).toBe(f.population)
  const again = Session.resume(JSON.parse(JSON.stringify(s.save())))
  expect(again.frame().kinds).toEqual(f.kinds)
  s.selectKind(f.kinds[0].id)
  expect(s.frame().selected!.species!.name).toBe(f.kinds[0].name)
})

test('a save from before there were species still opens', () => {
  const s = run(4, 100), { species: _, ...old } = JSON.parse(JSON.stringify(s.save())), f = Session.resume(old).frame()
  expect(f.kinds).toHaveLength(1)
  expect(f.kinds[0]).toMatchObject({ alive: f.population })
  expect(f.kinds[0].at).toBeCloseTo(f.time)
})
