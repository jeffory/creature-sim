import type { Entry } from './chronicle.ts'
import type { HistoryPoint } from './session.ts'

export const SHOWN: { name: string; percent: boolean; value: (p: HistoryPoint) => number }[] = [
  { name: 'Cells per adult', percent: false, value: t => 2 ** t.size },
  { name: 'Insulated surface', percent: true, value: t => 100 * t.coat },
  { name: 'Body that is flagellum', percent: true, value: t => 100 * t.flagella },
  { name: 'Body that is mouth', percent: true, value: t => 100 * t.mouths },
  { name: 'Body that is muscle', percent: true, value: t => 100 * t.muscle },
  { name: 'Body that is leaf', percent: true, value: t => 100 * t.leaf },
  { name: 'Kinds of body living together', percent: false, value: t => t.variety },
]
/** `short` stands in for the name where the chart is narrow. */
export interface Series { name: string; short: string; colour: string; points: HistoryPoint[]; story: readonly Entry[] }

/** How near the pointer must be to a mark to read it, in pixels, and the most read at once for each habitat. */
const NEAR = 5, MOST_NOTES = 3
/** Seconds between the rows of the table, and the most rows. */
const STEPS = [5, 10, 30, 60, 120, 300, 600, 1200, 1800, 3600, 7200, 14400, 43200], MOST_ROWS = 12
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
    const spacing = (s: Series) => (s.points.at(-1)?.time ?? 0) / Math.max(1, s.points.length - 1)
    // Nothing is known of a habitat after its own time ends.
    const nearest = (s: Series, t: number) => t > (s.points.at(-1)?.time ?? 0) + Math.max(5, spacing(s)) ? null : s.points.reduce<HistoryPoint | null>((b, p) => (!b || Math.abs(p.time - t) < Math.abs(b.time - t) ? p : b), null)
    if (table) { this.table(series, end, (s, t) => { const p = nearest(s, t); return p ? show(value(p)) : '–' }); return }

    const w = this.box.clientWidth, h = this.box.clientHeight, left = 40, label = (s: Series) => (w < 520 && s.name.length > 12 ? s.short : s.name)
    const right = w - 72 - 7.2 * Math.max(...series.map(s => label(s).length)), marks = series.map(s => s.story.filter(e => e.cause && e.time <= end)), top = marks.some(m => m.length) ? 24 : 10, bottom = h - 22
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
    // What was done to each habitat, in a row of its own above the lines.
    marks.forEach((m, i) => m.forEach(e => {
      const said = add(svg, 'g', {})
      add(said, 'title', {}, `${clock(e.time)}: ${e.text}`)
      const to = x(e.time), from = Math.min(to - 3, x(e.since ?? e.time))
      // A dotted line ties each to the lines below, and a flag shows whose it is.
      add(svg, 'line', { x1: to, x2: to, y1: 10 + 9 * i, y2: bottom, stroke: series[i].colour, 'stroke-dasharray': '2 3', opacity: 0.6 })
      add(said, 'rect', { x: Math.max(left, from), y: 4 + 9 * i, width: Math.max(3, to - Math.max(left, from)), height: 6, rx: 1.5, fill: series[i].colour })
      add(said, 'path', { d: `M${to} ${4 + 9 * i}h8l-2.5 3l2.5 3h-8z`, fill: series[i].colour })
    }))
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
    marks.forEach((m, i) => m.filter(e => this.hover! >= x(e.since ?? e.time) - NEAR && this.hover! <= x(e.time) + NEAR).slice(-MOST_NOTES).forEach(e => {
      const note = document.createElement('p'), key = document.createElement('i')
      key.style.background = series[i].colour
      note.append(key, e.text)
      tip.append(note)
    }))
    if (this.hover > w / 2) tip.style.right = `${w - this.hover + 12}px`; else tip.style.left = `${this.hover + 12}px`
    this.box.append(tip)
  }

  private table(series: Series[], end: number, cell: (s: Series, t: number) => string): void {
    const table = document.createElement('table'), head = table.createTHead().insertRow(), body = table.createTBody()
    for (const h of ['Time', ...series.map(s => s.name)]) { const th = document.createElement('th'); th.scope = 'col'; th.textContent = h; head.append(th) }
    // Round times, so that what was read once still stands when more has passed.
    const step = STEPS.find(s => end / s <= MOST_ROWS) ?? 86400
    for (let t = 0; t <= end; t += step) {
      const row = body.insertRow()
      for (const v of [clock(t), ...series.map(s => cell(s, t))]) row.insertCell().textContent = v
    }
    const scroll = this.box.scrollTop
    this.box.replaceChildren(table)
    this.box.scrollTop = scroll
  }
}
