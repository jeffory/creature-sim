import { HUES, type Kind } from './families.ts'
import { clock } from './trend.ts'

/** A species and where it goes in the tree: how many rows above it is the one it split from, or 0 if it split from none. */
export interface Row { kind: Kind; up: number }

/** The most of the dead shown, besides those the living came from. */
const DEAD = 3
/** The species worth showing: the living, those they came from, and the latest to go. */
export function worthShowing(kinds: readonly Kind[]): Kind[] {
  const by = new Map(kinds.map(k => [k.id, k])), shown = new Set<number>()
  const show = (k?: Kind) => { for (; k && !shown.has(k.id); k = by.get(k.from)) shown.add(k.id) }
  kinds.filter(k => k.alive || k.gone === undefined).forEach(show)
  // Those the dead came from are shown too, or the tree would fall apart.
  kinds.filter(k => !shown.has(k.id)).sort((a, b) => b.gone! - a.gone!).slice(0, DEAD).forEach(show)
  return kinds.filter(k => shown.has(k.id))
}

/** Lays out species so that each comes below the one it split from. The latest split comes first, so that no lines cross. */
export function layOut(kinds: readonly Kind[]): Row[] {
  const rows: Row[] = [], known = new Set(kinds.map(k => k.id))
  const place = (k: Kind, parent: number) => {
    const at = rows.push({ kind: k, up: parent < 0 ? 0 : rows.length - parent }) - 1
    for (const c of kinds.filter(c => c.from === k.id).sort((a, b) => b.at - a.at)) place(c, at)
  }
  for (const k of kinds.filter(k => !known.has(k.from))) place(k, -1)
  return rows
}

const LIVES: Record<Kind['living'], string> = { light: 'light', prey: 'prey', food: 'food' }
export const describe = (k: Kind): string => {
  if (!k.alive && k.gone !== undefined) return `${k.left ? 'left' : 'died out'} at ${clock(k.gone)}`
  const cells = Math.max(1, Math.round(k.cells))
  return `${LIVES[k.living]}, ${cells} cell${cells === 1 ? '' : 's'}`
}

/** Height of a row, which the lines between rows must match. */
const ROW = 26

/** The family tree of one habitat. Rows are kept from one drawing to the next, so that a press or the focus is never lost. */
export class Tree {
  readonly list = document.createElement('ol')
  private rows = new Map<number, HTMLLIElement>()
  /** The same scale for both habitats, so that their lines can be compared. */
  private scale = Object.assign(document.createElement('li'), { className: 'scale' })
  private rest = Object.assign(document.createElement('li'), { className: 'rest' })

  constructor(label: string, picked: (kind: number) => void) {
    this.list.setAttribute('aria-label', label)
    this.list.onclick = e => { const b = (e.target as Element).closest<HTMLButtonElement>('button'); if (b) picked(Number(b.dataset.kind)) }
  }

  draw(all: readonly Kind[], now: number, longest = now): void {
    const kinds = worthShowing(all), hidden = all.length - kinds.length
    const rows = layOut(kinds), end = Math.max(60, longest), across = (t: number) => `${100 * Math.min(1, t / end)}%`
    for (const [id, li] of this.rows) if (!kinds.some(k => k.id === id)) { li.remove(); this.rows.delete(id) }
    rows.forEach(({ kind: k, up }, i) => {
      let li = this.rows.get(k.id)
      if (!li) {
        li = document.createElement('li')
        li.innerHTML = '<button><b></b><span class="life"><i class="link"></i><i class="line"></i></span><em></em><span class="how"></span></button>'
        this.rows.set(k.id, li)
      }
      if (this.list.children[i] !== li) this.list.insertBefore(li, this.list.children[i] ?? null)
      const button = li.firstElementChild as HTMLButtonElement, [name, life, count, how] = button.children as unknown as HTMLElement[], [link, line] = life.children as unknown as HTMLElement[]
      const from = kinds.find(o => o.id === k.from), until = k.alive || k.gone === undefined ? now : k.gone
      button.dataset.kind = String(k.id)
      button.disabled = !k.alive
      button.title = `${from ? `Split off from ${from.name} at` : 'Here since'} ${clock(k.at)}${k.alive ? '. Click to pick one out.' : ''}`
      li.style.setProperty('--hue', HUES[k.hue])
      name.textContent = k.name; count.textContent = k.alive ? String(k.alive) : ''; how.textContent = describe(k)
      line.style.left = link.style.left = across(k.at)
      line.style.width = `calc(${100 * Math.max(0, until - k.at) / end}% + 2px)`
      // It breaks off wherever nobody was alive.
      const lasted = Math.max(1, until - k.at), part = (t: number) => `${(100 * Math.min(1, Math.max(0, (t - k.at) / lasted))).toFixed(1)}%`
      line.style.background = k.gaps?.length ? `linear-gradient(90deg, ${k.gaps.map(([a, b]) => `var(--hue) ${part(a)}, transparent ${part(a)} ${part(b)}, var(--hue) ${part(b)}`).join(', ')})` : ''
      link.style.height = `${up * ROW}px`
    })
    this.scale.innerHTML = kinds.length ? `<span></span><span class="ends"><span>0</span><span>${clock(end)}</span></span>` : ''
    this.list.insertBefore(this.scale, this.list.children[rows.length] ?? null)
    if (!hidden) this.rest.remove()
    else { this.rest.textContent = `${hidden} more died out earlier`; if (this.list.lastChild !== this.rest) this.list.append(this.rest) }
  }
}
