// Where a large panel stands on the page. Its definition says a wish (`wide` of a `panel`, forms 13), the page how much room there is, and
// whoever looks may choose otherwise: this browser remembers that for the panel. Nothing of it is the session's. Pure, but for `choicesIn`.
import type { Visual } from '@leitbild/scenario'

export type Place = 'side' | 'across' | 'beside' | 'alone'
/** What a person reads where they choose it. */
export const PLACES: Readonly<Record<Place, string>> = { side: 'At the side', across: 'Under the map', beside: 'Beside the map', alone: 'In place of the map' }
/** What was chosen for one panel: where it stands, and how much of the room it has there. */
export type Choice = { readonly place?: Place; readonly across?: number; readonly beside?: number }

/** px: a page this narrow is a phone's, and has one thing under the map at a time; and from which on a panel begins beside the map. */
export const NARROW = 760, ROOMY = 1200
/** The column at the side, which on a narrow page stands under the map in one place with the large panels. */
export const COLUMN = ''

/** Whether a panel stands in more than the column: one that needs it, and one that has enough there (`side`) once somebody made it large. */
export const isLarge = ({ wide }: Visual, { place }: Choice = {}): boolean =>
  (wide === 'side' ? place !== undefined && place !== 'side' : wide !== undefined && wide !== null && wide !== false)
/** The places there are on a page this wide: the column too, for a panel that has enough there. */
export const placesOn = (width: number, { wide }: Visual = {}): readonly Place[] => [...(wide === 'side' ? ['side'] as const : []), ...(width <= NARROW ? ['across', 'alone'] as const : ['across', 'beside', 'alone'] as const)]
/** Where one that stood in the column goes when it is made large: beside the map, if there is room for both. */
export const madeLarge = (width: number): Place => (width >= ROOMY ? 'beside' : 'across')
/** Where it stands. `byCard`: only because its component was chosen, and then it never takes the map from under the hand that pressed there. */
export const placeOf = (visual: Visual, width: number, choice: Choice = {}, byCard = false): Place => {
  const { wide } = visual
  if (choice.place !== undefined && placesOn(width, visual).includes(choice.place)) return choice.place
  return wide === 'beside' && width >= ROOMY ? 'beside' : wide === 'alone' && !byCard ? 'alone' : 'across'
}
const LEAST = 0.2, MOST = 0.8
const between = (share: number): number => Math.min(MOST, Math.max(LEAST, share))
/** How much of the room it has: of the height under the map, of the width beside it. */
export const shareOf = (place: Place, width: number, choice: Choice = {}): number => (place === 'beside' ? choice.beside ?? 0.5 : choice.across ?? (width <= NARROW ? 0.6 : 0.45))
type Box = { readonly right: number; readonly bottom: number; readonly width: number; readonly height: number }
/** px */
const SIDE = 360
/** How much it has when its border is drawn to this place on the page. */
export const shareAt = (place: Place, { right, bottom, width, height }: Box, at: { readonly x: number; readonly y: number }): number => between(place === 'beside' ? (right - at.x) / (width - SIDE) : (bottom - at.y) / height)
/** One step of an arrow key; undefined: that key does not move this border. */
export const shareBy = (place: Place, key: string, share: number): number | undefined => {
  const [more, less] = place === 'beside' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown']
  return key === more ? between(share + 0.05) : key === less ? between(share - 0.05) : undefined
}

/** Which of them is in front: what was asked for last and is still there, else on a narrow page the column, else the first. */
export const frontOf = (names: readonly string[], asked: readonly string[], width: number): string | undefined => {
  const isThere = (name: string): boolean => names.includes(name) || (name === COLUMN && width <= NARROW)
  return asked.find(isThere) ?? (width <= NARROW ? COLUMN : names[0])
}

/** The rows and columns of the page. `place` undefined: there is no large panel. `folded`: only its bar is there, and the map is whole. */
export const roomsOf = (place: Place | undefined, share: number, folded: boolean, width: number): { readonly rows: string; readonly columns: string } => {
  const map = `minmax(0, ${1 - share}fr)`, panel = `minmax(0, ${share}fr)`, whole = 'minmax(0, 1fr)'
  if (width <= NARROW) return { columns: whole, rows: folded ? `${whole} auto 0` : place === 'alone' ? `0 auto ${whole}` : `${map} auto ${panel}` }
  const side = `${SIDE}px`
  if (place !== undefined && folded) return { columns: `${side} ${whole}`, rows: `${whole} auto` }
  return place === 'beside' ? { columns: `${side} ${map} ${panel}`, rows: whole } : { columns: `${side} ${whole}`, rows: place === 'across' ? `${map} ${panel}` : whole }
}

const KEY = 'leitbild.large-panels'
/** A panel is remembered by its definition, without the number: every start is a new session, and an edition a new number. */
export const rememberedAs = (of: string | undefined): string => (of ?? '').replace(/#\d+$/, '')
const isShare = (x: unknown): x is number => typeof x === 'number' && x >= LEAST && x <= MOST
const choiceIn = (x: unknown): Choice => {
  const { place, across, beside } = (typeof x === 'object' && x !== null ? x : {}) as Record<string, unknown>
  return { ...(typeof place === 'string' && Object.hasOwn(PLACES, place) ? { place: place as Place } : {}), ...(isShare(across) ? { across } : {}), ...(isShare(beside) ? { beside } : {}) }
}
/** What this browser remembers, and how it is told more. One that keeps nothing, as a page in another site's frame may, remembers nothing. */
export const choicesIn = (storage: () => Pick<Storage, 'getItem' | 'setItem'>): { all(): Readonly<Record<string, Choice>>; keep(all: Readonly<Record<string, Choice>>): void } => ({
  all: () => {
    try {
      const kept = JSON.parse(storage().getItem(KEY) ?? '{}') as unknown
      return typeof kept === 'object' && kept !== null ? Object.fromEntries(Object.entries(kept).map(([name, choice]) => [name, choiceIn(choice)])) : {}
    } catch { return {} }
  },
  keep: all => { try { storage().setItem(KEY, JSON.stringify(all)) } catch { /* It holds on this page alone. */ } },
})
