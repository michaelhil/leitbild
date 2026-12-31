// What a visual of the sort "3d" may say (109), and what this view makes of it. No name of an engine or of a definition stands here.
//
//   of what is on the ground:
//   "3d": {"size": [4.5, 1.8, 1.5], "colour": "#1f6f8b", "steps": 0.1, "action": "steer", "shows": {"length": "length", "label": "label", "speed": "speed"}}
//     body    the shared component whose body it is, by its name. A view that has that body draws it; one that has not draws the box of `size`.
//             `body` under `shows` takes its place where it is set: what differs in a use is a parameter that `shows` names
//     size    how long, wide and high it is, in metres, about the place it says as `at`; `length` under `shows` takes the place of the first.
//             Without a body it is drawn as a car where it is of a car's size, and else as a plain box
//     middle  how many metres ahead of its place the middle of `size` lies. Left out: 0
//     heading under `shows`: how it is turned, to the right from north, where its place does not say it
//     pitch, roll under `shows`: by how many degrees its nose points down and its left is up. Left out: it lies flat on the ground
//     draught under `shows`: it lies in the water, its keel so many metres under the surface. Left out: it lies on the ground.
//             For a view that draws water; this one has a flat ground, and draws it there
//     colour  its paint
//     steps   its engine moves it in whole steps of so many seconds of the session's time: a place told at 12.37 is that of 12.3. Left out: of the time told
//     action  its own action that hands request, from a role inside it, held open: it takes `wheel`, 1 all the way to the left to -1, and
//             `go`, 1 ahead to -1, which brakes and then backs
//     hands   {"wheel": "turn", "go": "go"}: the name of each hand here, and the name that is sent for it. A hand goes over the `limits` of what is
//             sent, 0 at 0, and one that is not named sends nothing. Left out: both are sent under their names here.
//             "brake": "brake" beside them names the machine's brake: while the stop key is held it is sent with 1 and the name of `go` with 0,
//             and let go with 0. Where no brake is named, there is no stop key
//             {"handle": "notch"}: a hand that stays where it is put. It goes through the `one of` of what is sent, a step at a time, each a
//             request that ends; `handle` under `shows` is where it stands
//             "more": {"lift": ["Lower", "Raise"]} beside them: levers of its own by the names that are sent, each with what it does at -1 and at 1.
//             For a view that has a hand for them, as the design site's page; this one offers none
//     seat    {"ahead": 1.6, "right": 0.75, "up": 21.6}: where whoever sits or stands in it has their eyes, in metres from its place: ahead, to the
//             right, and over what it stands on or floats on. The view opens there from a role inside it that says no `eye` of its own, and looks
//             ahead. This one draws bodies with nothing in them, so it leaves out the one it sits in, and `right`. Left out: from a role in
//             something that has a body, the view goes along behind it
//     astern  under `shows`: where that is true it goes stern first, and whoever sits in its seat sits at the other end and looks the other way
//     near    under `shows`: others that it sees near it, under "list", each with its `name`, `at` and `lamps`: they are drawn as cars, where the
//             view is not told of them by themselves
//     goes to under `shows`: where it goes, a place with "lon", "lat" and what that is called, "to": a tall mark stands there, or in that direction, for
//             whoever goes along with it, and the card says how far it is. "within", in metres, and "there", both or neither: so near, the card says
//             the words of "there" in place of that, as "Tip here"
//   of a role:
//   "3d": {"eye": {"back": 11, "up": 4.2, "ahead": 14}}   the view goes along with the component the role is in: so many metres behind it and over it, looking at the ground so far ahead of it
//   "3d": {"shows": {"opens": "opens"}}                  it stands over a place, as a map does. Where that place says a `turn` as well, the
//                                                        eye is at the place itself, so far `up`, and looks that way: somebody who stands there.
//                                                        With no `turn` it looks from the south, `down` so many degrees on the place: 90 is straight down,
//                                                        and 45 where it is not said
import type { Data, Definition, Visual } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { type LonLat, followed, inWords, isLonLat, rowCalled, specOf, visualOf } from '../visuals.ts'

export type Body = { readonly long: number; readonly wide: number; readonly high: number; readonly colour: string; /** The shared component whose body it is, by its name; not set: none, and the box is all there is. */ readonly of?: string; /** m: so far ahead of its place its middle lies; not set: 0. */ readonly middle?: number }
export type Eye = {
  readonly back: number; readonly up: number; readonly ahead: number
  /** It is in the seat of what it goes along with, whose own body is not drawn then. */
  readonly seated?: true
  /** It looks over the stern. */
  readonly turned?: true
}
/** How the view goes along with a component whose role says nothing of it. */
export const EYE: Eye = { back: 14, up: 6, ahead: 12 }

export const visual3d = (definition: Definition | undefined): Visual | undefined => visualOf(definition, '3d')
const isLength = (x: unknown): x is number => typeof x === 'number' && x > 0
/** The body of a component. Undefined: its visual gives no size, and the view shows what the component means (110). */
export const bodyOf = (visual: Visual | undefined, held: Held): Body | undefined => {
  if (visual === undefined || !Array.isArray(visual.size)) return undefined
  const [long, wide, high] = visual.size as readonly unknown[], { length, body } = followed(visual, held)
  if (!isLength(long) || !isLength(wide) || !isLength(high)) return undefined
  const of = [body, visual.body].find(name => typeof name === 'string' && name !== '') as string | undefined
  return { long: isLength(length) ? length : long, wide, high, colour: typeof visual.colour === 'string' ? visual.colour : '#5b6472', ...(of === undefined ? {} : { of }), ...(typeof visual.middle === 'number' ? { middle: visual.middle } : {}) }
}
/** Those that a component says are near it, by their full names, each where it is. */
export const nearOf = (visual: Visual | undefined, held: Held): readonly { readonly name: string; readonly at: Data }[] => {
  const list = visual === undefined ? undefined : (followed(visual, held).near as { readonly list?: Data } | undefined)?.list
  return Array.isArray(list) ? (list as readonly { readonly name?: Data; readonly at?: Data }[]).flatMap(({ name, at }) => (typeof name === 'string' && isLonLat(at) ? [{ name, at }] : [])) : []
}
/** How one of them is drawn: as a car. */
export const A_CAR: Body = { long: 4.5, wide: 1.8, high: 1.5, colour: '#5b6472' }
/** What is for the picture, or stands over the card already: how it is drawn, and how long, and how a view opens over it. */
const NOT_ON_THE_CARD: readonly string[] = ['label', 'length', 'body', 'opens', 'goes to']
const isPlain = (x: unknown): boolean => typeof x !== 'object' || x === null
/** The rows of the card of what the view goes along with: what its visual shows, in words. Of data under names each is said by its name. What
 *  no person can read is left out: numbers in a row, and data in data. */
export const onCard = (visual: Visual | undefined, held: Held, definition: Definition | undefined): readonly { readonly name: string; readonly called: string; readonly words: string }[] => {
  if (visual === undefined) return []
  const words = (data: Data, unit: string | undefined): string | undefined => {
    if (isPlain(data) || isLonLat(data)) return inWords(data, unit)
    if (Array.isArray(data)) return data.every(one => typeof one === 'string') ? inWords(data) : undefined
    return Object.keys(data as object).length > 0 && Object.values(data as object).every(isPlain) ? Object.entries(data as object).map(([name, one]) => `${name} ${inWords(one as Data)}`).join(', ') : undefined
  }
  return Object.entries(followed(visual, held)).flatMap(([name, data]) => {
    const of = String((visual.shows as Record<string, string> | undefined)?.[name] ?? name), said = NOT_ON_THE_CARD.includes(name) ? undefined : words(data, specOf(definition, of)?.unit)
    return said === undefined ? [] : [{ name, called: rowCalled(definition, name, of), words: said }]
  })
}
/** m: what names no body and is longer, wider or higher than this is no car, and is drawn as a plain box. The design site's page has the same rule. */
const CAR = { long: 7, wide: 2.1, high: 2 }
export const isPlainBox = ({ of, long, wide, high }: Pick<Body, 'of' | 'long' | 'wide' | 'high'>): boolean => of === undefined && (long > CAR.long || wide > CAR.wide || high > CAR.high)
/** The moment a place told at `time` is of. */
export const momentOf = (visual: Visual | undefined, time: number): number => (isLength(visual?.steps) ? Math.floor(time / visual.steps + 1e-6) * visual.steps : time)
/** The same, from so much farther away as the component is longer than a car or a van: else the eye would be inside a ship. */
export const eyeOver = (body: Body | undefined): Eye => { const times = Math.max(1, (body?.long ?? 0) / 10); return { back: EYE.back * times, up: EYE.up * times, ahead: EYE.ahead * times } }
export const eyeOf = (visual: Visual | undefined): Eye | undefined => {
  const said = visual?.eye as { readonly [name: string]: Data } | undefined
  return said === undefined ? undefined : { ...EYE, ...Object.fromEntries(Object.entries(said).filter(([, x]) => typeof x === 'number')) }
}
/** The eye of whoever sits in it, where its visual says a seat: it looks at what lies ten times as far ahead as it is high. */
export const seatOf = (visual: Visual | undefined, held: Held): Eye | undefined => {
  const { ahead, up } = (visual?.seat ?? {}) as { readonly ahead?: Data; readonly up?: Data }
  return visual === undefined || typeof up !== 'number' ? undefined : { back: typeof ahead === 'number' ? -ahead : 0, up, ahead: up * 10, seated: true, ...(followed(visual, held).astern === true ? { turned: true as const } : {}) }
}
/** How far south of a place the eye is, m, that is so high `up` over it and looks `down` on it so many degrees. Never quite straight down: no way is up in the
 *  picture then; and never so flat that it is no look from above. */
export const southBy = (up: number, down = 45): number => up / Math.tan(Math.max(20, Math.min(89, down)) * Math.PI / 180)
/** How the view opens from a role: along with the component it is in, or over a place. What the role says of its eye goes first, then the seat of
 *  what it is in, then a place; and one that is in something with a body is there where that is, whether or not its visual says a seat. */
export const opensFor = (role: Held | undefined, ofRole: Visual | undefined, within: Held | undefined, ofWithin: Visual | undefined): { readonly eye: Eye } | { readonly at: LonLat } | undefined => {
  const eye = eyeOf(ofRole) ?? (within === undefined ? undefined : seatOf(ofWithin, within)), opens = role === undefined || ofRole === undefined ? undefined : followed(ofRole, role).opens
  if (within !== undefined && eye !== undefined) return { eye }
  if (isLonLat(opens)) return { at: opens }
  const body = within === undefined ? undefined : bodyOf(ofWithin, within)
  return body === undefined ? undefined : { eye: eyeOver(body) }
}

/** The role that the address of this view says: the one it was opened from last, or where that is held no more the newest of those held. */
export const inLink = (openedFrom: string | undefined, held: readonly string[]): readonly string[] =>
  (openedFrom !== undefined && held.includes(openedFrom) ? [openedFrom] : held.slice(-1))
