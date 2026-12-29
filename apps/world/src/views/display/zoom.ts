// How large a drawing is drawn: as large as its room lets the whole of it be, or at a size of its own, and then its room scrolls. This
// browser remembers it for each display, as it does where a panel stands (scenario/large.ts). Nothing of it is the session's.
// The letters of a drawing are 12 to 16 px high as it is made. A whole unit is about 1500 px wide, so fitted beside a map they are 4 px high:
// where they could not be read it opens as large as it is made, and "Fit" shows the whole of it.
import { FLOW_TEXT } from '../../features/displays/topology/text.ts'
import { rememberedAs } from '../scenario/large.ts'

export type Zoom = 'fit' | number
/** The sizes it can have, 1 as it is made. */
export const SIZES: readonly number[] = [0.5, 0.7, 1, 1.4, 2]
/** px: the smallest letters of a drawing as it is made, and the least at which they are read. */
const LETTERS = Math.min(...Object.values(FLOW_TEXT).map(({ size }) => size)), READ = 9
/** px: what stands at the edge of two sizes is taken for the same. */
const SAME = 0.01

/** How large it fits in its room; as it is made while the room is not measured. `fills`: into its height too, and then also larger than it is made. */
export const fitting = (drawn: { readonly width: number; readonly height: number }, room: { readonly width: number; readonly height: number }, fills: boolean): number =>
  (room.width === 0 || (fills && room.height === 0) ? 1 : fills ? Math.min(room.width / drawn.width, room.height / drawn.height) : Math.min(1, room.width / drawn.width))
/** How it opens where nobody has chosen: the whole of it, where its letters are read then. */
export const opensAt = (fits: number): Zoom => (LETTERS * fits < READ ? 1 : 'fit')
export const scaleOf = (zoom: Zoom, fits: number): number => (zoom === 'fit' ? fits : zoom)
/** The next larger one, or undefined where there is none. From the whole of it, one step makes it as large as it is made: its letters are read then. */
export const larger = (zoom: Zoom, fits: number): Zoom | undefined => (zoom === 'fit' && fits < 1 - SAME ? 1 : SIZES.find(size => size > scaleOf(zoom, fits) + SAME))
/** The next smaller one; what would be no larger than the whole of it is the whole of it. */
export const smaller = (zoom: Zoom, fits: number): Zoom | undefined => {
  if (zoom === 'fit') return undefined
  const next = SIZES.findLast(size => size < zoom - SAME)
  return next === undefined || next <= fits + SAME ? 'fit' : next
}

type Box = { readonly x: number; readonly y: number; readonly width: number; readonly height: number }
/** px: free room before the first text in sight. */
const EDGE = 8
/** Where a drawing larger than its room is seen first: at its top left, or, as that corner may be empty, at the place nearest to it where at least
 *  half as many texts stand whole in the room as where the most do. */
export const firstPart = (texts: readonly Box[], room: { readonly width: number; readonly height: number }): { readonly x: number; readonly y: number } => {
  const from = (starts: readonly number[]): readonly number[] => [...new Set([0, ...starts.map(start => Math.max(0, start - EDGE))])]
  const whole = (x: number, y: number): number => texts.filter(text => text.x >= x && text.y >= y && text.x + text.width <= x + room.width && text.y + text.height <= y + room.height).length
  const places = from(texts.map(({ x }) => x)).flatMap(x => from(texts.map(({ y }) => y)).map(y => ({ x, y, holds: whole(x, y) })))
  const most = places.reduce((so, { holds }) => Math.max(so, holds), 0)
  const { x, y } = places.filter(({ holds }) => 2 * holds >= most).reduce((first, one) => (one.x + one.y < first.x + first.y ? one : first))
  return { x, y }
}

const KEY = 'leitbild.drawings'
type Kept = Readonly<Record<string, Zoom>>
/** What this browser remembers of what a person chose, "Fit" too; undefined where they chose nothing. One that keeps nothing, as a page in another site's frame may, remembers nothing. */
export const zoomsIn = (storage: () => Pick<Storage, 'getItem' | 'setItem'>): { of(display: string | undefined): Zoom | undefined; keep(display: string | undefined, zoom: Zoom): void } => {
  const all = (): Kept => {
    try {
      const kept = JSON.parse(storage().getItem(KEY) ?? '{}') as unknown
      return typeof kept === 'object' && kept !== null ? Object.fromEntries(Object.entries(kept).filter(([, size]) => size === 'fit' || SIZES.includes(size as number))) : {}
    } catch { return {} }
  }
  return {
    of: display => all()[rememberedAs(display)],
    keep: (display, zoom) => {
      if (display === undefined) return
      try { storage().setItem(KEY, JSON.stringify({ ...all(), [rememberedAs(display)]: zoom })) } catch { /* It holds on this page alone. */ }
    },
  }
}
