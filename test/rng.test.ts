import { expect, test } from 'vitest'
import { Rng } from '../src/sim/rng.ts'

test('the same seed gives the same sequence and different seeds do not', () => {
  const draw = (seed: number) => { const r = new Rng(seed); return Array.from({ length: 20 }, () => r.next()) }
  expect(draw(7)).toEqual(draw(7))
  expect(draw(7)).not.toEqual(draw(8))
})

test('draws are spread evenly over their range', () => {
  const r = new Rng(1), counts = [0, 0, 0, 0]
  for (let i = 0; i < 8000; i++) counts[r.int(4)]++
  for (const c of counts) expect(Math.abs(c - 2000)).toBeLessThan(200)
})

test('gaussian draws have mean 0 and deviation 1', () => {
  const r = new Rng(2), xs = Array.from({ length: 20000 }, () => r.gauss())
  const mean = xs.reduce((a, b) => a + b) / xs.length
  expect(mean).toBeCloseTo(0, 1)
  expect(Math.sqrt(xs.reduce((a, x) => a + (x - mean) ** 2, 0) / xs.length)).toBeCloseTo(1, 1)
})

test('poisson draws have the requested mean', () => {
  const r = new Rng(3)
  let sum = 0
  for (let i = 0; i < 20000; i++) sum += r.poisson(0.7)
  expect(sum / 20000).toBeCloseTo(0.7, 1)
})
