import { expect, test } from 'vitest'
import { FINGER, nearestTo } from '../src/view/tap.ts'

test('a tap picks the nearest spot within a finger of it', () => {
  expect(nearestTo(100, 100, [110, 100, 104, 103, 100, 120])).toBe(1)
})

test('a tap too far from everything picks nothing', () => {
  expect(nearestTo(100, 100, [])).toBe(-1)
  expect(nearestTo(100, 100, [100 + FINGER + 1, 100])).toBe(-1)
  expect(nearestTo(100, 100, [100 + FINGER, 100])).toBe(0)
})

test('spots behind the viewer are never picked', () => {
  expect(nearestTo(100, 100, [NaN, NaN, 115, 100])).toBe(1)
})
