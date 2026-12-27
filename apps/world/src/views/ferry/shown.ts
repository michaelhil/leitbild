// What the page shows of a session, worked out from what its roles see: no page and no session in it.
import { type Definition, type Line, isIn } from '@leitbild/scenario'
import type { Watch } from '../client.ts'
import type { Held } from '../held.ts'
import { type LonLat, dataOf, followed, isLonLat, visualOf } from '../visuals.ts'
import type { Shown } from './map.ts'

/** Everything the roles see, once each: a component that two roles see is one component. */
export const seenBy = (watches: readonly Watch[]): ReadonlyMap<string, Held> => new Map(watches.flatMap(watch => [...watch.components]))
export const linesOf = (watches: readonly Watch[]): readonly Line[] =>
  [...new Map(watches.flatMap(watch => watch.lines).map(line => [line.n, line])).values()].sort((a, b) => b.n - a.n)
/** The components with a visual for the map that are somewhere on the earth. */
export const onMap = (all: ReadonlyMap<string, Held>, definitions: ReadonlyMap<string, Definition>): readonly Shown[] =>
  [...all.values()].flatMap(held => {
    const visual = visualOf(definitions.get(held.of ?? ''), 'map'), at: unknown = dataOf(held, 'at')
    return visual === undefined || held.role !== undefined || !isLonLat(at) ? [] : [{ name: held.name, visual, follows: followed(visual, held), at }]
  })
/** How the view opens from a role (111): its visual for the map says `opens`, or names under `shows` the parameter that does. */
export const opensFrom = (role: Held, definition: Definition | undefined): (LonLat & { readonly up?: number }) | undefined => {
  const visual = visualOf(definition, 'map'), opens: unknown = visual === undefined ? undefined : followed(visual, role).opens ?? visual.opens
  return isLonLat(opens) ? opens : undefined
}

/** An action that may be requested now, and the role to request it from. */
export type Requestable = { readonly action: string; readonly from: string }
/** The role that may change "/", and which actions of the session it may request there. */
export type ToChange = { readonly from: string; readonly may: readonly string[] }
/** What may be requested of one component, as the roles see it: an action that two roles may request is offered once,
 *  from the role on the component itself if one may, else from the one taken last. */
export const requestable = (watches: readonly Watch[], component: string): readonly Requestable[] =>
  [...new Map([...watches].sort((a, b) => Number(isIn(a.from, component)) - Number(isIn(b.from, component))).flatMap(({ from, components }) => (components.get(component)?.['may be requested'] ?? []).map(action => [action, { action, from }] as const))).values()]
