import { z } from 'zod'
import { COMPONENT_SITE, LANDSCAPE_FRAME } from '../../../core/external-screens.ts'
import type { OperationalObject } from '../../../core/model/index.ts'
import { metresApart, type MarksMoved, type MovingMark } from '../../../core/plugins/moving-marks.ts'
import type { LargePicture } from './large-picture.svelte.ts'

/**
 * What the Dispatch panel and the framed landscape page say to each other.
 * The page says `{ type: 'ready' }` once it listens; from then on it is told
 * the ridden unit's place whenever that changes, with the component that
 * describes its type, and nothing else about the unit. While a person here
 * drives the unit by hand (`eye.hand`), the page says where it is about once a
 * second (`at`), once more standing still when the hand is taken off, or that
 * it cannot be driven there (`refused`). Once the ride is over it is told that
 * nobody looks (`rest`), and keeps what it has built for the next one. Where the
 * scene names sets of the special places, it is told them too (`places`). The protocol is written once, in Synergon's repository:
 * wiki/50-implementation/framed-page.md.
 */
/** Whether the unit is driven by hand on the page, or waits meanwhile because the scene is paused. */
export type RideHand = 'drives' | 'waits'

/** A unit's place as the page reads it. */
export interface RidePlace {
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
}
/** The cars of the background traffic and the people about whoever is ridden, and when they were there. */
export interface RideCars {
  readonly when: number
  readonly marks: ReadonlyArray<MovingMark>
  readonly people: ReadonlyArray<MovingMark>
}

export interface RideMessage {
  readonly type: 'set'
  readonly eye:
    | { readonly from: 'seat'; readonly vehicle: string; readonly hand?: RideHand }
    | { readonly from: 'behind'; readonly car: string }
  readonly vehicles: ReadonlyArray<RidePlace>
  readonly cars?: RideCars
}

/** Nobody looks at the page now: it stops drawing and building, forgets whom it was with, and keeps what stands. */
export const restMessage = { type: 'rest' } as const

/** The sets the page shows of the special places, each as "place/set": it shows these and no others, until told again. */
export const placesMessage = (sets: ReadonlyArray<string>) => ({ type: 'places', sets }) as const

/** What a ride's head has of the panel's one frame (RideFrame.svelte). */
export interface RideLink {
  /** How often the page has said that it listens; 0 before the first time. Whoever is ridden is told anew after each. */
  readonly ready: number
  readonly picture: LargePicture
  readonly tell: (message: RideMessage) => void
  /** The keyboard goes to the page, unless somebody is writing. */
  readonly focus: () => void
  /** Hears the page's other words, until the answer is called. */
  readonly heard: (listener: (word: RideWord) => void) => () => void
}

/** m about whoever is ridden: the cars the page is told of, no more than it draws; and the units it is told of beside one. */
const CARS_WITHIN = 450, CARS_MOST = 60, UNITS_WITHIN = 1_500
/** The same for people, who are small. */
const PEOPLE_WITHIN = 280, PEOPLE_MOST = 60
const nearest = (marks: ReadonlyArray<MovingMark>, middle: readonly [number, number], within: number, most: number): ReadonlyArray<MovingMark> =>
  marks.map(mark => ({ mark, far: metresApart(middle, [mark[1], mark[2]]) })).filter(entry => entry.far <= within)
    .sort((a, b) => a.far - b.far).slice(0, most).map(entry => entry.mark)

/** The cars and people about a point, the nearest first. */
export const carsAbout = (moved: MarksMoved, middle: readonly [number, number]): RideCars => ({
  when: Date.parse(moved.at),
  marks: nearest(moved.marks, middle, CARS_WITHIN, CARS_MOST),
  people: nearest(moved.people, middle, PEOPLE_WITHIN, PEOPLE_MOST),
})

/** The car or the person of that name, where it is now; undefined once it is gone. */
export const markOf = (moved: MarksMoved, id: string): MovingMark | undefined => moved.marks.find(mark => mark[0] === id) ?? moved.people.find(mark => mark[0] === id)
/** Whether that name is somebody on foot, as the street engine names them. */
export const isPerson = (id: string): boolean => /^person\d+$/.test(id)

/** The unit's place as the page reads it; null for a unit without one. */
const placeOf = (unit: OperationalObject, flies: boolean, model?: string): RidePlace | null => {
  const { position, route } = unit.spatial
  if (position === undefined) return null
  const end = route?.planned?.coordinates.at(-1)
  const flat = (point: ReadonlyArray<number>): readonly [number, number] => [point[0]!, point[1]!]
  return {
    id: unit.id,
    at: flat(position.point.coordinates),
    when: Date.parse(position.observedAt),
    ...(route?.planned === undefined || route.progress === undefined ? {} : { route: route.planned.coordinates.map(flat), next: route.progress.segmentIndex }),
    ...(end === undefined ? {} : { to: flat(end) }),
    ...(position.speedMps === undefined ? {} : { speed: position.speedMps }),
    flies,
    ...(model === undefined ? {} : { model }),
  }
}

/** The ride with a unit, and the cars about it where the scene has any; null for a unit without a place. */
export const rideMessage = (unit: OperationalObject, flies: boolean, model?: string, hand?: RideHand, moved: MarksMoved | null = null): RideMessage | null => {
  const place = placeOf(unit, flies, model)
  return place === null ? null : {
    type: 'set',
    eye: { from: 'seat', vehicle: unit.id, ...(hand === undefined ? {} : { hand }) },
    vehicles: [place],
    ...(moved === null ? {} : { cars: carsAbout(moved, place.at) }),
  }
}

/** The ride with a car of the background traffic, or the walk with a person, the cars and people about it, and the units on the road near it; null once it is gone. */
export const carRideMessage = (markId: string, moved: MarksMoved, units: ReadonlyArray<OperationalObject>, modelOf: (unitId: string) => string | undefined): RideMessage | null => {
  const mark = markOf(moved, markId)
  if (mark === undefined) return null
  const middle = [mark[1], mark[2]] as const
  return {
    type: 'set',
    eye: { from: 'behind', car: markId },
    vehicles: units.map(unit => placeOf(unit, false, modelOf(unit.id))).filter(place => place !== null).filter(place => metresApart(middle, place.at) <= UNITS_WITHIN),
    cars: carsAbout(moved, middle),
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
/** How long the page may take, once the hand is off, to brake the unit and say where it came to stand. */
export const REST_PATIENCE_MS = 11_000
/** How often the place of a unit that stands is said again while a person drives it: the page is silent then, and a silent driver is taken for gone. */
export const STANDS_AGAIN_MS = 3_000

/** Whether keys pressed there write text, which the picture must not take away. */
export const typesIn = (at: Element | null): boolean => at?.closest('textarea, select, input, [contenteditable="true"]') != null
