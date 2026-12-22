import { expect, test } from 'vitest'
import { TANK } from '../src/sim/habitat.ts'
import { DEFAULT_PAIR, paramsOf, SCENARIOS } from '../src/view/scenarios.ts'
import { CONTROLS, MOST_WEED, read, write } from '../src/view/settings.ts'
import { plantWeed } from '../src/sim/weed.ts'
import { Rng } from '../src/sim/rng.ts'

test('Warm and Cold are the formal experiment: only temperature differs', () => {
  expect(['warm', 'cold'].map(id => paramsOf(SCENARIOS.find(s => s.id === id)!, 1))).toEqual([{ ...TANK, solid: true, temp: 18 }, { ...TANK, solid: true, temp: 4 }])
})

test('scenarios have unique ids and names, and settings the sliders can show', () => {
  expect(new Set(SCENARIOS.map(s => s.id)).size).toBe(SCENARIOS.length)
  expect(new Set(SCENARIOS.map(s => s.name)).size).toBe(SCENARIOS.length)
  for (const s of SCENARIOS) {
    const p = paramsOf(s, 1)
    for (const c of CONTROLS) if (c.kind === 'range') {
      const v = read(c, p, s.weed ?? 0)
      expect(v, `${s.name}: ${c.name}`).toBeGreaterThanOrEqual(c.min)
      expect(v, `${s.name}: ${c.name}`).toBeLessThanOrEqual(c.max)
    }
  }
})

test('a slider reads back what it wrote', () => {
  for (const c of CONTROLS) if (c.kind === 'range' && c.key !== 'weed') {
    expect(read(c, { ...TANK, ...write(c, c.max) }, 0), c.name).toBeCloseTo(c.max)
  }
})

test('the most weed the slider allows always finds room', () => {
  for (let seed = 1; seed <= 300; seed++) expect(plantWeed(TANK.size, MOST_WEED, new Rng(seed))).toHaveLength(8)
})

test('the habitats open with scenarios that exist', () => {
  for (const id of DEFAULT_PAIR) expect(SCENARIOS.some(s => s.id === id)).toBe(true)
})
