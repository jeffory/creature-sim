import type { HabitatParams } from '../sim/habitat.ts'
import { UPHEAVALS, type Upheaval } from '../sim/upheaval.ts'
import type { Scenario } from './scenarios.ts'
import { CONTROLS, read, shown, write } from './settings.ts'

export interface PanelHandlers {
  change: (params: Partial<HabitatParams>, weed?: number) => void
  /** Puts back the settings of the scenario without starting over. */
  undo: () => void
  restart: (seed: number) => void
  keep: () => void
  open: (file: File) => void
  upheave: (kind: Upheaval) => void
  closed: () => void
}
export interface TankSettings { scenario: Scenario; seed: number; params: HabitatParams; weed: number; changed: boolean }

function make<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = Object.assign(document.createElement(tag), props)
  e.append(...children)
  return e
}

/** One tank's settings, tucked away until asked for. */
export class SettingsPanel {
  private box: HTMLElement
  private about = make('p')
  private notice = make('p', { className: 'notice' })
  private seed = make('input', { type: 'number', min: '1', step: '1' })
  private undo = make('button', { textContent: 'Undo changes' })
  private rows: { row: HTMLElement; show: (s: TankSettings) => void }[] = []
  private closed: () => void
  private title: HTMLElement
  private side: string

  constructor(box: HTMLElement, side: string, on: PanelHandlers) {
    this.box = box
    this.side = side
    this.title = make('h2', { id: `${box.id}-title` })
    this.closed = on.closed
    const close = make('button', { textContent: 'Close', onclick: () => this.close() })
    const restart = (seed: number) => on.restart(Math.max(1, Math.floor(seed) || 1))
    this.undo.onclick = on.undo
    this.seed.onkeydown = e => { if (e.key === 'Enter') restart(this.seed.valueAsNumber) }
    box.onkeydown = e => { if (e.key === 'Escape') this.close() }
    box.append(
      make('header', {}, this.title, close),
      this.about,
      make('div', { className: 'again' },
        make('label', { title: 'The same seed and settings always start the same way' }, 'Seed ', this.seed),
        make('button', { textContent: 'Restart', onclick: () => restart(this.seed.valueAsNumber) }),
        make('button', { textContent: 'New seed', title: 'Restart with a different history', onclick: () => restart(1 + Math.floor(Math.random() * 9999)) })),
    )
    const pick = make('input', { type: 'file', accept: '.json,application/json', hidden: true })
    pick.onchange = () => { const f = pick.files?.[0]; pick.value = ''; if (f) on.open(f) }
    this.notice.setAttribute('role', 'status')
    box.append(make('div', { className: 'keep' },
      make('button', { textContent: 'Save to file', title: 'Keeps this habitat and everyone in it', onclick: on.keep }),
      make('button', { textContent: 'Open file', title: 'Replaces this habitat with a saved one', onclick: () => pick.click() }), pick, this.notice))
    const kinds = UPHEAVALS.map(k => make('button', { textContent: k[0].toUpperCase() + k.slice(1), onclick: () => on.upheave(k) }))
    box.append(make('fieldset', { className: 'unleash' }, make('legend', { textContent: 'Unleash an upheaval' }), ...kinds))
    for (const c of CONTROLS) {
      const id = `${box.id}-${c.key}`, hint = make('small', { id: `${id}-hint`, textContent: c.hint, hidden: !c.hint }), name = make('label', { htmlFor: id, textContent: c.name })
      const input = make('input', { id })
      if (c.hint) input.setAttribute('aria-describedby', hint.id)
      if (c.kind === 'switch') {
        input.type = 'checkbox'
        input.setAttribute('role', 'switch')
        input.oninput = () => on.change({ [c.key]: input.checked })
        this.rows.push({ row: make('div', { className: 'control' }, name, input, hint), show: s => { input.checked = s.params[c.key] } })
      } else {
        // The limits must come before the value, or the browser clips it to its own.
        Object.assign(input, { type: 'range', min: String(c.min), max: String(c.max), step: String(c.step) })
        const value = make('output', { htmlFor: id } as object)
        input.oninput = () => on.change(write(c, input.valueAsNumber), c.key === 'weed' ? input.valueAsNumber / c.scale! : undefined)
        this.rows.push({
          row: make('div', { className: 'control' }, name, value, input, hint),
          show: s => {
            const v = +read(c, s.params, s.weed).toFixed(2)
            if (document.activeElement !== input || Math.abs(input.valueAsNumber - v) > c.step) input.value = String(v)
            value.textContent = c.show(v)
            input.setAttribute('aria-valuetext', c.show(v))
          },
        })
      }
    }
    box.append(...this.rows.map(r => r.row), this.undo)
  }

  get open(): boolean { return !this.box.hidden }
  /** Says how saving or opening went. */
  say(text: string): void { this.notice.textContent = text }
  show(): void { this.box.hidden = false; this.box.querySelector('button')!.focus() }
  close(): void { this.box.hidden = true; this.closed() }

  update(s: TankSettings): void {
    this.about.textContent = s.changed ? `${s.scenario.name}, with your changes.` : s.scenario.about
    this.undo.disabled = !s.changed
    this.title.textContent = `${s.scenario.name}, ${this.side.toLowerCase()}`
    if (document.activeElement !== this.seed) this.seed.value = String(s.seed)
    CONTROLS.forEach((c, i) => { this.rows[i].row.hidden = !shown(c, s.params); this.rows[i].show(s) })
  }
}
