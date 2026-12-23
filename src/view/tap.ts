/** How far from a creature a finger may land and still pick it, in pixels. About half a fingertip. */
export const FINGER = 22

/** The index of the spot nearest a tap and within a finger of it, or -1. Spots are pairs of pixels; those off the screen are NaN. */
export function nearestTo(x: number, y: number, spots: ArrayLike<number>, reach = FINGER): number {
  let best = -1, least = reach * reach
  for (let i = 0; 2 * i < spots.length; i++) {
    const d = (spots[2 * i] - x) ** 2 + (spots[2 * i + 1] - y) ** 2
    if (d <= least) { least = d; best = i }
  }
  return best
}
