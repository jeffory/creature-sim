import type { Tissue } from '../sim/tissue.ts'
import { TISSUE_COLOUR } from './tanks.ts'

/** Letters that stand for tissues in the pictures below. The rest are water, land, and plain ink. */
const LETTERS: Record<string, Tissue> = { c: 'core', f: 'flesh', m: 'muscle', t: 'flagellum', j: 'mouth', w: 'insulation', l: 'leaf', a: 'armour', s: 'spike', e: 'eye' }
const OTHERS: Record<string, string> = { '~': '#7db9d6', '#': '#c9a468', k: '#17302f' }

/** A small picture for each discovery, seven squares by five. */
const PICTURES: Record<string, string> = {
  muscle: '.......|.mmmm..|mmccfe.|.mmmm..|.......',
  flagellum: 't......|.t.fff.|..tfcce|.t.fff.|t......',
  mouth: '.....jj|.fff.j.|.fccj..|.fff.j.|.....jj',
  leaf: '.l...l.|.ll.ll.|..lll..|...c...|..fcf..',
  insulation: '.wwwww.|wwfffww|wffccew|wwfffww|.wwwww.',
  armour: '.aaaa..|aaffaa.|aafcce.|aaffaa.|.aaaa..',
  spike: 's..s..s|.s.s.s.|..fff..|ssfccss|..fff..',
  eye: '..ee...|.eeee..|.ekke..|.eeee..|..ee...',
  big: 'ffffff.|fffffff|ffmccce|fffffff|ffffff.',
  giant: 'fffffff|fmmmmff|fmmccce|fmmmmff|fffffff',
  basking: 'c..c..c|.......|lllllll|.l.l.l.|~~~~~~~',
  hunting: '...jj..|ffjj...|fcc..fc|ffjj...|...jj..',
  landfall: '.......|..fce..|..mm###|~~#####|~######',
  inland: '...l...|.fcel..|.mm.l.#|#######|#######',
  split: '...f...|...f...|..f.t..|.f...t.|fc...tc',
  many: 'fc...lc|.......|...k...|.......|tc...jc',
  crowd: 'c.f.c.t|.l.c.f.|c.t.l.c|.f.c.t.|l.c.f.c',
  lineage: 'c......|.f.....|..fc...|....fc.|.....ff',
  comeback: '......f|c....ff|.k..fcf|..kk.ff|......f',
}

const NS = 'http://www.w3.org/2000/svg'
/** Draws the picture of a discovery, as a pale shadow if it is still to be made. */
export function icon(id: string, seen: boolean): SVGElement {
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('viewBox', '0 0 7 5'); svg.setAttribute('aria-hidden', 'true')
  PICTURES[id]?.split('|').forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === '.') return
    const r = document.createElementNS(NS, 'rect')
    for (const [k, v] of Object.entries({ x: x + 0.04, y: y + 0.04, width: 0.92, height: 0.92, rx: 0.12, fill: seen ? OTHERS[ch] ?? TISSUE_COLOUR[LETTERS[ch]] : 'var(--line)' })) r.setAttribute(k, String(v))
    svg.append(r)
  }))
  return svg
}
/** Discoveries that have a picture. */
export const PICTURED: readonly string[] = Object.keys(PICTURES)
