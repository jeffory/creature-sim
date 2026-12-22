import { beforeAll, expect, test } from 'vitest'
import { initPhysics } from '../src/sim/swim.ts'
import { keep, matches, readKept } from '../src/view/keeping.ts'
import { paramsOf, SCENARIOS } from '../src/view/scenarios.ts'
import { Session } from '../src/view/session.ts'

beforeAll(initPhysics)
const reef = SCENARIOS.find(s => s.id === 'reef')!
const kept = () => keep({ scenario: reef, seed: 4, weed: 0, changed: true }, new Session(paramsOf(reef, 4), 4).save())

test('a kept tank reads back whole', () => { const k = kept(); expect(readKept(JSON.stringify(k))).toEqual(JSON.parse(JSON.stringify(k))) })

test('anything else is turned away', () => {
  const k = kept()
  for (const bad of [null, '', 'x', '{}', '[]', JSON.stringify({ ...k, kind: 'other' }), JSON.stringify({ ...k, scenario: 'nowhere' }), JSON.stringify({ ...k, session: {} }),
    JSON.stringify({ ...k, session: { ...k.session, habitat: { ...k.session.habitat, params: { ...k.session.habitat.params, size: [9, 9, 9] } } } })]) expect(readKept(bad)).toBeNull()
})

test('a kept tank is taken up only where the address asks for it, or for nothing', () => {
  const k = kept()
  expect(matches(k, null, null)).toBe(true)
  expect(matches(k, 'reef', '4')).toBe(true)
  expect(matches(k, 'reef', '5')).toBe(false)
  expect(matches(k, 'web', '4')).toBe(false)
})
