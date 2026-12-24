import { expect, test } from 'vitest'
import { bodyReach, FastForward, mouthReach } from '../src/sim/fast.ts'
import { ancestor, type Gene } from '../src/sim/genome.ts'
import { Habitat, TANK } from '../src/sim/habitat.ts'
import { born } from '../src/sim/life.ts'
import type { Ability, AbilityCache } from '../src/sim/trial.ts'

const gene = (g: Partial<Gene>): Gene => ({ parent: 0, dir: 1, size: [1, 1, 1], tissue: 'flesh', repeat: 1, mirror: false, shift: [0, 0], joint: null, ...g })
const stub = [gene({ tissue: 'mouth' })]
const neck = [gene({ size: [4, 1, 1] }), gene({ parent: 1, tissue: 'mouth' })]
const grown = (genes: Gene[], id = 1, food = 1, hunt = 0) => {
  const a = ancestor(), c = born(id, { ...a, genes, instincts: { ...a.instincts, food, hunt, comfort: 0, flee: 0, restraint: 0 } }, 8, [20, 10, 20])
  while (!c.adult) c.growCell()
  return c
}
/** Every body swims alike, so that only its shape can make a difference. */
const alike = (speed: number) => { const can: Ability = { sound: true, speed, thrustPower: 0, musclePower: 0, power: 0 }; return { now: () => can } as unknown as AbilityCache }

test('a mouth on a neck reaches further than one beside the core', () => {
  const [near, far] = [grown(stub), grown(neck)]
  expect(near.form.mouths.length).toBe(far.form.mouths.length)
  expect(mouthReach(far)).toBeGreaterThan(mouthReach(near) + 1)
  expect(bodyReach(far)).toBeGreaterThan(bodyReach(near) + 1)
})

test('in fast-forward, mouths that reach further find more food', () => {
  const found = (genes: Gene[]) => {
    let eaten = 0
    for (let seed = 1; seed <= 6; seed++) {
      const h = new Habitat({ ...TANK, founders: 0 }, seed), f = new FastForward(h, alike(0.4))
      h.rules = { ...h.rules, mortal: false, fertile: false }
      for (let i = 0; i < 8; i++) { const c = grown(genes, i + 1); c.pos = h.anywhere(); h.creatures.push(c) }
      for (let t = 0; t < 300; t++) { for (const c of h.creatures) c.energy = 5; f.step() }
      eaten += h.eaten
    }
    return eaten
  }
  expect(found(neck) / found(stub)).toBeGreaterThan(1.05)
})

test('in fast-forward, a sprawling prey is caught sooner than a compact one', () => {
  const survived = (genes: Gene[]) => {
    let seconds = 0
    for (let seed = 1; seed <= 200; seed++) {
      const h = new Habitat({ ...TANK, founders: 0, foodRate: 0, biting: true }, seed), hunter = grown(stub, 1, 0, 1), prey = grown(genes, 2, 0)
      h.rules = { ...h.rules, mortal: false, fertile: false }
      prey.pos = [25, 10, 20]
      h.creatures.push(hunter, prey); h.food = []
      const f = new FastForward(h, alike(0.3))
      while (prey.hurt === 0 && seconds < 1e6) { hunter.energy = 5; f.step(); seconds++; if (h.time > 60) break }
    }
    return seconds
  }
  expect(survived(neck) / survived(stub)).toBeLessThan(0.95)
})
