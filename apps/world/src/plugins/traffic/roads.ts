// The roads the traffic drives and the ways people walk: the published map of Norway that the landscape page draws (the same edition as the page's, so that a car
// is on the road a visitor sees), read square by square over the net.
import { Files, SQUARE, partsOf, type Read } from '@leitbild/street/map'
import type { FootLine, Parcel } from '@leitbild/street'
import { COMPONENT_SITE } from '../../core/external-screens.ts'

/** The edition of the map; the page's own is named in Synergon (apps/synergon/worlds/norway/release.ts). An edition is never changed once published. */
export const ROAD_MAP = `${COMPONENT_SITE}/maps/norway-20261219T014252Z`
const TRIES = 4, PATIENCE_MS = 15_000

export const readOver = (base: string, get: (url: string, init: RequestInit) => Promise<Response> = fetch, wait = (ms: number) => new Promise<void>(go => setTimeout(go, ms))): Read =>
  async (file, from, to) => {
    let why = ''
    for (let n = 0; n < TRIES; n++) {
      if (n > 0) await wait(1_000 * 2 ** (n - 1))
      try {
        const answer = await get(`${base}/${file}`, { headers: { range: `bytes=${from}-${to - 1}` }, signal: AbortSignal.timeout(PATIENCE_MS) })
        if (answer.status === 404) { await answer.body?.cancel(); return undefined }
        const bytes = new Uint8Array(await answer.arrayBuffer())
        if (answer.status === 206 && bytes.length === to - from) return bytes
        why = `answer ${answer.status} with ${bytes.length} bytes`
      } catch (error) { why = error instanceof Error ? error.message : String(error) }
    }
    throw new Error(`the roads could not be read (${file}: ${why})`)
  }

/** The squares a circle reaches, and all round it the next: a way out of the area is known a little beyond its edge. */
export const squaresOf = (east: number, north: number, radius: number): [number, number][] => {
  const out: [number, number][] = [], r = radius + 150
  for (let j = Math.floor((north - r) / SQUARE); j <= Math.floor((north + r) / SQUARE); j++) {
    for (let i = Math.floor((east - r) / SQUARE); i <= Math.floor((east + r) / SQUARE); i++) {
      const dx = Math.max(i * SQUARE - east, 0, east - (i + 1) * SQUARE), dy = Math.max(j * SQUARE - north, 0, north - (j + 1) * SQUARE)
      if (Math.hypot(dx, dy) <= r) out.push([i, j])
    }
  }
  return out
}

export interface StreetMap {
  /** The roads in parts of a few junctions each, always in the same order: the engine takes one in a few thousandths of a second. */
  readonly parcels: ReadonlyArray<Parcel>
  /** What people walk along, by square. */
  readonly foot: ReadonlyArray<{ readonly square: string; readonly lines: ReadonlyArray<FootLine> }>
}
/** The roads and footways of an area. */
export const streetsOver = async (read: Read, east: number, north: number, radius: number): Promise<StreetMap> => {
  const files = new Files(read), parcels: Parcel[] = [], foot: StreetMap['foot'][number][] = [], squares = squaresOf(east, north, radius)
  // Four at a time: a scene of the largest area asks for some forty squares.
  for (let k = 0; k < squares.length; k += 4) {
    const some = squares.slice(k, k + 4), read4 = await Promise.all(some.map(([i, j]) => files.square(i, j)))
    read4.forEach(({ parcel, foot: lines }, n) => { parcels.push(parcel); foot.push({ square: some[n]!.join('/'), lines }) })
  }
  return { parcels: parcels.flatMap(parcel => partsOf(parcel)), foot }
}
