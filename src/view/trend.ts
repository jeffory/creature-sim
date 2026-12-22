import type { HistoryPoint } from './session.ts'

export const SHOWN: { name: string; percent: boolean; value: (p: HistoryPoint) => number }[] = [
  { name: 'Insulated surface', percent: true, value: t => 100 * t.coat },
  { name: 'Cells per adult', percent: false, value: t => 2 ** t.size },
  { name: 'Body that is flagellum', percent: true, value: t => 100 * t.flagella },
  { name: 'Body that is mouth', percent: true, value: t => 100 * t.mouths },
  { name: 'Body that is muscle', percent: true, value: t => 100 * t.muscle },
  { name: 'Body that is leaf', percent: true, value: t => 100 * t.leaf },
  { name: 'Kinds of body living together', percent: false, value: t => t.variety },
]
/** `short` stands in for the name where the chart is narrow. */
export interface Series { name: string; short: string; colour: string; points: HistoryPoint[] }

const NS = 'http://www.w3.org/2000/svg'
function add(parent: Element, tag: string, attrs: Record<string, string | number>, text?: string): Element {
  const e = document.createElementNS(NS, tag)
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v))
  if (text !== undefined) e.textContent = text
  parent.append(e)
  return e
}
export const clock = (s: number) => {
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60
  return h ? `${h} h ${m} min` : m ? `${m} min` : `${Math.floor(s)} s`
}

/** Line chart of one trait over time, with a crosshair readout and a table alternative. */
export class Trend {
  private box: HTMLElement
  private hover: number | null = null
  private last: [Series[], number, boolean] | null = null

  constructor(box: HTMLElement) {
    this.box = box
    box.addEventListener('pointermove', e => { this.hover = e.clientX - box.getBoundingClientRect().left; this.redraw() })
    box.addEventListener('pointerleave', () => { this.hover = null; this.redraw() })
  }

  private redraw(): void { if (this.last && !this.last[2]) this.draw(...this.last) }

  draw(series: Series[], trait: number, table: boolean): void {
    this.last = [series, trait, table]
    const { value, percent } = SHOWN[trait], show = (v: number) => percent ? `${v.toFixed(0)}%` : v.toFixed(1)
    const end = Math.max(60, ...series.map(s => s.points.at(-1)?.time ?? 0))
    const nearest = (s: Series, t: number) => s.points.reduce<HistoryPoint | null>((b, p) => (!b || Math.abs(p.time - t) < Math.abs(b.time - t) ? p : b), null)
    if (table) { this.table(series, end, (s, t) => { const p = nearest(s, t); return p ? show(value(p)) : '' }); return }

    const w = this.box.clientWidth, h = this.box.clientHeight, left = 40, label = (s: Series) => (w < 520 ? s.short : s.name)
    const right = w - 72 - 7.2 * Math.max(...series.map(s => label(s).length)), top = 10, bottom = h - 22
    const peak = Math.max(percent ? 20 : 4, ...series.flatMap(s => s.points.map(value))) * 1.08
    const step = [1, 2, 5, 10, 20, 25, 50].find(s => peak / s <= 4) ?? 50
    const x = (t: number) => left + (right - left) * t / end, y = (v: number) => bottom - (bottom - top) * v / peak
    const svg = document.createElementNS(NS, 'svg')
    svg.setAttribute('role', 'img')
    svg.setAttribute('aria-label', `${SHOWN[trait].name} over time: ${series.map(s => s.name).join(' and ')}`)
    for (let v = 0; v <= peak; v += step) {
      add(svg, 'line', { x1: left, x2: right, y1: y(v), y2: y(v), stroke: 'var(--line)' })
      add(svg, 'text', { x: left - 7, y: y(v) + 4, 'text-anchor': 'end' }, percent ? `${v}%` : String(v))
    }
    for (const t of [0, end / 2, end]) add(svg, 'text', { x: x(t), y: h - 5, 'text-anchor': t ? (t === end ? 'end' : 'middle') : 'start' }, clock(t))
    const ends = series.map(s => (s.points.length ? y(value(s.points.at(-1)!)) : bottom))
    // Keep the two end labels from overlapping.
    const gap = ends[1] - ends[0], nudge = Math.max(0, 16 - Math.abs(gap)) / 2 * (gap < 0 ? -1 : 1)
    const lift = Math.max(0, Math.max(ends[0] - nudge, ends[1] + nudge) + 4 - bottom)
    series.forEach((s, i) => {
      if (!s.points.length) return
      add(svg, 'polyline', { points: s.points.map(p => `${x(p.time)},${y(value(p))}`).join(' '), fill: 'none', stroke: s.colour, 'stroke-width': 2, 'stroke-linejoin': 'round' })
      const p = s.points.at(-1)!
      add(svg, 'circle', { cx: x(p.time), cy: ends[i], r: 4.5, fill: s.colour, stroke: 'var(--surface)', 'stroke-width': 2 })
      // Tanks may have run for different times, so labels line up at the side, clear of the other line.
      const level = ends[i] + 4 + (i ? nudge : -nudge) - lift
      add(svg, 'circle', { cx: right + 15, cy: level - 4, r: 4, fill: s.colour })
      add(svg, 'text', { class: 'end', x: right + 24, y: level }, `${label(s)} ${show(value(p))}`)
    })
    this.box.replaceChildren(svg)
    if (this.hover === null || this.hover < left || this.hover > right) return
    const t = (this.hover - left) / (right - left) * end, tip = document.createElement('div')
    tip.id = 'tip'
    add(svg, 'line', { x1: this.hover, x2: this.hover, y1: top, y2: bottom, stroke: 'var(--soft)' })
    tip.append(clock(t))
    for (const s of series) {
      const p = nearest(s, t)
      if (!p) continue
      const row = document.createElement('span'), key = document.createElement('i'), strong = document.createElement('strong')
      key.style.background = s.colour; strong.textContent = show(value(p))
      row.append(key, strong, ` ${s.name}`)
      tip.append(row)
    }
    tip.style.left = `${this.hover > w / 2 ? this.hover - 190 : this.hover + 12}px`
    this.box.append(tip)
  }

  private table(series: Series[], end: number, cell: (s: Series, t: number) => string): void {
    const table = document.createElement('table'), head = table.createTHead().insertRow(), body = table.createTBody()
    for (const h of ['Time', ...series.map(s => s.name)]) { const th = document.createElement('th'); th.scope = 'col'; th.textContent = h; head.append(th) }
    for (let i = 0; i <= 10; i++) {
      const t = end * i / 10, row = body.insertRow()
      for (const v of [clock(t), ...series.map(s => cell(s, t))]) row.insertCell().textContent = v
    }
    const scroll = this.box.scrollTop
    this.box.replaceChildren(table)
    this.box.scrollTop = scroll
  }
}
