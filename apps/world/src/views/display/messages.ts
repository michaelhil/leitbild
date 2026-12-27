// What passes between the page of a session and the page of a drawing that stands in a frame of it. The page of the session holds the
// one look and sends on what it told; the drawing holds nothing and asks for nothing, and says what was pressed.
import type { VignetteSection } from '../../features/displays/compose/model.ts'
import type { Observation } from '../../core/observation/model.ts'
import type { Drawn } from './readings.ts'

export type ToDrawing = { readonly draw?: Drawn; readonly readings?: readonly Observation[] }
/** `pressed`: a part of what is shown, by its name in it. */
export type FromDrawing = { readonly ready: true } | { readonly height: number } | { readonly pressed: string }

/** What came from the other page, or undefined: another origin, or another window than the one meant. */
export const saidBy = <T extends object>(event: MessageEvent, other: Window | null | undefined): T | undefined =>
  event.origin === location.origin && event.source === other && typeof event.data === 'object' && event.data !== null ? event.data as T : undefined

/** The drawing as today's drawing code takes it. */
export const sectionOf = (drawn: Drawn): Extract<VignetteSection, { kind: 'topology' }> =>
  ({ kind: 'topology', objectId: '' as never, pluginId: '' as never, family: 'flow', ...drawn }) as Extract<VignetteSection, { kind: 'topology' }>
