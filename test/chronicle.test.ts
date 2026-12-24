import { expect, test } from 'vitest'
import { ancestor, type Gene } from '../src/sim/genome.ts'
import { Habitat, type HabitatParams, TANK } from '../src/sim/habitat.ts'
import { born, type Creature } from '../src/sim/life.ts'
import type { Tissue } from '../src/sim/tissue.ts'
import { Chronicle } from '../src/view/chronicle.ts'

const gene = (tissue: Tissue, size: Gene['size'] = [1, 1, 1]): Gene => ({ parent: 0, dir: 1, size, tissue, repeat: 1, mirror: false, shift: [0, 0], joint: null })
let id = 1
const some = (n: number, genes: Gene[] = [], ate: Partial<Creature> = {}): Creature[] =>
  Array.from({ length: n }, () => Object.assign(born(id++, { ...ancestor(), genes }, 10, [5, 5, 5]), ate))
/** A habitat whose population is set by hand, and its chronicle. */
function story(p: Partial<HabitatParams> = {}) {
  const h = new Habitat({ ...TANK, founders: 0, ...p }, 1), c = new Chronicle()
  return {
    h, c, texts: () => c.entries.map(e => e.text),
    at: (time: number, creatures: Creature[]) => { h.time = time; h.creatures = creatures; h.weather(0); c.watch(h) },
  }
}

test('a feature is noted once when it catches on, and again only if it is lost', () => {
  const s = story()
  s.at(0, some(40))
  s.at(10, [...some(37), ...some(3, [gene('leaf')])])
  expect(s.texts()).toEqual([])
  s.at(20, [...some(25), ...some(15, [gene('leaf')])])
  s.at(30, [...some(33), ...some(7, [gene('leaf')])])
  s.at(40, [...some(20), ...some(20, [gene('leaf')])])
  expect(s.texts()).toEqual(['Leaves became common.'])
  s.at(50, some(40))
  expect(s.texts()).toEqual(['Leaves became common.', 'Leaves died out.'])
})

test('size is noted as it passes each milestone, once each', () => {
  const s = story(), big = (n: number) => some(40, [gene('flesh', [n, 1, 1]), { ...gene('flesh', [n, 1, 1]), dir: 0 }, { ...gene('flesh', [n, 1, 1]), dir: 2 }])
  s.at(0, some(40)); s.at(10, big(2)); s.at(20, big(1)); s.at(30, big(2)); s.at(40, big(4))
  expect(s.texts().filter(t => t.includes('cells'))).toEqual(['Bodies reached 5 cells on average.', 'Bodies reached 10 cells on average.'])
})

test('a change in how most creatures live is noted', () => {
  const s = story({ light: 0.3 })
  s.at(0, some(40, [], { eaten: 10 }))
  s.at(10, some(40, [], { eaten: 10, sunned: 9 }))
  s.at(20, some(40, [], { eaten: 10, sunned: 9 }))
  s.at(30, some(40, [], { eaten: 10, hunted: 9 }))
  expect(s.texts()).toEqual(['Most creatures now live on light.', 'Most creatures now live on each other.'])
})

test('an upheaval is told when it passes, with its toll, and not also as a crash', () => {
  const s = story()
  s.at(0, some(120))
  s.h.upheave('cold snap', 60)
  s.at(10, some(100)); s.at(30, some(38)); s.at(50, some(45))
  expect(s.texts()).toEqual([])
  s.at(70, some(50))
  expect(s.texts()).toEqual(['A cold snap cut the population from 120 to 38.'])
})

test('an upheaval that does little is told as such, and a feast by its gains', () => {
  const s = story()
  s.at(0, some(100)); s.h.upheave('famine', 60); s.at(30, some(95)); s.at(70, some(96))
  s.h.upheave('feast', 60); s.at(100, some(160)); s.at(140, some(190))
  expect(s.texts()).toEqual(['A famine passed without much harm.', 'A feast raised the population from 96 to 190.'])
})

test('a crash is noted once, when the population halves within a couple of minutes', () => {
  const s = story()
  s.at(0, some(100)); s.at(60, some(70)); s.at(100, some(45)); s.at(110, some(40)); s.at(130, some(35))
  expect(s.texts()).toEqual(['The population crashed from 100 to 45.'])
  const slow = story()
  for (let t = 0; t <= 1000; t += 10) slow.at(t, some(Math.round(100 - t / 12)))
  expect(slow.texts()).toEqual([])
})

test('dying out and coming back are noted, and a new population starts its own list of firsts', () => {
  const s = story()
  s.at(0, some(40, [gene('leaf')])); s.at(10, []); s.at(20, []); s.at(30, some(1)); s.at(40, some(30, [gene('leaf')]))
  expect(s.texts()).toEqual(['Leaves became common.', 'The population died out.', 'Life returned from a spore.', 'Leaves became common.'])
})

test('what the player does is noted, and dragging a slider makes one entry', () => {
  const s = story()
  s.at(0, some(10))
  s.c.changed(s.h, 'Water temperature', '12°'); s.c.changed(s.h, 'Water temperature', '9°'); s.c.changed(s.h, 'Glass wall', 'on')
  s.c.struck(s.h, 3); s.c.struck(s.h, 0)
  expect(s.texts()).toEqual(['Water temperature set to 9°.', 'Glass wall set to on.', 'Your lightning killed 3.', 'Your lightning hit nobody.'])
})

test('only the latest entries are kept', () => {
  const s = story()
  for (let i = 0; i < 500; i++) s.c.struck(s.h, i)
  expect(s.c.entries.length).toBeLessThanOrEqual(100)
  expect(s.texts().at(-1)).toBe('Your lightning killed 499.')
})

test('an empty habitat has nothing to tell of upheavals', () => {
  const s = story()
  s.at(0, some(20)); s.at(10, [])
  s.h.upheave('famine', 60); s.at(20, []); s.at(90, []); s.h.upheave('feast', 60); s.at(100, []); s.at(170, [])
  expect(s.texts()).toEqual(['The population died out.'])
})

test('those killed by the player are not told again as a crash', () => {
  const s = story()
  s.at(0, some(90)); s.c.struck(s.h, 80); s.at(10, some(10))
  expect(s.texts()).toEqual(['Your lightning killed 80.'])
})

test('what was done to a habitat is told apart from what came of it, for the chart', () => {
  const s = story()
  s.at(0, some(30)); s.c.changed(s.h, 'Acid', '20%'); s.c.struck(s.h, 2)
  s.h.upheave('famine', 60); s.at(20, some(30)); s.at(90, some(29))
  s.at(100, some(8))
  const told = s.c.entries.map(e => [e.text.split(' ').slice(0, 2).join(' '), !!e.cause])
  expect(told).toEqual([['Acid set', true], ['Your lightning', true], ['A famine', true], ['The population', false]])
  const famine = s.c.entries[2]
  expect(famine.since).toBeLessThan(famine.time)
})
