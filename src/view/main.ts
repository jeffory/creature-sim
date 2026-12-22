import { TANK } from '../sim/habitat.ts'
import { type Details, type Frame, type Mode, TISSUE_ORDER } from './session.ts'
import { Tabletop, TISSUE_COLOUR } from './tanks.ts'
import { clock, SHOWN, Trend } from './trend.ts'
import type { ToWorker } from './worker.ts'

const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
/** The same ancestor in two waters: the settings of the formal experiment. */
const WATERS = [
  { id: 'warm', name: 'Warm', temp: 18, colour: '#d9631e', tint: '#e8933f' },
  { id: 'cold', name: 'Cold', temp: 4, colour: '#2a78d6', tint: '#3d86dc' },
]
const seed = Number(new URLSearchParams(location.search).get('seed')) || 1

const frames: (Frame | null)[] = [null, null], fresh = [false, false]
const workers = WATERS.map(({ temp }, i) => {
  const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  w.onmessage = (e: MessageEvent<Frame>) => { frames[i] = e.data; fresh[i] = true }
  w.onerror = e => { get(`tag-${WATERS[i].id}`).textContent = `${WATERS[i].name} water stopped: ${e.message}. Reload to restart.` }
  tell(w, { type: 'start', params: { ...TANK, temp }, seed })
  return w
})
function tell(w: Worker, m: ToWorker): void { w.postMessage(m) }

let watching = -1
const top = new Tabletop(get('scene'), TANK.size, WATERS.map(w => w.tint), watch)
function watch(tank: number, id: number): void {
  watching = id ? tank : -1
  workers.forEach((w, i) => tell(w, { type: 'select', id: i === tank ? id : 0 }))
}

const buttons = [...document.querySelectorAll<HTMLButtonElement>('#time button')]
for (const b of buttons) b.onclick = () => {
  workers.forEach(w => tell(w, { type: 'mode', mode: b.dataset.mode as Mode }))
  buttons.forEach(o => o.setAttribute('aria-pressed', String(o === b)))
}

for (const t of TISSUE_ORDER) {
  const li = document.createElement('li'), i = document.createElement('i')
  i.style.background = TISSUE_COLOUR[t]
  li.append(i, t[0].toUpperCase() + t.slice(1))
  get('key').append(li)
}

const trait = get<HTMLSelectElement>('trait'), asTable = get<HTMLButtonElement>('as-table'), trend = new Trend(get('plot'))
SHOWN.forEach((s, i) => trait.add(new Option(s.name, String(i))))
asTable.onclick = () => {
  const on = asTable.getAttribute('aria-pressed') !== 'true'
  asTable.setAttribute('aria-pressed', String(on))
  asTable.textContent = on ? 'Show as chart' : 'Show as table'
  drawDock()
}
trait.onchange = drawDock
const tags = WATERS.map(w => { const t = get(`tag-${w.id}`); t.textContent = `${w.name} water, ${w.temp}°`; return t })

const CAUSES = ['starved', 'froze', 'overheated', 'old age'] as const
function drawPanel(i: number, f: Frame): void {
  const total = Object.values(f.recentDeaths).reduce((a, b) => a + b, 0)
  const row = (name: string, n: number) => {
    const share = total ? 100 * n / total : 0
    return `<div class="bar" title="${n} of ${total} deaths"><span>${name[0].toUpperCase() + name.slice(1)}</span><span><i style="width:${share}%"></i></span><b>${share.toFixed(0)}%</b></div>`
  }
  get(`panel-${WATERS[i].id}`).innerHTML = f.population
    ? `<p><strong>${f.population}</strong>alive, up to generation ${f.generation}</p><h2>Causes of death, last 5 minutes</h2>${CAUSES.map(c => row(c, f.recentDeaths[c])).join('')}${f.recentDeaths.unsound ? row('unstable', f.recentDeaths.unsound) : ''}`
    : `<p><strong>Extinct</strong></p><p>Reload to start again, or add ?seed=2 to the address for a different history.</p>`
}

function drawCreature(d: Details | null): void {
  const box = get('creature')
  box.hidden = !d
  if (!d) return
  const body = Object.entries(d.tissues).map(([t, n]) => `${n} ${t}`).join(', ')
  const rows: [string, string][] = [
    ['Body', body], ['Grown', `${d.cells} of ${d.adultCells} cells`], ['Age', clock(d.age)], ['Energy', `${d.energy.toFixed(0)} of ${d.store.toFixed(0)}`],
    ['Body heat', `${d.temp.toFixed(0)}°`], ['Offspring', String(d.children)], ['Parent', d.parent ? `No. ${d.parent}` : 'None'],
    ['Drawn to food', d.instincts.food.toFixed(1)], ['Seeks comfort', d.instincts.comfort.toFixed(1)],
  ]
  // The button is never rebuilt, so a press cannot be lost between updates.
  box.querySelector('h2')!.textContent = `No. ${d.id}, generation ${d.generation}`
  box.querySelector('dl')!.innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')
}
get('creature').querySelector('button')!.onclick = () => { watch(-1, 0); get('creature').hidden = true }

function drawDock(): void {
  frames.forEach((f, i) => { if (f) drawPanel(i, f) })
  if (frames[0]) get('clock').textContent = `${clock(frames[0].time)} passed`
  trend.draw(WATERS.map((w, i) => ({ name: w.name, colour: w.colour, points: frames[i]?.history ?? [] })), Number(trait.value), asTable.getAttribute('aria-pressed') === 'true')
}

let dockAt = 0
function loop(now: number): void {
  frames.forEach((f, i) => { if (f && fresh[i]) { top.show(i, f); fresh[i] = false } })
  top.draw(tags)
  if (now - dockAt > 250) { dockAt = now; drawDock(); drawCreature(frames[watching]?.selected ?? null) }
  requestAnimationFrame(loop)
}
requestAnimationFrame(loop)
