import { expect, test } from 'vitest'
import type { Kind } from '../src/view/families.ts'
import { describe, layOut, worthShowing } from '../src/view/tree.ts'

const kind = (id: number, from: number, at: number, more: Partial<Kind> = {}): Kind => ({ id, uid: String(id), name: `K${id}`, hue: 0, from, at, alive: 5, living: 'food', cells: 3, ...more })

test('each species comes below the one it split from, the latest split first', () => {
  const rows = layOut([kind(1, 0, 0), kind(2, 1, 100), kind(3, 1, 300), kind(4, 2, 200), kind(5, 0, 400)])
  expect(rows.map(r => [r.kind.id, r.up])).toEqual([[1, 0], [3, 1], [2, 2], [4, 1], [5, 0]])
})

test('no line down to a species passes over one that was alive then', () => {
  const kinds = [kind(1, 0, 0), kind(2, 1, 100), kind(3, 1, 300), kind(4, 2, 200), kind(5, 3, 350), kind(6, 1, 50)], rows = layOut(kinds)
  rows.forEach((r, i) => { for (let j = i - r.up + 1; j < i; j++) if (r.up) expect(rows[j].kind.at).toBeGreaterThan(r.kind.at) })
})

test('a species whose forebear is forgotten is still shown', () => {
  expect(layOut([kind(7, 3, 100)])).toHaveLength(1)
})

test('a species is described by how it lives, or how it ended', () => {
  expect(describe(kind(1, 0, 0, { cells: 1.2, living: 'light' }))).toBe('light, 1 cell')
  expect(describe(kind(1, 0, 0, { alive: 0, gone: 3900 }))).toBe('died out at 1 h 5 min')
  expect(describe(kind(1, 0, 0, { alive: 0, gone: 60, left: true }))).toBe('left at 1 min')
})

test('of the long dead, only those the living came from are shown', () => {
  const dead = (id: number, from: number, gone: number) => kind(id, from, 1, { alive: 0, gone })
  const kinds = [dead(1, 0, 10), kind(2, 1, 5), dead(3, 1, 20), dead(4, 1, 30), dead(5, 1, 40), dead(6, 1, 50), dead(7, 3, 60)]
  // The latest three to go are 7, 6 and 5. The last came from 3, which holds it in place.
  expect(worthShowing(kinds).map(k => k.id)).toEqual([1, 2, 3, 5, 6, 7])
})
