/** Draws the commonest body from each formal run, warm above cold. Usage: portraits.ts <results dir> <out.svg> */
import { readFileSync, writeFileSync } from 'node:fs'
import { grow } from '../src/sim/growth.ts'
import { sheet } from './sheet.ts'
const [dir, out] = process.argv.slice(2)
const row = (kind: string, seeds: number[]) => seeds.map(s => {
  const r = JSON.parse(readFileSync(`${dir}/${kind}-${s}.json`, 'utf8'))
  return { body: grow(r.bodies[0].genome), label: `${kind} ${s} (${r.bodies[0].n} of ${r.population})` }
})
const first = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], rest = first.map(s => s + 10)
writeFileSync(out, sheet([...row('warm', first), ...row('cold', first), ...row('warm', rest), ...row('cold', rest)], 10, 120))
