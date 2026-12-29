// What the engine tells that it would send to a call, as the panel of the call shows it: the units it suggests, and of every other that
// it says something of, how soon it could be there and whether it serves. No page and no session in it.
import type { Data } from '@leitbild/scenario'
import { inMinutes } from './seen.ts'

/** `seconds`: how soon it could be there. `serves`: the call needs what it brings. `why`: why not, or why no time is told. */
export type Offer = { readonly serves: boolean; readonly seconds?: number; readonly why?: string }
export type Offers = { readonly says: string; readonly suggested: readonly string[]; readonly of: ReadonlyMap<string, Offer> }
type Told = { readonly name: string; readonly seconds?: number; readonly why?: string }

const offerOf = (serves: boolean, { seconds, why }: Told): Offer => ({ serves, ...(typeof seconds === 'number' ? { seconds } : {}), ...(typeof why === 'string' ? { why } : {}) })
/** `would`: the variable "would send" of a call (advice.ts). */
export const offersFrom = (would: Data | null | undefined): Offers => {
  const { says, units, others, not } = (would ?? {}) as { readonly says?: string; readonly units?: readonly Told[]; readonly others?: readonly Told[]; readonly not?: readonly Told[] }
  const suggested = units ?? [], of = new Map<string, Offer>()
  for (const one of not ?? []) of.set(one.name, offerOf(false, one))
  for (const one of [...others ?? [], ...suggested]) of.set(one.name, offerOf(true, one))
  return { says: says ?? '', suggested: suggested.map(({ name }) => name), of }
}
/** Those that serve first, the nearest of them before the others; then those nothing is said of, and those that do not serve. */
export const bestFirst = <T extends { readonly name: string }>(units: readonly T[], { of }: Offers): readonly T[] => {
  const rank = ({ name }: T): number => { const offer = of.get(name); return offer === undefined ? 1 : offer.serves ? 0 : 2 }, far = ({ name }: T): number => of.get(name)?.seconds ?? Number.MAX_SAFE_INTEGER
  return [...units].sort((a, b) => rank(a) - rank(b) || far(a) - far(b))
}
/** Behind what the unit does: ", there in 3 min", or ", does not come into question: payload 300, needs ≥ 500". The engine begins a reason with the
 *  name of the unit, which stands there already, as in "Truck 4 · payload 300" or "Truck 4 is stopped". A unit nothing was told of gets no words. */
export const offerInWords = (offer: Offer | undefined, label: string): string => {
  if (offer === undefined) return ''
  const said = offer.why?.replaceAll(`${label} · `, '').replaceAll(' · ', ', '), why = said?.startsWith(`${label} `) ? said.slice(label.length + 1) : said
  return !offer.serves ? `, does not come into question${why === undefined ? '' : `: ${why}`}` : offer.seconds !== undefined ? `, there in ${inMinutes(offer.seconds)}` : why === undefined ? '' : `, ${why}`
}
