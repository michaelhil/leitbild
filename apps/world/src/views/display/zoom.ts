// How large a drawing is drawn: as large as its room lets the whole of it be, or at a size of its own, and then its room scrolls. This
// browser remembers it for each display, as it does where a panel stands (scenario/large.ts). Nothing of it is the session's.
// The letters of a drawing are 12 to 16 px high as it is made. A whole unit is about 1500 px wide, so fitted beside a map they are 4 px high.
import { rememberedAs } from '../scenario/large.ts'

export type Zoom = 'fit' | number
/** The sizes it can have, 1 as it is made. */
export const SIZES: readonly number[] = [0.5, 0.7, 1, 1.4, 2]
/** px: what stands at the edge of two sizes is taken for the same. */
const SAME = 0.01

/** How large it fits in its room. `fills`: into its height too, and then also larger than it is made. */
export const fitting = (drawn: { readonly width: number; readonly height: number }, room: { readonly width: number; readonly height: number }, fills: boolean): number =>
  (room.width === 0 ? 1 : fills ? Math.min(room.width / drawn.width, room.height / drawn.height) : Math.min(1, room.width / drawn.width))
export const scaleOf = (zoom: Zoom, fits: number): number => (zoom === 'fit' ? fits : zoom)
/** The next larger one, or undefined where there is none. From the whole of it, one step makes it as large as it is made: its letters are read then. */
export const larger = (zoom: Zoom, fits: number): Zoom | undefined => (zoom === 'fit' && fits < 1 - SAME ? 1 : SIZES.find(size => size > scaleOf(zoom, fits) + SAME))
/** The next smaller one; what would be no larger than the whole of it is the whole of it. */
export const smaller = (zoom: Zoom, fits: number): Zoom | undefined => {
  if (zoom === 'fit') return undefined
  const next = SIZES.findLast(size => size < zoom - SAME)
  return next === undefined || next <= fits + SAME ? 'fit' : next
}

const KEY = 'leitbild.drawings'
type Kept = Readonly<Record<string, number>>
/** What this browser remembers. One that keeps nothing, as a page in another site's frame may, remembers nothing. */
export const zoomsIn = (storage: () => Pick<Storage, 'getItem' | 'setItem'>): { of(display: string | undefined): Zoom; keep(display: string | undefined, zoom: Zoom): void } => {
  const all = (): Kept => {
    try {
      const kept = JSON.parse(storage().getItem(KEY) ?? '{}') as unknown
      return typeof kept === 'object' && kept !== null ? Object.fromEntries(Object.entries(kept).filter(([, size]) => SIZES.includes(size as number))) : {}
    } catch { return {} }
  }
  return {
    of: display => all()[rememberedAs(display)] ?? 'fit',
    keep: (display, zoom) => {
      if (display === undefined) return
      const name = rememberedAs(display), { [name]: _, ...others } = all()
      try { storage().setItem(KEY, JSON.stringify(zoom === 'fit' ? others : { ...others, [name]: zoom })) } catch { /* It holds on this page alone. */ }
    },
  }
}
