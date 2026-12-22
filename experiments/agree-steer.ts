/**
 * Do both speeds agree on creatures with two urges at once: hunting or foraging while drawn to light or upstream?
 * Creatures of fixed bodies and instincts, kept hungry and at a steady number.
 * Usage: agree-steer.ts <seed> [case]. Prints energy from prey and from food, each per second, in live and fast.
 */
import { FastForward } from '../src/sim/fast.ts'
import { ancestor, type Gene } from '../src/sim/genome.ts'
import { Habitat, type HabitatParams, TANK } from '../src/sim/habitat.ts'
import { born, type Creature } from '../src/sim/life.ts'
import { Live } from '../src/sim/live.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'

await initPhysics()
const gene = (g: Partial<Gene>): Gene => ({ parent: 0, dir: 1, size: [1, 1, 1], tissue: 'flesh', repeat: 1, mirror: false, shift: [0, 0], joint: null, ...g })
const HUNTER = [gene({ dir: 0, tissue: 'mouth' }), gene({ tissue: 'flagellum', size: [2, 2, 1] })], CHUNK = [gene({ size: [2, 2, 2] })]
interface Kind { n: number; genes: Gene[]; gape?: number; inst: Record<string, number> }
const hunters = (inst: Record<string, number>, gape = 0): Kind => ({ n: 8, genes: HUNTER, gape, inst: { food: 0, hunt: 1, restraint: 0, ...inst } })
const prey = (inst: Record<string, number>, genes = CHUNK): Kind => ({ n: 25, genes, inst }), grazers = (inst: Record<string, number>): Kind => ({ n: 15, genes: [], inst })
const CASES: Record<string, [Partial<HabitatParams>, Kind[]]> = {
  'bite, no second urge': [{ biting: true }, [hunters({}), prey({})]],
  'bite, all light 1.2': [{ biting: true }, [hunters({ light: 1.2 }), prey({ light: 1.2 })]],
  'bite, light 1.2, prey 0.6': [{ biting: true }, [hunters({ light: 1.2 }), prey({ light: 0.6 })]],
  'bite and graze, light 0.5': [{ biting: true }, [hunters({ food: 1, hunt: 0.4, light: 0.5 }), prey({ light: 0.5 })]],
  'swallow, all light 1.2': [{ swallowing: true }, [hunters({ light: 1.2 }, 1), prey({ light: 1.2 }, [])]],
  'bite, all upstream 1.2': [{ biting: true, current: 0.4 }, [hunters({ upstream: 1.2 }), prey({ upstream: 1.2 })]],
  'graze, light 0.8': [{}, [grazers({ light: 0.8 })]],
  'graze, light 0.9': [{}, [grazers({ light: 0.9 })]],
  'graze, upstream 0.7': [{ current: 0.4 }, [grazers({ upstream: 0.7 })]],
  ...Object.fromEntries([[18, 14, 0.2], [18, 30, 0.2], [18, 30, 0.6], [18, 22, 0.4], [3, 14, 0.2], [3, 40, 0.2], [3, 40, 0.6]].map(([temp, ventHeat, comfort]) =>
    [`vents, water ${temp}, ${ventHeat} hotter, comfort ${comfort}`, [{ temp, vents: 3, ventHeat, foodRate: 8 }, [grazers({ comfort })]] as [Partial<HabitatParams>, Kind[]]])),
  'vents, water 18, 30 hotter, comfort 0.4, with a tail': [{ temp: 18, vents: 3, ventHeat: 30, foodRate: 8 }, [{ ...grazers({ comfort: 0.4 }), genes: [gene({ tissue: 'flagellum', size: [2, 1, 1] })] }]],
  'graze, upstream 0.9': [{ current: 0.4 }, [grazers({ upstream: 0.9 })]],
}
const seed = Number(process.argv[2]), only = process.argv[3], cache = new AbilityCache(), a = ancestor(), SETTLE = 40, SECONDS = 120
for (const [name, [params, kinds]] of Object.entries(CASES)) {
  if (only && !name.startsWith(only)) continue
  const out: Record<string, number> = {}
  for (const live of [true, false]) {
    const h = new Habitat({ ...TANK, founders: 0, ...params }, seed), first = new Set<Creature>()
    h.rules = { ...h.rules, mortal: false, fertile: false }
    let id = 1
    const kindOf = new Map<number, number>(), make = (k: number): Creature => {
      const { genes, gape = 0, inst } = kinds[k], pos = h.anywhere()
      if (h.flowing) pos[0] /= 2
      const c = born(id++, { ...a, genes, gape, instincts: { ...a.instincts, comfort: 0, flee: 0, ...inst } }, 10, pos)
      while (!c.adult) c.growCell()
      kindOf.set(c.id, k)
      if (!k) first.add(c)
      return c
    }
    kinds.forEach(({ n }, k) => { for (let i = 0; i < n; i++) h.creatures.push(make(k)) })
    const l = live ? new Live(h, cache) : null, f = new FastForward(h, cache), sum = () => [...first].reduce((s, c) => [s[0] + c.hunted, s[1] + c.eaten - c.hunted], [0, 0])
    let before = [0, 0]
    for (let t = 0; t < SETTLE + SECONDS; t++) {
      if (t === SETTLE) before = sum()
      for (const c of h.creatures) c.energy = 8
      if (l) l.run(1); else f.step()
      const more = kinds.flatMap(({ n }, k) => Array.from({ length: n - h.creatures.filter(c => kindOf.get(c.id) === k).length }, () => make(k)))
      if (more.length) { if (l) l.admit(more); else h.creatures.push(...more) }
    }
    const [p, e] = sum().map((v, i) => (v - before[i]) / SECONDS / kinds[0].n), way = live ? 'live' : 'fast'
    out[`${way}Prey`] = +p.toFixed(3); out[`${way}Food`] = +e.toFixed(3)
    l?.dispose()
  }
  console.log(JSON.stringify({ name, seed, ...out }))
}
