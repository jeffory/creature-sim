/**
 * Are creatures suited to the water they evolved in? Populations evolve apart, then ten from each move in with others.
 * transplant.ts evolve <scenario> <seed> <seconds> <out.json>
 * transplant.ts move <donors.json> <host.json> <seconds>   prints how large the newcomers' line became
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { FastForward } from '../src/sim/fast.ts'
import { Habitat } from '../src/sim/habitat.ts'
import { Rng } from '../src/sim/rng.ts'
import { pack, packCreature, unpack } from '../src/sim/save.ts'
import { initPhysics } from '../src/sim/swim.ts'
import { AbilityCache } from '../src/sim/trial.ts'
import { paramsOf, SCENARIOS } from '../src/view/scenarios.ts'

await initPhysics()
const [task, a, b, c, out] = process.argv.slice(2)
function run(h: Habitat, seconds: number): void { const f = new FastForward(h, new AbilityCache()); for (let t = 0; t < seconds; t++) f.step() }

if (task === 'evolve') {
  // Spores would hatch as natives whatever their descent, so there are none.
  const h = new Habitat({ ...paramsOf(SCENARIOS.find(s => s.id === a)!, Number(b)), spores: 0 }, Number(b))
  run(h, Number(c))
  writeFileSync(out, JSON.stringify(pack(h)))
} else {
  const donors = unpack(JSON.parse(readFileSync(a, 'utf8'))), host = unpack(JSON.parse(readFileSync(b, 'utf8'))), rng = new Rng(1)
  const adults = donors.creatures.filter(x => x.adult), name = (f: string) => f.replace(/.*\//, '').replace('.json', '')
  if (adults.length >= 10 && host.creatures.length >= 10) {
    const party = Array.from({ length: 10 }, () => adults.splice(rng.int(adults.length), 1)[0])
    // They take the places of ten natives, so that the water is no more crowded than before.
    for (let i = 0; i < 10; i++) host.creatures.splice(rng.int(host.creatures.length), 1)
    host.creatures.push(...host.welcome(party.map(packCreature)))
    const start = 10 / host.creatures.length
    run(host, Number(c))
    const n = host.creatures.length, line = host.creatures.filter(x => x.line).length
    console.log(JSON.stringify({ from: name(a), to: name(b), start, share: line / Math.max(1, n), n }))
  } else console.log(JSON.stringify({ from: name(a), to: name(b), start: NaN, share: NaN, n: 0 }))
}
