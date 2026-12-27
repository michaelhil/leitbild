// Marks at places that a component tells and that are no components themselves: what was found of others, what was reported from a
// place. `marks` under `shows` follows data as {"list": [{"lon", "lat", "label", "symbol"?, "colour"?}]}; a mark opens the component.
import type { Data } from '@leitbild/scenario'
import type { Drawing, DrawingCode } from '../../../views/drawing.ts'
import { draw as plain } from '../../../views/scenario/drawings/mark.ts'
import { isLonLat } from '../../../views/visuals.ts'

type Mark = { readonly lon: number; readonly lat: number; readonly number?: number; readonly label?: string; readonly symbol?: string; readonly colour?: string }
export const marksIn = (told: Data | undefined): readonly Mark[] => {
  const list: unknown = (told as { readonly list?: unknown } | undefined)?.list
  return Array.isArray(list) ? list.filter((one): one is Mark => isLonLat(one)) : []
}
export const draw: DrawingCode = (ground, chosen) => {
  const drawn = new Map<string, Drawing>()
  return {
    show: ({ name, visual, follows, means }, pointed) => {
      const now = new Set<string>()
      for (const [i, one] of marksIn(follows.marks).entries()) {
        const key = String(one.number ?? one.label ?? i), drawing = drawn.get(key) ?? plain(ground, chosen), { lon, lat, label, symbol, colour } = one
        now.add(key), drawn.set(key, drawing)
        drawing.show({ name: `${name}: ${label ?? key}`, visual, means, at: { lon, lat }, follows: { ...(label === undefined ? {} : { label }), ...(symbol === undefined ? {} : { symbol }), ...(colour === undefined ? {} : { colour }) } }, pointed)
      }
      for (const [key, drawing] of drawn) if (!now.has(key)) drawing.takeAway(), drawn.delete(key)
    },
    takeAway: () => { for (const drawing of drawn.values()) drawing.takeAway() },
  }
}
