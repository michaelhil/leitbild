// What the map gives a drawing. A visual `map` says how a component is shown on it (109):
//
//   "map": {"symbol": "ship", "colour": "#1f6f8b", "shows": {"heading": "heading", "line": "route", "label": "label"}}
//
//   code    a drawing: views/scenario/drawings/<code>.ts or engines/<any>/drawings/<code>.ts, which exports `draw`. Left out: the plain mark.
//   symbol, colour   of the plain mark; each may stand under `shows` instead, and then follows a variable.
//   shows   for the plain mark also `label`, `heading` in degrees from true north, and `line`: data as {"points": [{"at": {"lon", "lat"}}]},
//           or {"lines": [such, …]} for more than one. A point is called by the `name` it says, itself or in what it says of it.
//           With `"filled": true` in the visual the line is the edge of an area, and what is inside has its colour too, thinly.
//           `onward`: where it goes after that, as {"list": [{"lon", "lat"}, …]} with the place its `line` leads to first: thin and straight, for the
//           way there is not worked out yet. `arrives`: the time at which it will be there, said after its name as "3 min".
//           What says of itself that it `is` no "area" is not filled: one definition can have both a stretch of road and an area.
//           `layer`: what it belongs together with on the map, as the name of a component, by whose label the layer is called, or as a word.
//           Whoever looks can hide a layer on their own page, and nobody else is told (scenario/layers.ts).
//           `side` and `side colour`: the side it is of, in words, and the colour of the ring around the plain mark. A ring is drawn only with
//           both, and the page says in words whose it is.
//   states  what the data says that `state` under `shows` follows: {"waits": {"says": "Call waits", "sign": "!", "colour": "#b3421f"}, …}. The plain
//           mark has that colour and that sign, a letter or a shape, and the page says what the signs mean (scenario/states.ts). `over`:
//           it is done with, and its mark is faint. `if`: names under `shows`; while one of those data is set it is in this state, whatever
//           `state` says: {"held": {"says": "Unit was told to stand", …, "if": ["stopped"]}}. A `colour` under `shows` goes before that of a state.
//   pointing   it is sent by pointing: while it is chosen, a mark or a place that is pressed on the map is offered as where it goes (scenario/pointing.ts):
//           {"action": "order", "goal": "stop", "component": "to", "places": "stops", "hint": "To send {this}, press …", "ways": [{"says": "Send {this} to {there}"}, …]}
//           `action` its own action; `goal` a word that is also the `goal` of what it can be sent to; `component` what the action takes the
//           name of that under; `places` what it takes points under, as {"list": [{"lon", "lat"}]}, and left out it goes to no mere place.
//           A way is offered while one of the data that its `if` names is set, and none that its `unless` names; `with` is sent along, and
//           `from` sends along data of its own: {"drops": "call"} what it says as "call". `done` is what the page says when it was sent, in
//           place of the whole answer: "{this} goes to {there}"; `arrives` names its variable with the time at which it will be there.
//           `back` is its own action that takes back what was sent, offered beside those words while one of the data its `if` names is set:
//           {"action": "undo", "if": ["can be taken back"], "says": "Take the last order back", "done": "The last order to {this} was taken back"}
//           Data that says false is as good as not set.
//   A drawing that shows many places of one component follows them as `marks`: it is drawn although the component itself is nowhere.
//   goal    this is one that others can be sent to. One whose state is `over` is none.
//
// A component with a line and no place on the earth is drawn as its line alone. One with neither is told to its drawing with the places
// of those it is connected with. A drawing for thousands exports `drawAll` in place of `draw`, and is told all of them at once.

import type { MapLibreMap } from '@shared/map'
import type { Data, Named, Visual } from '@leitbild/scenario'
import type { Alarmed } from './at-a-glance.ts'
import type { Aside } from './scenario/fan.ts'
import type { State } from './scenario/states.ts'
import type { LonLat } from './visuals.ts'

/** A component as a drawing is told it: its visual, what the picture follows now, and where it is on the earth. */
export type Shown = { readonly name: string; readonly visual: Visual; readonly follows: Named<Data>; readonly at: LonLat | undefined; readonly means: string
  /** Of one with no place and no line of its own: where those lie that it is connected with, two or more. */
  readonly ends?: readonly LonLat[]
  /** What says that it is off, as "No power", and what stands in alarm about it or about something in it (at-a-glance.ts). A drawing
   *  shows both so that they are seen without a click. */
  readonly off?: string; readonly alarmed?: Alarmed
  /** How long it needs until it is where it goes, as "3 min". */
  readonly arrivesIn?: string }
/** `pointed`: something on the page points at it now, as a guide does. */
export type Drawing = {
  show(shown: Shown, pointed: boolean): void; takeAway(): void
  /** Sets the mark aside where it lies on another, and says where its name stands. Undefined: as it is alone. Left out: it stays where it is. */
  aside?(aside: Aside | undefined): void
  /** Draws it as a dot with no name, where it is one of very many alike, or whole again. Left out: it is small as it is. */
  dot?(is: boolean): void
}
/** What a drawing draws on. `styled` calls once the map takes lines and areas; a mark needs not wait for it. */
export type Ground = { readonly map: MapLibreMap; readonly styled: (does: () => void) => void }
export type DrawingCode = (ground: Ground, chosen: () => void) => Drawing
/** Draws all components whose visual names it as one picture: for thousands of them, as a grid has. The file exports it as `drawAll`,
 *  in place of `draw`. `show` is told all of them whenever one is otherwise. */
export type DrawingOfAll = (ground: Ground, chosen: (name: string) => void) => { show(all: readonly Shown[], pointed: ReadonlySet<string>): void; takeAway(): void }
/** What the signs of such a picture mean, of those that are on the map now. A file that exports `drawAll` may export it as `signs`. */
export type SignsOfAll = (all: readonly Shown[]) => readonly State[]
