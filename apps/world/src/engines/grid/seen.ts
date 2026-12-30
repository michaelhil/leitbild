// What the panel of a grid shows, worked out from what its role sees of the components in the grid: no page in it.
import { type Data, type Named, timeInWords } from '@leitbild/scenario'
import type { PanelGiven } from '../../views/panel.ts'
import { countInWords } from '../../views/scenario/followers.ts'
import { definitionOf } from '../../views/scenario/shown.ts'
import { inWords, visualOf } from '../../views/visuals.ts'

/** All that is seen but the other lists of alarms: the panel of alarms gathers every list it is given. */
export const alarmsAlone = ({ all, definitions }: Pick<PanelGiven, 'all' | 'definitions'>, list: string): PanelGiven['all'] =>
  new Map([...all].filter(([name, held]) => name === list || visualOf(definitionOf(held, definitions), 'panel')?.code !== 'alarms'))

type Held = PanelGiven['held']
type All = PanelGiven['all']
/** One component in a list: what it is called, and what is to be read of it there. */
export type Row = { readonly name: string; readonly label: string; readonly says: string; readonly wrong: boolean }

/** How many alarms are open, counted as their list counts them: those that stand, and those whose cause is gone and that nobody has acknowledged. */
export const alarmsInWords = (all: All, grid: string): string => {
  const open = (all.get(`${grid}/alarms`)?.contains ?? []).map(name => all.get(name)?.variables ?? {}).filter(is => is.standing === true || is.acknowledged === false)
  const unseen = open.filter(is => is.acknowledged === false).length
  const stand = open.filter(is => is.standing === true).length
  return `Alarms: ${countInWords(stand, open.length - stand, unseen)}`
}

const numberIn = (held: Held | undefined, name: string): number => { const x = held?.variables?.[name]; return typeof x === 'number' ? x : 0 }
const inSort = (all: All, grid: string, sort: string): readonly Held[] => all.get(`${grid}/${sort}`)?.contains.flatMap(name => all.get(name) ?? []) ?? []
export const labelOf = (all: All, name: string): string => { const called = all.get(name)?.variables?.called; return typeof called === 'string' ? called : name.slice(name.lastIndexOf('/') + 1) }
export const inMW = (x: number): string => `${x.toLocaleString('en-GB', { maximumFractionDigits: Math.abs(x) < 100 ? 1 : 0 })} MW`

/** The frequency as it is read where it matters: with as many decimals as the balance says on its own card, and in which band about the one it is to have. The bands are said in
 *  the visual: `"bands": {"about": 50, "near": 0.05, "far": 0.15}`. */
export type Frequency = { readonly says: string; readonly band: 'none' | 'in' | 'near' | 'far'; readonly means: string; readonly change: string }
type Given = Pick<PanelGiven, 'all' | 'definitions' | 'held' | 'visual'>
/** A number of the balance as its own card says it, by the decimals its visual `text` has for it; where that says none, as every view says a number. */
const inHz = ({ all, definitions, held }: Given, variable: string, x: number): string => {
  const visual = visualOf(definitionOf(all.get(`${held.name}/balance`), definitions), 'text'), row = Object.entries((visual?.shows ?? {}) as Named<string>).find(([, of]) => of === variable)?.[0]
  const decimals = row === undefined ? undefined : ((visual?.decimals ?? {}) as Named<number>)[row]
  return decimals === undefined ? inWords(x) : x.toFixed(decimals)
}
export const frequencyOf = (given: Given): Frequency => {
  const { all, held: { name: grid }, visual } = given, is = all.get(`${grid}/balance`)?.variables?.frequency, { about = 50, near = 0, far = 0 } = (visual.bands ?? {}) as { readonly about?: number; readonly near?: number; readonly far?: number }
  if (typeof is !== 'number') return { says: 'No power', band: 'none', means: 'No part of the grid has power.', change: '' }
  const off = Math.abs(is - about) - 1e-9, between = (by: number): string => `${(about - by).toFixed(2)} to ${(about + by).toFixed(2)} Hz`
  const change = Number(islandsIn(all, grid).find(({ is: { powered } }) => powered === true)?.is.change ?? 0)
  return {
    says: inHz(given, 'frequency', is), band: off <= near ? 'in' : off <= far ? 'near' : 'far', means: off <= near ? `Within ${between(near)}` : `Outside ${between(off <= far ? near : far)}`,
    change: Math.abs(change) < 0.0005 ? 'steady' : `${change < 0 ? 'falls' : 'rises'} by ${Math.abs(change).toFixed(3)} Hz in a second`,
  }
}
/** What happened to the grid, in sentences: how low the frequency fell since something was lost, and what tripped, split off, was shed or was
 *  opened last. Neither stands there before it happened. */
export const happenedIn = (given: Given & Pick<PanelGiven, 'date' | 'time'>): { readonly lowest: string | undefined; readonly news: string | undefined } => {
  const is = given.all.get(`${given.held.name}/balance`)?.variables ?? {}, at = (time: Data | undefined): string | undefined => (typeof time === 'number' ? timeInWords(time, given.date, given.time) : undefined)
  const { 'lowest-since-loss': lowest, 'lowest-at': lowestAt, 'lost-at': lostAt, news, 'news-at': newsAt } = is
  return {
    lowest: typeof lowest === 'number' ? `Lowest ${inHz(given, 'lowest-since-loss', lowest)} Hz${at(lowestAt) === undefined ? '' : ` at ${at(lowestAt)}`}${at(lostAt) === undefined ? '' : `, since the loss at ${at(lostAt)}`}` : undefined,
    news: typeof news === 'string' && news !== '' ? `${at(newsAt) === undefined ? '' : `${at(newsAt)} `}${news}` : undefined,
  }
}
/** The islands as the grid tells them, the largest demand first, each by the name of the bus it is known by. */
const islandsIn = (all: All, grid: string): readonly { readonly bus: string; readonly is: Named<Data> }[] =>
  Object.entries((all.get(`${grid}/islands`)?.variables?.each ?? {}) as Named<Named<Data>>).map(([bus, is]) => ({ bus, is }))

/** What is generated and where it goes. What flows to other countries is above 0 out of the country, over lines and links together. */
export const balanceOf = (all: All, grid: string): readonly (readonly [says: string, is: string, wrong: boolean])[] => {
  const balance = all.get(`${grid}/balance`), sum = (sort: string, name: string): number => inSort(all, grid, sort).reduce((to, held) => to + numberIn(held, name), 0)
  const demand = numberIn(balance, 'demand'), missing = numberIn(balance, 'not-served'), out = sum('neighbours', 'export') + sum('links', 'flow')
  return [
    ['Demand', inMW(demand), false], ['Served', inMW(demand - missing), false], ...(missing > 0 ? [['Not served', inMW(missing), true] as const] : []),
    ['Generation', inMW(numberIn(balance, 'generation')), false], [out < 0 ? 'From abroad' : 'To other countries', inMW(Math.abs(out)), false], ['Reserve', inMW(numberIn(balance, 'reserve')), false],
  ]
}
/** The reserves that hold the frequency: what the units of the grid give of each now and hold in all to give more, and what comes from abroad. */
export const reservesOf = (all: All, grid: string): readonly { readonly label: string; readonly gives: string; readonly holds: string; readonly abroad: string }[] => {
  const sum = (sort: string, of: string, names: readonly string[]): number => inSort(all, grid, sort).reduce((to, held) => {
    const parts = (held.variables?.[of] ?? {}) as Named<Data>
    return names.reduce((sofar, name) => sofar + (typeof parts[name] === 'number' ? parts[name] : 0), to)
  }, 0)
  return ([['FCR', 'fcr', ['fcr-n', 'fcr-d up']], ['aFRR', 'afrr', ['afrr up']], ['mFRR', 'mfrr', ['mfrr up']]] as const).map(([label, name, held]) => ({
    label, gives: inMW(sum('generators', 'helps', [name])), holds: inMW(sum('generators', 'holds', held)), abroad: name === 'mfrr' ? '' : inMW(sum('neighbours', 'helps', [name])),
  }))
}

const rowOf = (held: Held, says: string, wrong = false): Row => ({ name: held.name, label: typeof held.variables?.called === 'string' ? held.variables.called : held.name, says, wrong })
const most = (some: readonly Held[], of: (held: Held) => number, count: number): readonly Held[] => some.map(held => ({ held, is: of(held) })).filter(({ is }) => is > 0).sort((a, b) => b.is - a.is).slice(0, count).map(({ held }) => held)
/** Lines, units and links that their protection or an order took off at once, with why. */
export const trippedIn = (all: All, grid: string): readonly Row[] => ['generators', 'lines', 'links'].flatMap(sort => inSort(all, grid, sort))
  .filter(held => held.variables?.is === 'tripped').map(held => rowOf(held, typeof held.variables?.why === 'string' ? held.variables.why : 'tripped', true))
export const loadedMost = (all: All, grid: string, count = 8): readonly Row[] => most(inSort(all, grid, 'lines'), held => numberIn(held, 'loading'), count)
  .map(held => { const loading = numberIn(held, 'loading'); return rowOf(held, `${loading.toFixed(0)} %`, loading > 100) })
export const largestUnits = (all: All, grid: string, count = 8): readonly Row[] => most(inSort(all, grid, 'generators'), held => numberIn(held, 'output'), count).map(held => rowOf(held, inMW(numberIn(held, 'output'))))
export const notServed = (all: All, grid: string, count = 12): { readonly rows: readonly Row[]; readonly count: number } => {
  const missing = (held: Held): number => numberIn(held, 'demand') - numberIn(held, 'served'), all12 = most(inSort(all, grid, 'loads').filter(held => missing(held) >= 0.05), missing, Infinity)
  return { rows: all12.slice(0, count).map(held => rowOf(held, `${inMW(missing(held))} of ${inMW(numberIn(held, 'demand'))}`, true)), count: all12.length }
}
export const islandRows = (all: All, grid: string, count = 10): { readonly rows: readonly Row[]; readonly count: number } => {
  const islands = islandsIn(all, grid)
  return { count: islands.length, rows: islands.slice(0, count).map(({ bus, is }) => {
    const name = `${grid}/buses/${bus}`, demand = Number(is.demand ?? 0), missing = demand - Number(is.served ?? 0)
    const says = is.powered === true ? [typeof is.frequency === 'number' ? `${is.frequency.toFixed(2)} Hz` : '', inMW(demand), missing >= 0.05 ? `${inMW(missing)} not served` : ''].filter(part => part !== '').join(', ') : `no power${demand > 0 ? `, ${inMW(demand)} asked for` : ''}`
    return { name, label: `${labelOf(all, name)}, ${is.buses === 1 ? '1 bus' : `${String(is.buses)} buses`}`, says, wrong: (is.powered !== true && demand > 0) || missing >= 0.05 }
  }) }
}
