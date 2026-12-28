import type { Touch } from '../sim/handling.ts'
import type { Death } from '../sim/life.ts'
import { type Meal, TANK } from '../sim/habitat.ts'
import { Guide } from './guide.ts'
import { Guidebook } from './guidebook.ts'
import { type Gone, Homecoming } from './homecoming.ts'
import { keep, type Kept, matches, readKept, timeAway } from './keeping.ts'
import { HUES } from './families.ts'
import { SettingsPanel, type TankSettings } from './panel.ts'
import { DEFAULT_PAIR, paramsOf, type Scenario, scenario, SCENARIOS } from './scenarios.ts'
import { type Details, type Frame, type Mode, TISSUE_ORDER } from './session.ts'
import { type Dress, Tabletop, TISSUE_COLOUR, type Tool } from './tanks.ts'
import { Tree } from './tree.ts'
import { clock, SHOWN, Trend } from './trend.ts'
import type { FromWorker, ToWorker } from './worker.ts'

const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

interface TankState extends TankSettings {
  side: 'left' | 'right'; colour: string
  /** Counts starts. `opening` is a kept tank waiting to be taken up, and the run to go back to if that fails. */
  worker: Worker; run: number; opening: { kept: Kept; before: number } | null; toFile: boolean; soon: number; frame: Frame | null; fresh: boolean; failed: string
  panel: SettingsPanel; tag: HTMLElement; menu: HTMLSelectElement; report: HTMLElement
}

const asked = new URLSearchParams(location.search)
let mode: Mode = 'paused', watching = -1
const tanks: TankState[] = (['left', 'right'] as const).map((side, i) => {
  const s = scenario(asked.get(side), DEFAULT_PAIR[i]), seed = Math.max(1, Math.floor(Number(asked.get(`${side}-seed`) ?? asked.get('seed'))) || 1)
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  const panel = new SettingsPanel(get(`settings-${side}`), cap(side), {
    keep: () => { t.toFile = true; tell(t, { type: 'save' }) },
    open: async file => { const kept = readKept(await file.text()); if (kept) resume(t, kept); else panel.say('That file is not a saved habitat.') },
    upheave: kind => { tell(t, { type: 'upheave', kind }); keepSoon(t) },
    change: (params, weed) => {
      Object.assign(t.params, params)
      if (weed !== undefined) t.weed = weed
      t.changed = true
      tell(t, { type: 'change', params, weed })
      keepSoon(t)
      t.panel.update(t)
    },
    undo: () => {
      settle(t, t.scenario)
      tell(t, { type: 'change', params: t.params })
      keepSoon(t)
      t.panel.update(t)
    },
    restart: seed => { t.seed = seed; start(t) },
    closed: () => { opener.setAttribute('aria-expanded', 'false'); opener.focus() },
  })
  const menu = document.createElement('select'), opener = document.createElement('button'), head = document.createElement('header'), report = document.createElement('div')
  menu.setAttribute('aria-label', `Scenario for the ${side} habitat`)
  for (const o of SCENARIOS) menu.add(new Option(o.name, o.id))
  menu.value = s.id
  menu.onchange = () => { settle(t, scenario(menu.value, s.id)); start(t) }
  opener.textContent = 'Settings'
  opener.setAttribute('aria-expanded', 'false')
  opener.setAttribute('aria-controls', `settings-${side}`)
  opener.setAttribute('aria-label', `Settings for the ${side} habitat`)
  opener.onclick = () => { if (panel.open) panel.close(); else { panel.show(); opener.setAttribute('aria-expanded', 'true'); if (matchMedia('(max-width: 860px) and (orientation: portrait)').matches) scrollTo({ top: 0 }) } }
  // Delegated, because the report is rebuilt several times a second.
  report.onpointerdown = report.onclick = e => { if ((e.target as Element).closest('button')) start(t) }
  head.append(menu, opener)
  get(`panel-${side}`).append(head, report)
  const t: TankState = {
    side, colour: ['#d9631e', '#2a78d6'][i], worker, run: 0, opening: null, toFile: false, soon: 0, frame: null, fresh: false, failed: '', panel, menu, report, tag: get(`tag-${side}`),
    scenario: s, seed, params: paramsOf(s, seed), weed: s.weed ?? 0, changed: false,
  }
  worker.onmessage = ({ data: m }: MessageEvent<FromWorker>) => {
    // Those sent have already left, so they must arrive whatever has become of the tank they came from.
    if (m.type === 'sent') { if (m.creatures.length) { tell(other(t), { type: 'receive', creatures: m.creatures }); keepSoon(t) } return }
    if (m.run !== t.run) return
    if (m.type === 'frame') { top.tanks[tanks.indexOf(t)].wardrobe.meet(m.frame.fresh, m.frame.bodies); t.frame = m.frame; t.fresh = true; noteFinds(t, m.frame) }
    else if (m.type === 'arrived') { watch(tanks.indexOf(t), m.id); keepSoon(t) }
    else if (m.type === 'saved') store(t, keep(t, m.saved, mode !== 'paused'))
    else resumed(t, m.ok)
  }
  worker.onerror = e => { t.failed = `Stopped: ${e.message || 'something went wrong'}. Reload the page to restart.` }
  return t
})

const other = (t: TankState) => tanks[1 - tanks.indexOf(t)]
function tell(t: TankState, m: ToWorker): void { t.worker.postMessage(m) }
/** Takes on a scenario's settings. */
function settle(t: TankState, s: Scenario): void {
  Object.assign(t, { scenario: s, params: paramsOf(s, t.seed), weed: s.weed ?? 0, changed: false })
}
/** Starts a tank over with its present settings and seed. */
function start(t: TankState): void {
  if (watching === tanks.indexOf(t)) watch(-1, 0)
  top.tanks[tanks.indexOf(t)].scenery.reset()
  t.opening = null
  t.toFile = false
  t.panel.say('')
  tell(t, { type: 'start', params: t.params, seed: t.seed, mode, run: ++t.run })
  // Weed is laid out by seed, so a new seed moves it.
  if (t.changed) tell(t, { type: 'change', params: {}, weed: t.weed })
  t.panel.update(t)
  address()
}
function address(): void {
  const q = new URLSearchParams(tanks.flatMap(o => [[o.side, o.scenario.id], [`${o.side}-seed`, String(o.seed)]]))
  history.replaceState(null, '', `?${q}`)
}

const shelf = (t: TankState) => `sim-engine-${t.side}`
/** Keeps a tank in the browser, or in a file if one was asked for. */
function store(t: TankState, k: Kept): void {
  if (guide.dig(k.session.species, k.scenario, k.session.habitat.time)) keepGuide()
  const text = JSON.stringify(k)
  if (t.toFile) {
    t.toFile = false
    const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    a.href = url; a.download = `${k.scenario}-${k.seed}-${Math.round(k.session.habitat.time / 60)}min.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    t.panel.say(`Saved as ${a.download}.`)
  }
  // One that has not begun yet must not push out one with a past.
  if (!k.session.habitat.time) return
  try { localStorage.setItem(shelf(t), text) } catch (e) { console.warn('Could not keep this habitat in the browser', e) }
}
/** Keeps a tank once the player has done with it for a moment, even while paused. */
function keepSoon(t: TankState): void { clearTimeout(t.soon); t.soon = window.setTimeout(() => tell(t, { type: 'save' }), 400) }
/** What the browser keeps for a tank. Some browsers refuse to say. */
function kept(t: TankState): Kept | null { try { return readKept(localStorage.getItem(shelf(t))) } catch { return null } }
/** Takes up a kept tank in place of the present one. */
function resume(t: TankState, kept: Kept): void {
  t.opening = { kept, before: t.run }
  t.toFile = false
  tell(t, { type: 'resume', saved: kept.session, mode, run: ++t.run })
}
function resumed(t: TankState, ok: boolean): void {
  const { kept, before } = t.opening!
  t.opening = null
  if (!ok) {
    t.run = before
    if (before) t.panel.say('That habitat could not be opened.'); else start(t)
    return
  }
  if (watching === tanks.indexOf(t)) watch(-1, 0)
  top.tanks[tanks.indexOf(t)].scenery.reset()
  Object.assign(t, { scenario: scenario(kept.scenario, kept.scenario), seed: kept.seed, weed: kept.weed, changed: kept.changed, params: { ...TANK, ...kept.session.habitat.params } })
  t.menu.value = kept.scenario
  if (before) { t.panel.say('Opened.'); keepSoon(t) }
  else { const seconds = timeAway(kept); if (seconds) { gone.set(t, seconds); home.ask(everyoneGone()) } }
  t.panel.update(t)
  address()
}

const GUIDE_KEPT = 'sim-engine-guide'
const guide = Guide.read((() => { try { return localStorage.getItem(GUIDE_KEPT) } catch { return null } })())
function keepGuide(): void { book.count(); try { localStorage.setItem(GUIDE_KEPT, guide.save()) } catch (e) { console.warn('Could not keep the field guide', e) } }
/** How many finds of a run have been noted already, so that each frame need not be gone through. */
const noted = new Map<TankState, string>()
function noteFinds(t: TankState, f: Frame): void {
  const key = `${t.run} ${f.found.length}`
  if (noted.get(t) === key) return
  noted.set(t, key)
  const fresh = guide.note(f.found, t.scenario.id)
  if (!fresh.length) return
  keepGuide()
  if (home.open) { news.push(...fresh); return }
  announce(`New in the field guide: ${fresh.join(', ').replace(/, ([A-Z])/g, (_, c) => `, ${c.toLowerCase()}`)}`)
}
/** Discoveries made while time away was played out, told at the end. */
const news: string[] = []
const NOTICE_MS = 6000
let noticeTimer = 0
function announce(text: string): void {
  const box = get('notice')
  box.textContent = text
  clearTimeout(noticeTimer)
  noticeTimer = window.setTimeout(() => { box.textContent = '' }, NOTICE_MS)
}
const book = new Guidebook(guide, {
  portray: (s, canvas) => top.portray(s, canvas),
  revive: (f, side) => { tell(tanks[side], { type: 'revive', genome: f.genome, species: { uid: f.uid, name: f.name } }); announce(`Ten ${f.name} were brought back.`) },
  named: side => tanks[0].scenario === tanks[1].scenario ? `In the ${tanks[side].side} habitat` : `In ${tanks[side].scenario.name}`,
  living: uid => tanks.some(t => t.frame?.kinds.some(k => k.uid === uid && k.alive)),
  forget: f => { guide.fossils = guide.fossils.filter(o => o !== f); keepGuide() },
})

/** Tanks that were running when the page was closed, and for how many seconds. */
const gone = new Map<TankState, number>()
const everyoneGone = (): Gone[] => [...gone].sort(([a], [b]) => tanks.indexOf(a) - tanks.indexOf(b)).map(([t, seconds]) => ({ side: cap(t.side), name: t.scenario.name, seconds, away: t.frame?.away ?? wentBy.get(t) ?? null, population: t.frame?.population ?? 0, story: t.frame?.story ?? [] }))
/** The last that was heard of time being played out, which a session forgets once it is stopped. */
const wentBy = new Map<TankState, NonNullable<Frame['away']>>()
const home = new Homecoming({
  news: () => news,
  play: () => { for (const [t, seconds] of gone) tell(t, { type: 'away', seconds }) },
  stop: () => { for (const t of gone.keys()) { tell(t, { type: 'mode', mode: 'paused' }); keepSoon(t) } },
})

const top = new Tabletop(get('scene'), TANK.size, tanks.map(t => t.colour), {
  picked: watch, used: (type, tank, pos) => { announce(type === 'feed' ? `${MEALS[meal.value as Meal][0]} dropped in ${tanks[tank].scenario.name}` : `Lightning struck ${tanks[tank].scenario.name}`); tell(tanks[tank], type === 'feed' ? { type, pos, meal: meal.value as Meal } : { type, pos }); keepSoon(tanks[tank]) },
  dropped: putDown,
})
function watch(tank: number, id: number): void {
  watching = id ? tank : -1
  tanks.forEach((t, i) => tell(t, { type: 'select', id: i === tank ? id : 0 }))
}

/** Picks out one of a species. */
function find(tank: number, kind: number): void {
  watching = tank
  tanks.forEach((t, i) => tell(t, i === tank ? { type: 'find', kind } : { type: 'select', id: 0 }))
}

const keys = [...document.querySelectorAll<HTMLElement>('.key')]
const buttons = [...document.querySelectorAll<HTMLButtonElement>('#time button')]
for (const b of buttons) b.onclick = () => {
  mode = b.dataset.mode as Mode
  if (mode === 'paused') tanks.forEach(t => tell(t, { type: 'save' }))
  tanks.forEach(t => tell(t, { type: 'mode', mode }))
  buttons.forEach(o => o.setAttribute('aria-pressed', String(o === b)))
  greeted = true
  greet()
  readyHands()
}
/** The welcome takes the place of the reports until time first passes. */
let greeted = false
function greet(): void {
  const on = !greeted && tanks.every(t => !t.opening && !(t.frame?.time ?? 0))
  if (get('welcome').hidden === !on) return
  get('welcome').hidden = !on
  if (!on) drawDock()
}
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-begin]')) b.onclick = () => { const to = buttons.find(o => o.dataset.mode === b.dataset.begin)!; to.click(); to.focus() }
/** What each kind of food asks of a body. */
const MEALS: Record<Meal, [string, string]> = {
  loose: ['Loose food', 'Anyone with a mouth can eat it.'],
  plants: ['Plants', 'Tougher ones take a big body or strong mouths.'],
  buried: ['Buried food', 'Only muscle can dig it out. Keep burying it, and muscle evolves.'],
  darters: ['Darters', 'They flee, and only the quick catch the fastest.'],
}
const meal = get<HTMLSelectElement>('meal')
for (const [k, [name]] of Object.entries(MEALS)) meal.add(new Option(name, k))
meal.onchange = () => { get('meal-does').textContent = MEALS[meal.value as Meal][1] }
meal.onchange(new Event('change'))
const tools = [...document.querySelectorAll<HTMLButtonElement>('#tools button')]
function takeUp(tool: Tool | null): void {
  for (const b of tools) b.setAttribute('aria-pressed', String(b.dataset.tool === tool))
  get('hand').hidden = !tool
  get('meals').hidden = get('meal-does').hidden = tool !== 'feed'
  get('tool-does').textContent = tool === 'feed' ? 'drop in food' : 'strike'
  top.setAiming(tool)
  // Everyone is drawn where they are while a tool is in hand, so the switch does nothing.
  get<HTMLButtonElement>('group').disabled = !!tool
}
function putDown(): void { const b = tools.find(b => b.getAttribute('aria-pressed') === 'true'); takeUp(null); b?.focus() }
for (const id of ['bar', 'hand']) get(id).addEventListener('keydown', e => { if (e.key === 'Escape') putDown() })
for (const b of tools) b.onclick = () => takeUp(b.getAttribute('aria-pressed') === 'true' ? null : b.dataset.tool as Tool)

for (const key of keys) for (const t of TISSUE_ORDER) {
  const li = document.createElement('li'), i = document.createElement('i')
  i.style.background = TISSUE_COLOUR[t]
  li.append(i, cap(t))
  key.append(li)
}
/** What else is in the water, under the tissues. */
for (const key of keys) for (const [name, colour] of [['Plant', '#41715b'], ['Loose food', '#5a9a4a']]) {
  const li = document.createElement('li'), i = document.createElement('i')
  li.className = 'thing'
  i.style.background = colour
  li.append(i, name)
  key.append(li)
}

for (const key of keys) {
  const li = document.createElement('li'), b = document.createElement('b')
  li.className = 'alike'
  b.textContent = '×9'
  li.append(b, '9 alike, as one')
  key.append(li)
}

/** How creatures are drawn. The browser remembers. */
let ready = false
const LOOKS_KEPT = 'sim-engine-looks', lookers = [...document.querySelectorAll<HTMLButtonElement>('#looks button')]
function look(as: string): void {
  top.dress = lookers.some(b => b.dataset.looks === as) ? as as Dress : 'creatures'
  lookers.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.looks === top.dress)))
  // The colours mean species now, which the tags explain.
  for (const key of keys) key.hidden = top.dress === 'species'
  if (ready) drawDock()
}
for (const b of lookers) b.onclick = () => { look(b.dataset.looks!); try { localStorage.setItem(LOOKS_KEPT, b.dataset.looks!) } catch { /* It just will not be remembered. */ } }
try { look(localStorage.getItem(LOOKS_KEPT) ?? 'creatures') } catch { look('creatures') }

/** Whether creatures that are alike are drawn as one. The browser remembers. */
const GROUP_KEPT = 'sim-engine-group', grouper = get<HTMLButtonElement>('group')
function group(on: boolean): void { top.grouped = on; for (const key of keys) key.classList.toggle('grouped', on); grouper.setAttribute('aria-pressed', String(on)) }
grouper.onclick = () => { group(!top.grouped); try { localStorage.setItem(GROUP_KEPT, String(top.grouped)) } catch { /* It just will not be remembered. */ } }
try { group(localStorage.getItem(GROUP_KEPT) !== 'false') } catch { group(true) }

const trait = get<HTMLSelectElement>('trait'), trend = new Trend(get('plot'))
SHOWN.forEach((s, i) => trait.add(new Option(s.name, String(i))))
let view = 'chart'
const views = [...document.querySelectorAll<HTMLButtonElement>('#views button')]
for (const b of views) b.onclick = () => {
  view = b.dataset.view!
  views.forEach(o => o.setAttribute('aria-pressed', String(o === b)))
  for (const id of ['story', 'story-title']) get(id).hidden = view !== 'story'
  for (const id of ['species', 'species-title']) get(id).hidden = view !== 'species'
  for (const id of ['plot', 'which']) get(id).hidden = view === 'story' || view === 'species'
  drawDock()
}
trait.onchange = drawDock

const trees = tanks.map((t, i) => new Tree(`Species of the ${t.side} habitat`, kind => find(i, kind)))
get('species').append(...trees.map(t => t.list))

/** What each habitat's list was last built from, so that reading or scrolling it is not disturbed for nothing. */
const told = ['', '']
function drawStory(): void {
  tanks.forEach((t, i) => {
    const entries = t.frame?.story ?? [], key = `${t.run} ${entries.length} ${entries.at(-1)?.time} ${entries.at(-1)?.text}`
    if (told[i] === key) return
    told[i] = key
    const list = document.createElement('ol'), old = get('story').children[i] as HTMLElement | undefined
    list.setAttribute('aria-label', `Story of the ${t.side} habitat, latest first`)
    list.tabIndex = 0
    for (const e of entries.toReversed()) {
      const li = document.createElement('li'), time = document.createElement('time')
      time.textContent = clock(e.time)
      li.append(time, e.text)
      list.append(li)
    }
    if (!entries.length) list.append(Object.assign(document.createElement('li'), { className: 'none', textContent: 'Nothing to tell yet.' }))
    // Someone reading further down keeps their place as new entries arrive above.
    const down = old && old.scrollTop > 0 ? old.scrollHeight - old.scrollTop : 0
    if (old) old.replaceWith(list); else get('story').append(list)
    if (down) list.scrollTop = list.scrollHeight - down
  })
}

/** The first four are always listed; the rest only when they happen. */
const CAUSES: [Death, string][] = [
  ['starved', 'Starved'], ['froze', 'Froze'], ['overheated', 'Overheated'], ['old age', 'Old age'],
  ['eaten', 'Eaten'], ['struck', 'Struck'], ['dissolved', 'Dissolved'], ['swept', 'Swept away'], ['dried', 'Dried out'], ['unsound', 'Fell apart'],
]
/** How the population makes its living, wherever there is more than one way to. */
function livings({ livings: { light, prey, food } }: Frame): string {
  const total = light + prey + food
  if (!light && !prey) return ''
  const share = (n: number) => `${Math.round(100 * n / total)}%`
  return `<p title="By where each creature got most of its energy">Living on light ${share(light)}, prey ${share(prey)}, food ${share(food)}</p>`
}

/** When the last of a population died. */
const diedOut = (f: Frame) => f.story.findLast(e => e.text === 'The population died out.')?.time
function drawReport(t: TankState, f: Frame): void {
  const total = Object.values(f.recentDeaths).reduce((a, b) => a + b, 0)
  const end = f.population ? undefined : diedOut(f)
  const row = ([cause, name]: [Death, string]) => {
    const n = f.recentDeaths[cause], share = total ? 100 * n / total : 0
    return `<div class="bar" title="${n} of ${total} deaths"><span>${name}</span><span><i style="width:${share}%"></i></span><b>${share > 0 && share < 0.5 ? '&lt;1' : share.toFixed(0)}%</b></div>`
  }
  const scroll = t.report.querySelector('.causes')?.scrollTop ?? 0
  t.report.innerHTML = `${f.population
    ? `<p><strong>${f.population}</strong>alive, up to generation ${f.generation}</p>${livings(f)}${f.land ? `<p>Living on land ${Math.round(100 * f.land.dwellers / f.population)}%</p>` : ''}${f.newcomers ? `<p>Descended from those you brought in ${Math.max(1, Math.round(100 * f.newcomers))}%</p>` : ''}`
    : `<p><strong>Extinct</strong><button>Start again</button></p>${end === undefined ? '' : `<p>Everyone had died by ${clock(end)}</p>`}`}
    <h2>${f.population ? 'Causes of death, last 5 minutes' : 'What killed the last of them'}</h2><div class="causes">${CAUSES.filter(([c], i) => i < 4 || f.recentDeaths[c]).map(row).join('')}</div>`
  t.report.querySelector('.causes')!.scrollTop = scroll
}

/** The most species named above a habitat. */
const MOST_NAMED = 4
/** How far the tide has gone out, from 0 to 1. */
const fallen = (f: Frame, tide: number) => (1 - f.surface / f.brim) / tide
function drawTag(t: TankState, f: Frame): void {
  const chosen = t.menu.selectedOptions[0], full = `${t.scenario.name}${t.changed ? ', changed' : ''}`
  if (chosen && chosen.text !== full) { for (const o of t.menu.options) o.text = scenario(o.value, o.value).name; chosen.text = full }
  const { season, tide } = t.params, end = f.population ? undefined : diedOut(f), notes = [end === undefined ? `${clock(f.time)} passed` : `everyone died by ${clock(end)}`]
  if (f.upheaval) notes.push(f.upheaval)
  if (season && Math.abs(f.seasonal) > season / 2) notes.push(f.seasonal > 0 ? 'summer' : 'winter')
  if (tide && Math.abs(fallen(f, tide) - 0.5) > 0.3) notes.push(fallen(f, tide) > 0.5 ? 'low tide' : 'high tide')
  if (Math.abs(f.plenty - 1) > 0.3 && f.upheaval !== 'famine' && f.upheaval !== 'feast') notes.push(f.plenty > 1 ? 'food plentiful' : 'food scarce')
  t.tag.querySelector('b')!.textContent = `${t.scenario.name}${t.changed ? ', changed' : ''}, ${Math.round(f.water)}°`
  t.tag.querySelector('span')!.textContent = notes.join(', ')
  const names = t.tag.querySelector('p')!
  names.hidden = top.dress !== 'species'
  if (names.hidden) return
  const living = f.kinds.filter(k => k.alive).sort((a, b) => b.alive - a.alive), more = living.length - MOST_NAMED
  names.replaceChildren(...living.slice(0, MOST_NAMED).map(k => {
    const name = document.createElement('small'), i = document.createElement('i')
    i.style.background = HUES[k.hue]
    name.append(i, k.name)
    return name
  }), ...(more > 0 ? [Object.assign(document.createElement('small'), { textContent: `and ${more} more` })] : []))
}

/** Pixels that the card about a creature covers, and the key to colours. */
const CARD = 310, LEGEND = 125
const likeness = get<HTMLCanvasElement>('likeness')
function drawCreature(d: Details | null, t?: TankState): void {
  const box = get('creature')
  box.hidden = !d
  if (!book.open) top.portray(d, likeness)
  // It opens over the other tank, not over the creature it describes.
  box.classList.toggle('aside', t?.side === 'right')
  // On a wide page the tanks move over for it.
  const wide = get('view').clientWidth >= 1000, side = t?.side === 'right' ? 0 : 1
  top.covered = wide ? [d && !side ? CARD : LEGEND, d && side ? CARD : 0] : [0, 0]
  if (!d || !t) return
  const { params } = t, cells = (n: number) => `${n} cell${n === 1 ? '' : 's'}`
  const body = Object.entries(d.tissues).map(([t, n]) => `${n} ${t}`).join(', ')
  const rows: [string, string][] = [
    ...(d.species ? [['Species', d.species.name] as [string, string]] : []), [d.cells < d.adultCells ? 'Will grow into' : 'Body', body], ['Grown', `${d.cells} of ${cells(d.adultCells)}`], ['Age', clock(d.age)], ['Energy', `${d.energy.toFixed(0)} of ${d.store.toFixed(0)}`],
    ['Body heat', params.coldBlood ? `${d.temp.toFixed(0)}°, lets it fall to ${d.warmth.toFixed(0)}°` : `${d.temp.toFixed(0)}°`],
    ['Offspring', String(d.children)], ['Parent', d.parent ? `No. ${d.parent}` : 'None'],
    ['Young are born with', cells(Math.min(d.hatch, d.adultCells))], ['Energy given to young', d.invest.toFixed(0)],
    ['Drawn to food', d.instincts.food.toFixed(1)], ['Seeks comfort', d.instincts.comfort.toFixed(1)],
    ['Temperament', d.instincts.flee < 0.15 ? 'Bold' : d.instincts.flee < 0.5 ? 'Wary' : 'Timid, dislikes petting'], ['Mood', d.mood > 0.6 ? 'Very calm' : d.mood > 0.15 ? 'Calm' : d.mood < -0.6 ? 'Very stressed' : d.mood < -0.15 ? 'Stressed' : 'At ease'],
  ]
  if (params.land) rows.push(['Ventures ashore', d.instincts.ashore < 0.05 ? 'Never' : d.instincts.ashore < 0.35 ? 'Briefly' : d.instincts.ashore < 0.7 ? 'For a while' : 'Until almost dry'], ['Moisture', `${(100 * d.wet).toFixed(0)}%`])
  if (params.light) rows.push(['Drawn to light', d.instincts.light.toFixed(1)])
  if (params.current) rows.push(['Swims upstream', d.instincts.upstream.toFixed(1)])
  if (params.plants || t.frame!.plants.length) rows.push(['Tears plants up to', d.tears ? `${d.tears.toFixed(0)} tough` : 'None'])
  if (params.sand || t.frame!.buried.length) rows.push(['Digs down to', d.digs ? `${d.digs.toFixed(0)} deep` : 'Cannot dig'])
  if (params.darters || t.frame!.darters.length) rows.push(['Can catch darters up to', `speed ${(100 * d.outruns).toFixed(0)}`])
  if (params.swallowing) rows.push(['Mouth opens', `${(100 * d.gape).toFixed(0)}%`], ['Can swallow', d.swallows ? `Up to ${cells(d.swallows)}` : 'Nothing'])
  const [alone, along] = document.querySelectorAll<HTMLButtonElement>('#creature .send button'), there = tanks[0].scenario === tanks[1].scenario ? `the ${other(t).side}` : other(t).scenario.name
  if (alone.textContent !== `Send to ${there}`) { alone.textContent = `Send to ${there}`; along.textContent = 'With its relatives' }
  // The button is never rebuilt, so a press cannot be lost between updates.
  likeness.setAttribute('aria-label', `Portrait of No. ${d.id}`)
  box.querySelector('h2')!.textContent = `No. ${d.id}, generation ${d.generation}`
  if (mode === 'live') get('hand-help').textContent = `Calm or frighten it${d.nearby ? ` and ${d.nearby} near it` : ''}`
  box.querySelector('dl')!.innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')
}
const hands = [...document.querySelectorAll<HTMLButtonElement>('#creature .hand button')]
for (const b of hands) b.onclick = () => {
  const t = tanks[watching], id = t?.frame?.selected?.id
  if (id) tell(t, { type: 'handle', id, touch: b.dataset.touch as Touch })
}
/** Handling needs time to pass at watching speed. */
function readyHands(): void { for (const b of hands) b.disabled = mode !== 'live'; if (mode !== 'live') get('hand-help').textContent = 'Works in live' }
readyHands()
for (const b of document.querySelectorAll<HTMLButtonElement>('#creature .send button')) b.onclick = () => {
  const t = tanks[watching], id = t?.frame?.selected?.id
  if (id) tell(t, { type: 'send', id, relatives: !!b.dataset.relatives })
}
get('creature').querySelector<HTMLButtonElement>('.close')!.onclick = () => { watch(-1, 0); drawCreature(null) }

function drawDock(): void {
  for (const t of tanks) {
    if (t.failed) t.report.textContent = t.failed
    else if (t.frame) { drawReport(t, t.frame); drawTag(t, t.frame) }
  }
  greet()
  if (!get('welcome').hidden) return
  if (view === 'story') { drawStory(); return }
  if (view === 'species') { tanks.forEach((t, i) => trees[i].draw(t.frame?.kinds ?? [], t.frame?.time ?? 0, Math.max(...tanks.map(o => o.frame?.time ?? 0)))); return }
  const same = tanks[0].scenario === tanks[1].scenario
  trend.draw(tanks.map(t => ({ name: same ? `${t.scenario.name}, ${t.side}` : t.scenario.name, short: cap(t.side), colour: t.colour, points: t.frame?.history ?? [], story: t.frame?.story ?? [] })), Number(trait.value), view === 'table')
}

ready = true
for (const t of tanks) {
  const k = kept(t)
  if (k && matches(k, asked.get(t.side), asked.get(`${t.side}-seed`) ?? asked.get('seed'))) resume(t, k); else start(t)
}
/** While paused only the player changes anything, which `keepSoon` sees to. */
const KEEP_MS = 10000
setInterval(() => { if (mode !== 'paused') tanks.forEach(t => tell(t, { type: 'save' })) }, KEEP_MS)
document.addEventListener('visibilitychange', () => { if (document.hidden) tanks.forEach(t => tell(t, { type: 'save' })) })
let dockAt = 0
function loop(now: number): void {
  tanks.forEach((t, i) => { if (t.frame && t.fresh) { if (top.show(i, t.frame, t.frame.light, t.frame.acid, now)) tell(t, { type: 'describe' }); t.fresh = false } })
  top.draw(tanks.map(t => t.tag), now)
  for (const t of tanks) if (t.frame?.away) { if (t.frame.away.done && !wentBy.get(t)?.done) keepSoon(t); wentBy.set(t, t.frame.away) }
  if (now - dockAt > 250) { dockAt = now; if (home.open) home.draw(everyoneGone()); drawDock(); drawCreature(tanks[watching]?.frame?.selected ?? null, tanks[watching]) }
  requestAnimationFrame(loop)
}
requestAnimationFrame(loop)
