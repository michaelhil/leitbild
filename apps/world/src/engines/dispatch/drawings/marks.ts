// Marks at places that a component tells and that are no components themselves: what was found of others, what was reported from a
// place. `marks` under `shows` follows data as {"list": [{"lon", "lat", "label", "symbol"?, "colour"?, "side"?, "side colour"?}]}; a mark opens the component.
// `"state": "stage"` in the visual names what of each mark tells its state, where the visual says `states`.
import type { Data, Named } from '@leitbild/scenario'
import type { Drawing, DrawingCode, Shown, SignsOfAll } from '../../../views/drawing.ts'
import { draw as plain } from '../../../views/scenario/drawings/mark.ts'
import { legendOf } from '../../../views/scenario/states.ts'
import { isLonLat } from '../../../views/visuals.ts'

type Mark = { readonly lon: number; readonly lat: number; readonly number?: number; readonly label?: string; readonly symbol?: string; readonly colour?: string; readonly side?: string; readonly 'side colour'?: string }
export const marksIn = (told: Data | undefined): readonly Mark[] => {
  const list: unknown = (told as { readonly list?: unknown } | undefined)?.list
  return Array.isArray(list) ? list.filter((one): one is Mark => isLonLat(one)) : []
}
/** What the plain mark follows of one of them. */
export const followsOf = (one: Mark, { state }: Shown['visual']): Named<Data> => {
  const { label, symbol, colour, side, 'side colour': ofSide } = one, is = typeof state === 'string' ? (one as unknown as Named<Data>)[state] : undefined
  return { ...(label === undefined ? {} : { label }), ...(symbol === undefined ? {} : { symbol }), ...(colour === undefined ? {} : { colour }), ...(side === undefined ? {} : { side }), ...(ofSide === undefined ? {} : { 'side colour': ofSide }), ...(is === undefined ? {} : { state: is }) }
}
export const signs: SignsOfAll = all => legendOf(all.flatMap(({ visual, follows }) => marksIn(follows.marks).map(one => ({ visual, follows: followsOf(one, visual) }))))
export const draw: DrawingCode = (ground, chosen) => {
  const drawn = new Map<string, Drawing>()
  return {
    show: ({ name, visual, follows, means }, pointed) => {
      const now = new Set<string>()
      for (const [i, one] of marksIn(follows.marks).entries()) {
        const key = String(one.number ?? one.label ?? i), drawing = drawn.get(key) ?? plain(ground, chosen), { lon, lat, label } = one
        now.add(key), drawn.set(key, drawing)
        drawing.show({ name: `${name}: ${label ?? key}`, visual, means, at: { lon, lat }, follows: followsOf(one, visual) }, pointed)
      }
      for (const [key, drawing] of drawn) if (!now.has(key)) drawing.takeAway(), drawn.delete(key)
    },
    takeAway: () => { for (const drawing of drawn.values()) drawing.takeAway() },
  }
}
