// The sites that receive what units bring, and to which of them a unit can be told to bring its load. The engine decides: this offers what it
// would take, by what the components say. No page and no session in it.
import type { Data, Named } from '@leitbild/scenario'
import type { PanelGiven } from '../../views/panel.ts'
import { metres, onEarth } from '../../views/scenario/shown.ts'
import { isBusy, listIn, type Unit } from './seen.ts'

/** A site that receives loads: `open`, whether it takes in now, and the units that are at it and on their way to it. */
export type Site = Unit & { readonly open: boolean; readonly there: readonly Unit[]; readonly comes: readonly Unit[] }
export const sitesIn = (units: readonly Unit[]): readonly Site[] => units.filter(({ moves, is }) => !moves && Array.isArray(is.accepts) && is.accepts.length > 0).map(site => {
  const its = units.filter(({ is }) => is.site === site.name)
  return { ...site, open: site.is['takes in'] !== false, there: its.filter(({ is }) => is.does === 'at-site'), comes: its.filter(({ is }) => is.does !== 'at-site') }
})

type Request = { readonly action: 'order' | 'remove stop'; readonly sent: Named<Data> }
/** `to`: what the site it brings its load to is called, where that is said already. Each site with how far it is, the nearest first, and what is requested for it. */
export type Delivery = { readonly to?: string; readonly sites: readonly { readonly name: string; readonly label: string; readonly metres?: number; readonly requests: readonly Request[] }[] }
const kindsIn = (load: unknown): readonly string[] => (typeof load === 'object' && load !== null ? Object.entries(load).filter(([, count]) => Number(count) > 0).map(([kind]) => kind) : [])

/** Where a unit can bring its load: what it has on it now, or what waits at the call it is sent to. Undefined: it carries nothing, there is nothing
 *  to carry, or it is being received already. What it has on it goes elsewhere at once; what it will take on is put behind the call, in place of the
 *  site that stands last in its plan. */
export const deliveryOf = ({ all }: Pick<PanelGiven, 'all'>, unit: Unit, sites: readonly Site[]): Delivery | undefined => {
  const { is } = unit, call = typeof is.call === 'string' ? all.get(is.call) : undefined, carries = Array.isArray(is['carry-classes']) ? is['carry-classes'].map(String) : []
  const has = kindsIn(is.load), waits = kindsIn(call?.variables?.waiting).filter(kind => carries.includes(kind)), isLoaded = has.length > 0 && call === undefined
  if (is.does === 'destroyed' || is.does === 'at-site' || (!isLoaded && waits.length === 0)) return undefined
  const plan = listIn<{ readonly id: string; readonly does: string; readonly to: string }>(is.plan), at = plan.findLastIndex(({ does }) => does === 'deliver'), stop = plan[at]
  const takes = ({ is: { accepts } }: Site): boolean => { const kinds = accepts as readonly string[]; return isLoaded ? has.every(kind => kinds.includes(kind)) : waits.some(kind => kinds.includes(kind)) }
  const from = onEarth(isLoaded ? all.get(unit.name) : call), requestsFor = (to: string): readonly Request[] => isLoaded
    ? [{ action: 'order', sent: { to: [to], ...(isBusy(unit) ? { when: 'now' } : {}) } }]
    : [...(stop === undefined ? [] : [{ action: 'remove stop' as const, sent: { stop: stop.id } }]), { action: 'order', sent: { to: [to], when: 'after' } }]
  // One that has more to do after it brought its load keeps its plan: another site would come last.
  const mayChange = isLoaded || stop === undefined || at === plan.length - 1
  const offered = mayChange ? sites.filter(site => site.open && takes(site)).map(({ name, label }) => { const there = onEarth(all.get(name)); return { name, label, ...(from === undefined || there === undefined ? {} : { metres: metres(from, there) }), requests: requestsFor(name) } }) : []
  return { ...(stop === undefined ? {} : { to: stop.to }), sites: offered.sort((a, b) => (a.metres ?? 0) - (b.metres ?? 0)) }
}
/** "850 m", "3.2 km". */
export const inDistance = (metres: number): string => (metres < 1_000 ? `${Math.round(metres / 10) * 10} m` : `${(metres / 1_000).toFixed(1)} km`)
