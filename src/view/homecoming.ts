import type { Entry } from './chronicle.ts'
import type { Away } from './session.ts'
import { clock } from './trend.ts'

/** A habitat that time has passed by. `away` is what its session says of playing it out. */
export interface Gone { side: string; name: string; seconds: number; away: Away | null; population: number; story: readonly Entry[] }

const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
/** Latest events told of each habitat. The rest is in its story. */
const TOLD = 5

/** What to say of a habitat once its time has been played out. */
export function outcome({ away, population }: Pick<Gone, 'away' | 'population'>): string {
  if (!away) return ''
  const played = away.total - away.left, change = `${away.before} alive then, ${population} now.`
  if (!away.done) return `You stopped it after ${clock(played)} of ${clock(away.total)}. ${change}`
  if (away.done === 'spared') return `Stopped after ${clock(played)}, just before everyone died. ${change}`
  return `All ${clock(played)} went by. ${change}`
}

/** The window that offers to play out time away, shows it passing, and tells what happened. */
export class Homecoming {
  private box = get<HTMLDialogElement>('away')
  private stage: 'closed' | 'asking' | 'playing' | 'told' = 'closed'
  private on: { play: () => void; stop: () => void; /** Discoveries made meanwhile. */ news: () => readonly string[] }

  constructor(on: Homecoming['on']) {
    this.on = on
    get('away-play').onclick = () => { this.stage = 'playing'; on.play(); this.dress() }
    get('away-stop').onclick = () => { on.stop(); this.stage = 'told'; this.dress() }
    get('away-close').onclick = () => this.box.close()
    this.box.addEventListener('close', () => { if (this.stage === 'playing') this.on.stop(); this.stage = 'closed' })
  }

  get open(): boolean { return this.stage !== 'closed' }

  ask(gone: readonly Gone[]): void {
    if (this.stage === 'closed') { this.stage = 'asking'; this.box.showModal(); get('away-play').focus() }
    this.dress()
    this.draw(gone)
  }

  private dress(): void {
    get('away-title').textContent = this.stage === 'told' ? 'While you were away' : this.stage === 'playing' ? 'Playing out your time away' : 'Welcome back'
    get('away-play').hidden = this.stage !== 'asking'
    get('away-stop').hidden = this.stage !== 'playing'
    get('away-close').hidden = this.stage === 'playing'
    get('away-close').textContent = this.stage === 'asking' ? 'Leave it as it was' : 'Close'
    get('away-close').classList.toggle('main', this.stage === 'told')
  }

  draw(gone: readonly Gone[]): void {
    if (this.stage === 'closed') return
    if (this.stage === 'playing' && gone.every(g => g.away?.done)) { this.stage = 'told'; this.dress(); get('away-close').focus() }
    const longest = Math.max(...gone.map(g => g.seconds))
    get('away-about').textContent = this.stage === 'asking'
      ? `${clock(longest)} ${gone.length > 1 ? 'could have passed in your habitats' : `could have passed in ${gone[0].name}`}. Play it out now? An hour takes a few minutes. You can stop whenever you like, and it stops by itself before everyone dies out.`
      : this.stage === 'playing' ? 'You can stop at any moment and keep what has happened so far.' : `${this.on.news().length ? `New in the field guide: ${this.on.news().join(', ')}. ` : ''}The whole story is under Story.`
    get('away-each').hidden = this.stage === 'asking'
    if (this.stage === 'asking') return
    get('away-each').replaceChildren(...gone.map(g => {
      const part = document.createElement('section'), title = Object.assign(document.createElement('h3'), { textContent: gone.length > 1 ? `${g.side}: ${g.name}` : g.name })
      part.append(title)
      const total = g.away?.total ?? g.seconds, played = g.away ? total - g.away.left : 0
      if (this.stage === 'playing') {
        const bar = Object.assign(document.createElement('progress'), { max: total, value: g.away?.done ? total : played })
        bar.setAttribute('aria-label', `Time played out in the ${g.side.toLowerCase()} habitat`)
        part.append(bar, Object.assign(document.createElement('p'), { textContent: g.away?.done === 'spared' ? 'Stopped before an extinction.' : played ? `${clock(played)} of ${clock(total)}, ${g.population} alive` : 'Getting ready' }))
        return part
      }
      part.append(Object.assign(document.createElement('p'), { textContent: outcome(g) }))
      const events = g.story.filter(e => g.away && e.time > g.away.from), list = document.createElement('ol')
      for (const e of events.slice(-TOLD).reverse()) {
        const li = document.createElement('li'), time = document.createElement('time')
        time.textContent = clock(e.time)
        li.append(time, e.text)
        list.append(li)
      }
      part.append(events.length ? list : Object.assign(document.createElement('p'), { textContent: 'Nothing much happened.' }))
      return part
    }))
  }
}
