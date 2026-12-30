// What the page gives a panel: a drawing for one component, in place of its plain card. A visual `panel` says it (109):
//
//   "panel": {"code": "helm", "action": "steer", "shows": {"course": "ordered course"}, "opens": "by itself", "wide": "beside"}
//
//   code    the panel's file: engines/<any>/panels/<code>.svelte, found by its name (110). Left out: the page draws a plain one,
//           what `shows` follows, and a form for `action` that begins with what is so now.
//   action  its own action that the panel requests. The panel stands only while that may be requested, but for one that opens by itself.
//   opens   "by itself": it stands beside the map without its component being chosen. The panel of a role stands so while the role is taken.
//           "once": so too, and one panel stands for all components with that code: the alarms of four units are one list.
//   wide    it needs more than the column at the side: "beside", used together with the map, half the width is enough; "across", it needs
//           the whole width, under the map; "alone", it stands in place of the map, which stays one press away. It says how the page opens:
//           the page arranges it by its room, and a person otherwise (scenario/large.ts). A value that is not known counts as "across".
//           "side": the column is enough and it begins there, and a person may make it large, as a procedure that is read.
//
// Where an engine stands that moves the component, or one the visual names under `shows` as `shown` or `about`, the page says over the
// panel since when and why: no panel says it itself.
//
// Under `shows` the page itself reads two names: `points`, names of components that are pointed at on the map; and `asks`, what waits for an
// answer of whoever may request `action` (scenario/asks.ts), which stands above the other panels and is told of where it is not in sight. What a component is
// called on the page is the `label` under `shows` of its visual `map` or `text`. A panel is a Svelte component with the props below, and reaches the session through them and nothing else.

import type { Answer, Data, Definition, Line, Named, Visual } from '@leitbild/scenario'
import type { Held, HeldRequest } from '@leitbild/view'

/** What everything on the page has to do with the session: what the agent's roles see together, and what may be requested from them. */
export type Reach = {
  readonly all: ReadonlyMap<string, Held>
  readonly definitions: ReadonlyMap<string, Definition>
  /** What was written down, the newest first, as far as the roles are told. */
  readonly lines: readonly Line[]
  readonly time: number
  /** The day the scenario says, for `timeInWords`. */
  readonly date: string | undefined
  /** Why nothing is told now: what is held is what was told last. Not set while the looks are open. */
  readonly broken: string | undefined
  /** Whether an action, its own or one every component offers, may be requested of a component now. */
  may(component: string, action: string): boolean
  request(component: string, action: string, sent?: Named<Data>): Promise<Answer>
  /** What a request would come to: it is answered as it would be, and nothing is changed (103). It is written down as tried. Not there in a view
   *  that offers no such check. */
  readonly tries?: (component: string, action: string, sent?: Named<Data>) => Promise<Answer>
  /** A request that stays open while a hand is on something (105): what is sent changes as often as wished, and `close` ends it with the last. */
  hold(component: string, action: string, sent: Named<Data>, told?: (answer: Answer) => void): HeldRequest
  /** One look at a component, with what it wrote, as a log does: the lines above the number `since`, or with none the last ones. Not there
   *  where what stands around the panel only shows it what it holds. */
  readonly looksAt?: (component: string, since?: number) => Promise<Answer>
  /** Shows the card of a component. */
  choose(component: string): void
  /** What moves the map over a component and marks it there. Not there in a view with no map, and undefined where nothing says where it is. */
  readonly toMap?: (component: string) => (() => void) | undefined
  /** Whether a component was opened on this page before: its card, or by a panel that said so with `opens`. The page keeps it, and nobody else is told. */
  isOpened(component: string): boolean
  opens(component: string): void
}
export type PanelGiven = Reach & {
  /** As `request`, and what is refused the page does not say: the panel says it in its own words, or waits and requests again. */
  ask(component: string, action: string, sent?: Named<Data>): Promise<Answer>
  /** Where it has the room to itself: in place of the map on a page wider than a phone's, or on a page of its own. */
  readonly hasRoomOf?: 'map' | 'page' | undefined
  readonly held: Held
  readonly definition: Definition
  readonly visual: Visual
  /** Each name under `shows` with the data it follows now; what is not set is not there. */
  readonly follows: Named<Data>
}
