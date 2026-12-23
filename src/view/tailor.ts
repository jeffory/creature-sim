import { grow } from '../sim/growth.ts'
import { dress, type PartMesh } from './looks.ts'
import type { Job } from './wardrobe.ts'

/** Makes the shapes of creatures in a worker of its own, so that neither the page nor the simulation waits for them. */
export type FromTailor = { token: number; parts: PartMesh[] }

self.onmessage = ({ data: { token, genome, count, detail } }: MessageEvent<Job>) => {
  const parts = dress(grow(genome), genome, count, detail)
  postMessage({ token, parts } satisfies FromTailor, { transfer: parts.flatMap(p => [p.position.buffer, p.normal.buffer, p.color.buffer, p.index.buffer]) })
}
