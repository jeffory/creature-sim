/**
 * Do live physics and fast-forward favour the same bodies? For a mix of random and evolved bodies, a group of
 * clones forages without births or deaths, and each mode reports net energy per creature per second.
 * Criterion, fixed beforehand: rank correlation of at least 0.7. Usage: agree.ts <part> <parts> | agree.ts report <files...>
 */
import { readFileSync } from 'node:fs'
import { FastForward } from '../src/sim/fast.ts'
import { ancestor, type Gene, mutate } from '../src/sim/genome.ts'
import { grow } from '../src/sim/growth.ts'
import { Habitat, TANK } from '../src/sim/habitat.ts'
import type { Creature } from '../src/sim/life.ts'
import { Live } from '../src/sim/live.ts'
import { Rng } from '../src/sim/rng.ts'
import { rankCorrelation } from '../src/sim/stats.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'

if (process.argv[2] === 'report') {
  const rows = process.argv.slice(3).flatMap(f => readFileSync(f, 'utf8').trim().split('\n').map(l => JSON.parse(l)))
  for (const t of [18, 4]) {
    const r = rows.filter(x => x.temp === t)
    const net = rankCorrelation(r.map(x => x.live.net), r.map(x => x.fast.net))
    // Net energy shares its cost rules between modes; food eaten depends on movement alone.
    const eaten = rankCorrelation(r.map(x => x.live.eaten), r.map(x => x.fast.eaten))
    console.log(`water ${t}: rank correlation of net energy ${net.toFixed(2)} over ${r.length} bodies  ${net >= 0.7 ? 'PASS' : 'FAIL'}; of food eaten alone ${eaten.toFixed(2)}`)
  }
} else {
  await initPhysics()
  const [part, parts] = process.argv.slice(2).map(Number), rng = new Rng(77)
  const swimmer = JSON.parse(readFileSync(new URL('../test/fixtures/muscle-swimmer.json', import.meta.url), 'utf8')) as Gene[]
  const genomes = [ancestor(), { ...ancestor(), genes: swimmer }]
  while (genomes.length < 32) { let g = ancestor(); for (let i = 2 + rng.int(12); i > 0; i--) g = mutate(g, rng, 1); genomes.push(g) }
  genomes.forEach((genome, i) => {
    if (i % parts !== part) return
    for (const temp of [18, 4]) {
      const net = (mode: 'live' | 'fast') => {
        const h = new Habitat({ ...TANK, size: [30, 20, 30], temp, founders: 8, foodRate: 2, maxFood: 40 }, 500 + i, genome)
        h.rules = { mortal: false, fertile: false }
        for (const c of h.creatures) while (!c.adult) c.growCell()
        const l = mode === 'live' ? new Live(h) : null, f = l ? null : new FastForward(h, new AbilityCache())
        for (let t = 0; t < 120; t++) { for (const c of h.creatures) c.energy = 0.4 * c.form.store; l ? l.run(1) : f!.step() }
        l?.dispose()
        const per = (f: (c: Creature) => number) => h.creatures.reduce((s, c) => s + f(c), 0) / (8 * 120)
        return { net: h.creatures.length ? per(c => c.eaten - c.spent) : -9, eaten: per(c => c.eaten) }
      }
      console.log(JSON.stringify({ i, temp, live: net('live'), fast: net('fast'), cells: grow(genome).cells.length }))
    }
  })
}
