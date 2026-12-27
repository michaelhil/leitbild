// What the map gives a drawing. A visual `map` says how a component is shown on it (109):
//
//   "map": {"symbol": "ship", "colour": "#1f6f8b", "shows": {"heading": "heading", "line": "route", "label": "label"}}
//
//   code    a drawing: views/scenario/drawings/<code>.ts or engines/<any>/drawings/<code>.ts, which exports `draw`. Left out: the plain mark.
//   symbol, colour   of the plain mark; each may stand under `shows` instead, and then follows a variable.
//   shows   for the plain mark also `label`, `heading` in degrees from true north, and `line`: data as {"points": [{"at": {"lon", "lat"}}]},
//           or {"lines": [such, …]} for more than one. A point is called by the `name` it says, itself or in what it says of it.
//
// A component with a line and no place on the earth is drawn as its line alone.

import type { MapLibreMap } from '@shared/map'
import type { Data, Named, Visual } from '@leitbild/scenario'
import type { LonLat } from './visuals.ts'

/** A component as a drawing is told it: its visual, what the picture follows now, and where it is on the earth. */
export type Shown = { readonly name: string; readonly visual: Visual; readonly follows: Named<Data>; readonly at: LonLat | undefined; readonly means: string }
/** `pointed`: something on the page points at it now, as a guide does. */
export type Drawing = { show(shown: Shown, pointed: boolean): void; takeAway(): void }
/** What a drawing draws on. `styled` calls once the map takes lines and areas; a mark needs not wait for it. */
export type Ground = { readonly map: MapLibreMap; readonly styled: (does: () => void) => void }
export type DrawingCode = (ground: Ground, chosen: () => void) => Drawing
