import { z } from 'zod'
import { COMPONENT_SITE, LANDSCAPE_FRAME } from '../../../core/external-screens.ts'
import type { OperationalObject } from '../../../core/model/index.ts'

/**
 * What the Dispatch panel and the framed landscape page say to each other.
 * The page says `{ type: 'ready' }` once it listens; from then on it is told
 * the ridden unit's place whenever that changes, with the component that
 * describes its type, and nothing else about the unit. While a person here
 * drives the unit by hand (`eye.hand`), the page says where it is about once a
 * second (`at`), once more standing still when the hand is taken off, or that
 * it cannot be driven there (`refused`). The protocol is written once, in Synergon's repository:
 * wiki/50-implementation/framed-page.md.
 */
/** Whether the unit is driven by hand on the page, or waits meanwhile because the scene is paused. */
export type RideHand = 'drives' | 'waits'

export interface RideMessage {
  readonly type: 'set'
  readonly eye: { readonly from: 'seat'; readonly vehicle: string; readonly hand?: RideHand }
  readonly vehicles: ReadonlyArray<{
    readonly id: string
    readonly at: readonly [number, number]
    /** When it was there, in ms, by the clock that stamped the object. */
    readonly when: number
    /** The whole way it is on, and the first point of it not reached yet; left out while it stands off its way. */
    readonly route?: ReadonlyArray<readonly [number, number]>
    readonly next?: number
    /** Where it is going, also while it stands off its way. */
    readonly to?: readonly [number, number]
    /** m/s */
    readonly speed?: number
    readonly flies: boolean
    /** The shared component that describes the real thing (its type's `described-by`), whose shape the page may show. */
    readonly model?: string
  }>
}

/** The unit's place as the page reads it; null for a unit without one. */
export const rideMessage = (unit: OperationalObject, flies: boolean, model?: string, hand?: RideHand): RideMessage | null => {
  const { position, route } = unit.spatial
  if (position === undefined) return null
  const end = route?.planned?.coordinates.at(-1)
  const flat = (point: ReadonlyArray<number>): readonly [number, number] => [point[0]!, point[1]!]
  return {
    type: 'set',
    eye: { from: 'seat', vehicle: unit.id, ...(hand === undefined ? {} : { hand }) },
    vehicles: [{
      id: unit.id,
      at: flat(position.point.coordinates),
      when: Date.parse(position.observedAt),
      ...(route?.planned === undefined || route.progress === undefined ? {} : { route: route.planned.coordinates.map(flat), next: route.progress.segmentIndex }),
      ...(end === undefined ? {} : { to: flat(end) }),
      ...(position.speedMps === undefined ? {} : { speed: position.speedMps }),
      flies,
      ...(model === undefined ? {} : { model }),
    }],
  }
}

/** Where a unit driven by hand is, as the page says it. */
export interface HandPlace {
  readonly at: readonly [number, number]
  readonly speedMps: number
}

/** What the framed page says: that it listens, where a vehicle driven by hand is, or that one cannot be driven where it stands. */
export type RideWord =
  | { readonly type: 'ready' }
  | { readonly type: 'at'; readonly vehicle: string; readonly place: HandPlace }
  | { readonly type: 'refused'; readonly vehicle: string; readonly why: string }

const rideWordSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ready') }),
  z.object({
    type: z.literal('at'), vehicle: z.string().min(1),
    at: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]),
    speed: z.number().min(0).max(300),
  }).transform(({ type, vehicle, at, speed }) => ({ type, vehicle, place: { at, speedMps: speed } })),
  z.object({ type: z.literal('refused'), vehicle: z.string().min(1), why: z.string().trim().min(1).max(200) }),
])

/** The framed page's word: only from that very frame, and only from Synergon; null for anything else. */
export const rideWordOf = (event: { readonly origin: string; readonly source: unknown; readonly data: unknown }, frame: unknown): RideWord | null => {
  if (frame === null || frame === undefined || event.source !== frame || event.origin !== COMPONENT_SITE) return null
  return rideWordSchema.safeParse(event.data).data ?? null
}

/**
 * Tells the scene the places of a unit driven by hand, one at a time and in
 * order: while one is on its way only the newest waits, so a slow connection
 * never builds up a queue of old places.
 */
export const createPlaceTeller = (tell: (place: HandPlace) => Promise<void>): { readonly push: (place: HandPlace) => void; readonly settled: () => Promise<void> } => {
  let waiting: HandPlace | null = null
  let telling: Promise<void> | null = null
  const run = async (): Promise<void> => {
    while (waiting !== null) {
      const place: HandPlace = waiting
      waiting = null
      await tell(place)
    }
    telling = null
  }
  return {
    push: place => {
      waiting = place
      telling ??= run()
    },
    settled: async () => { await telling },
  }
}

export { COMPONENT_SITE as RIDE_ORIGIN, LANDSCAPE_FRAME as RIDE_PAGE }
/** How long the page may take to say it listens before the panel says it cannot be shown. */
export const RIDE_PATIENCE_MS = 20_000
/** How long the page may take, once the hand is off, to say where the unit came to stand. */
export const REST_PATIENCE_MS = 500
