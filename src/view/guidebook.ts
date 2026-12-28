import { grow } from '../sim/growth.ts'
import { DISCOVERIES } from './discoveries.ts'
import { HUES } from './families.ts'
import type { Fossil, Guide } from './guide.ts'
import { icon } from './icons.ts'
import type { Sitter } from './portrait.ts'
import { scenario } from './scenarios.ts'
import { clock } from './trend.ts'

const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const make = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...inside: (Node | string)[]) => { const e = Object.assign(document.createElement(tag), props); e.append(...inside); return e }
const placeOf = (id: string) => scenario(id, 'web').name
const LIVES: Record<Fossil['living'], string> = { light: 'light', prey: 'other creatures', food: 'food and plants' }

export interface BookHandlers {
  /** Portrays somebody in a canvas, or nobody. */
  portray: (s: Sitter | null, canvas: HTMLCanvasElement) => void
  revive: (f: Fossil, side: 0 | 1) => void
  forget: (f: Fossil) => void
  /** Whether any of a species are alive now. */
  living: (uid: string) => boolean
  /** What to call each habitat. */
  named: (side: number) => string
}

/** The window that shows the field guide: what evolution has done so far, and the species of the past. */
export class Guidebook {
  private box = get<HTMLDialogElement>('guide')
  private opener = get<HTMLButtonElement>('open-guide')
  private canvas = get<HTMLCanvasElement>('fossil-likeness')
  private guide: Guide
  private on: BookHandlers
  private page = 'discoveries'
  private chosen = ''

  constructor(guide: Guide, on: BookHandlers) {
    this.guide = guide
    this.on = on
    this.opener.onclick = () => { this.box.showModal(); this.draw() }
    this.box.addEventListener('close', () => on.portray(null, this.canvas))
    // Outside the window counts as closing it.
    this.box.onclick = e => { if (e.target === this.box) this.box.close() }
    get('guide-close').onclick = () => this.box.close()
    for (const b of this.pages) b.onclick = () => { this.page = b.dataset.page!; this.draw() }
    get('fossil-list').onclick = e => { const b = (e.target as Element).closest('button'); if (b) { this.chosen = b.dataset.uid!; this.draw() } }
    for (const b of this.box.querySelectorAll<HTMLButtonElement>('[data-side]')) b.onclick = () => { const f = this.fossil; if (f) { on.revive(f, Number(b.dataset.side) as 0 | 1); this.box.close() } }
    get('fossil-forget').onclick = () => { const f = this.fossil; if (f) { on.forget(f); this.chosen = ''; this.draw() } }
    this.count()
  }

  get open(): boolean { return this.box.open }
  private get pages(): HTMLButtonElement[] { return [...this.box.querySelectorAll<HTMLButtonElement>('[data-page]')] }
  private get fossil(): Fossil | undefined { return this.guide.fossils.find(f => f.uid === this.chosen) ?? this.guide.fossils[0] }

  /** Brings the number on the button up to date, and the window if it is open. */
  count(): void {
    get('guide-count').textContent = `${this.guide.seen.size} of ${DISCOVERIES.length}`
    if (this.open) this.draw()
  }

  private draw(): void {
    for (const b of this.pages) b.setAttribute('aria-pressed', String(b.dataset.page === this.page))
    get('discoveries').hidden = this.page !== 'discoveries'
    get('fossils').hidden = this.page !== 'fossils'
    if (this.page === 'fossils') this.drawFossils(); else { this.on.portray(null, this.canvas); this.drawDiscoveries() }
  }

  private drawDiscoveries(): void {
    get('discoveries').replaceChildren(...[...new Set(DISCOVERIES.map(d => d.group))].map(group => make('section', {},
      make('h3', { textContent: group }), ...(group === 'Bodies' ? [make('p', { textContent: 'A feature counts once three in ten creatures of a habitat carry it.' })] : []),
      make('ul', {}, ...DISCOVERIES.filter(d => d.group === group).map(d => {
        const seen = this.guide.seen.get(d.id)
        const li = make('li', { className: seen ? 'seen' : '' }, icon(d.id, !!seen), make('b', { textContent: d.name }), make('span', { textContent: seen ? `${d.tissue ? 'Common' : 'First seen'} in ${placeOf(seen.scenario)}, ${clock(seen.time)} in` : d.hint }))
        if (!seen) li.setAttribute('aria-label', `Not seen yet: ${d.name}. ${d.hint}`)
        return li
      })))))
  }

  private drawFossils(): void {
    const { fossils } = this.guide, f = this.fossil
    get('no-fossils').hidden = !!f
    get('fossil-list').hidden = get('fossil').hidden = !f
    if (!f) { this.on.portray(null, this.canvas); return }
    const on = (o: Fossil) => this.on.living(o.uid), alive = on(f)
    const list = get('fossil-list'), top = list.scrollTop, focused = list.contains(document.activeElement)
    list.replaceChildren(...fossils.map(o => {
      const dot = make('i'), b = make('button', {}, dot, make('b', { textContent: o.name }), make('span', { textContent: `${placeOf(o.scenario)}${on(o) ? ', alive' : ''}` }))
      dot.style.background = HUES[o.hue]
      b.dataset.uid = o.uid
      b.setAttribute('aria-pressed', String(o === f))
      return make('li', {}, b)
    }))
    list.scrollTop = top
    if (focused) list.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus()
    const body = grow(f.genome).cells, tissues = new Map<string, number>()
    for (const c of body) tissues.set(c.tissue, (tissues.get(c.tissue) ?? 0) + 1)
    this.canvas.setAttribute('aria-label', `Portrait of a ${f.name}`)
    get('fossil-name').textContent = f.name
    get('fossil-facts').replaceChildren(...([
      ['Now', alive ? 'Still alive' : 'Died out'], [alive ? 'Lives in' : 'Lived in', placeOf(f.scenario)], [alive ? 'Has lasted' : 'Lasted', `${clock(f.until - f.from)}, from ${clock(f.from)}`], [alive ? 'Lives on' : 'Lived on', LIVES[f.living]],
      ['Most alive at once', String(f.most)], ['One of its bodies', [...tissues].map(([t, n]) => `${n} ${t}`).join(', ')],
    ] as const).flatMap(([k, v]) => [make('dt', { textContent: k }), make('dd', { textContent: v })]))
    for (const b of this.box.querySelectorAll<HTMLButtonElement>('[data-side]')) b.textContent = this.on.named(Number(b.dataset.side))
    get('revive-what').textContent = alive ? 'Add ten more' : 'Bring back ten'
    this.on.portray({ id: 1, genome: f.genome, cells: body.length }, this.canvas)
  }
}
