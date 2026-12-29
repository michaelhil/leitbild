// What passes between the page of a session and the page of a drawing that stands in a frame of it. The page of the session holds the
// one look and sends on what it told; the drawing holds nothing and asks for nothing, and says what was pressed.
import type { VignetteSection } from '../../features/displays/compose/model.ts'
import type { Observation } from '../../core/observation/model.ts'
import { toldAs } from './kelvin.ts'
import type { Before, Drawn } from './readings.ts'

/** How what is traced ran, by its name, and the time it is now: seconds of the session. */
export type Ran = { readonly now: number; readonly points: { readonly [ref: string]: readonly { readonly t: number; readonly v: number }[] } }
/** Of what is held, what the drawing traces. */
export const ranOf = (drawn: Drawn, before: Before, now: number): Ran =>
  ({ now, points: Object.fromEntries(drawn.nodes.flatMap(({ bindings }) => bindings.filter(({ trace }) => trace === true)).map(({ ref }) => [ref, before.ran.get(ref) ?? []])) })
/** `display`: its definition, for which the size of the drawing is remembered. `whole`: it opens so that all of it is seen, however small its letters are then.
 *  `about`: the parts it is a drawing of, the chief one first, by their names in what it shows, a line each: one text, so that it is another only when they are others. */
export type ToDrawing = { readonly draw?: Drawn; readonly display?: string; readonly whole?: boolean; readonly about?: string; readonly readings?: readonly Observation[]; readonly ran?: Ran }
/** `pressed`: a part of what is shown, by its name in it. `scrolls`: it may have less than its height. */
export type FromDrawing = { readonly ready: true } | { readonly height: number; readonly scrolls: boolean } | { readonly pressed: string }

/** What came from the other page, or undefined: another origin, or another window than the one meant. */
export const saidBy = <T extends object>(event: MessageEvent, other: Window | null | undefined): T | undefined =>
  event.origin === location.origin && event.source === other && typeof event.data === 'object' && event.data !== null ? event.data as T : undefined

/** The drawing as today's drawing code takes it. */
export const sectionOf = (drawn: Drawn): Extract<VignetteSection, { kind: 'topology' }> =>
  ({ kind: 'topology', objectId: '' as never, pluginId: '' as never, family: 'flow', ...drawn, nodes: drawn.nodes.map(node => ({ ...node, bindings: node.bindings.map(toldAs) })) }) as Extract<VignetteSection, { kind: 'topology' }>
