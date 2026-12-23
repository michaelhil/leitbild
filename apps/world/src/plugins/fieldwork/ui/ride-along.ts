import { COMPONENT_SITE, LANDSCAPE_FRAME } from '../../../core/external-screens.ts'
import type { OperationalObject } from '../../../core/model/index.ts'

/**
 * What the Dispatch panel and the framed landscape page say to each other.
 * The page says `{ type: 'ready' }` once it listens; from then on it is told
 * the ridden unit's place whenever that changes, with the component that
 * describes its type, and nothing else about the unit. The protocol is written once, in Synergon's repository:
 * wiki/50-implementation/framed-page.md.
 */
export interface RideMessage {
  readonly type: 'set'
  readonly eye: { readonly from: 'seat'; readonly vehicle: string }
  readonly vehicles: ReadonlyArray<{
    readonly id: string
    readonly at: readonly [number, number]
    /** When it was there, in ms, by the clock that stamped the object. */
    readonly when: number
    /** The whole way it is on, and the first point of it not reached yet. */
    readonly route?: ReadonlyArray<readonly [number, number]>
    readonly next?: number
    /** m/s */
    readonly speed?: number
    readonly flies: boolean
    /** The shared component that describes the real thing (its type's `described-by`), whose shape the page may show. */
    readonly model?: string
  }>
}

/** The unit's place as the page reads it; null for a unit without one. */
export const rideMessage = (unit: OperationalObject, flies: boolean, model?: string): RideMessage | null => {
  const { position, route } = unit.spatial
  if (position === undefined) return null
  const flat = (point: ReadonlyArray<number>): readonly [number, number] => [point[0]!, point[1]!]
  return {
    type: 'set',
    eye: { from: 'seat', vehicle: unit.id },
    vehicles: [{
      id: unit.id,
      at: flat(position.point.coordinates),
      when: Date.parse(position.observedAt),
      ...(route?.planned === undefined || route.progress === undefined ? {} : { route: route.planned.coordinates.map(flat), next: route.progress.segmentIndex }),
      ...(position.speedMps === undefined ? {} : { speed: position.speedMps }),
      flies,
      ...(model === undefined ? {} : { model }),
    }],
  }
}

/** Whether a message is the framed page's word that it listens: from that very frame, and from Synergon. */
export const isRideReady = (event: { readonly origin: string; readonly source: unknown; readonly data: unknown }, frame: unknown): boolean =>
  frame !== null && frame !== undefined && event.source === frame && event.origin === COMPONENT_SITE
  && typeof event.data === 'object' && event.data !== null && (event.data as { readonly type?: unknown }).type === 'ready'

export { COMPONENT_SITE as RIDE_ORIGIN, LANDSCAPE_FRAME as RIDE_PAGE }
/** How long the page may take to say it listens before the panel says it cannot be shown. */
export const RIDE_PATIENCE_MS = 20_000
