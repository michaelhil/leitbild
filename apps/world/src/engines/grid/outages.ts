// What the loss of a line would do, and what a remedy would do to that, as the grid tells it on request (tells.ts): what is sent, and what
// was told in words. No page in it.
import type { Data, Named } from '@leitbild/scenario'
import type { PanelGiven } from '../../views/panel.ts'
import { inMW, labelOf } from './seen.ts'

/** How outages are tried: what a line may carry for a short time or for as long as one likes, and one circuit of a line or all. */
export type Options = { readonly emergency: boolean; readonly allCircuits: boolean }
export const WORST = 15
type Line = { readonly line: string; readonly called: string; readonly loading: number; readonly 'loading before': number }
export type Outage = {
  readonly of: string; readonly called: string; readonly 'power lost': number; readonly circuits?: number; readonly 'circuits lost'?: number
  readonly overloads: number; readonly overloaded: readonly Line[]; readonly 'splits the grid': boolean; readonly 'not served': number
}
type Sums = { readonly screened: number; readonly 'with overloads': number; readonly 'that split the grid': number; readonly overloads: number; readonly 'overloaded now': number; readonly 'loaded most now': Line | null }
export type Screened = Sums & { readonly outages: readonly Outage[] }
export type Compared = { readonly before: Sums; readonly after: Screened }

export const sentFor = ({ emergency, allCircuits }: Options): Named<Data> => ({ 'emergency ratings': emergency, 'all circuits': allCircuits, most: WORST })

const count = (x: number, one: string, more: string): string => `${x.toLocaleString('en-GB')} ${x === 1 ? one : more}`
const percent = (x: number): string => `${x.toFixed(0)} %`
/** What was lost: a unit, a line, or so many of its circuits, and what it carried or gave. */
export const lostInWords = ({ circuits, 'circuits lost': lost, 'power lost': power }: Outage): string => {
  const much = inMW(Math.abs(power))
  if (circuits === undefined || lost === undefined) return `a unit that gave ${much}`
  return circuits === 1 ? `carried ${much}` : `${lost < circuits ? `${lost} of ${circuits}` : `all ${circuits}`} circuits, carried ${much}`
}
/** What it does. A line that is overloaded now already is told apart from one that only this outage overloads. */
export const doesInWords = ({ overloads, overloaded, 'splits the grid': splits, 'not served': missing }: Outage): string => {
  const already = overloaded.filter(line => line['loading before'] > 100).length
  const parts = [...(overloads > 0 ? [`${count(overloads, 'line overloaded', 'lines overloaded')}${already > 0 ? `, ${already} of them already now` : ''}`] : []), ...(splits ? ['splits the grid'] : []), ...(missing > 0 ? [`${inMW(missing)} not served`] : [])]
  return parts.length === 0 ? 'nothing is overloaded' : parts.join(', ')
}
export const loadingInWords = (line: Line): string => `${percent(line.loading)}, now ${percent(line['loading before'])}`
export const sumsInWords = (told: Screened, { emergency }: Options): string =>
  `${count(told.screened, 'outage', 'outages')} tried, each by itself, against what a line may carry ${emergency ? 'for a short time' : 'for as long as one likes'}. ${count(told['with overloads'], 'leaves', 'leave')} a line overloaded, ${count(told['that split the grid'], 'splits', 'split')} the grid. ${count(told['overloaded now'], 'line is', 'lines are')} overloaded now already.`

/** One thing that may be tried against an outage. `component`: its name inside the grid. */
export type Remedy = { readonly component: string; readonly label: string; readonly action: 'open' | 'close' | 'dispatch' | 'shed'; readonly to?: number; readonly emergency?: true }
const SORTS = ['lines', 'generators', 'loads']
/** Which components a remedy can be of. */
export const canHelp = (grid: string) => (name: string): boolean => SORTS.some(sort => name.startsWith(`${grid}/${sort}/`))
/** What can be tried with a component: a line that is closed can be opened, a unit given another order, a load served less. */
export const remedyOf = (all: PanelGiven['all'], grid: string, name: string): Remedy | undefined => {
  if (!canHelp(grid)(name)) return undefined
  const component = name.slice(grid.length + 1), sort = component.split('/')[0]
  return { component, label: labelOf(all, name), action: sort === 'generators' ? 'dispatch' : sort === 'loads' ? 'shed' : all.get(name)?.variables?.is === 'closed' ? 'open' : 'close' }
}
export const needsMW = ({ action }: Remedy): boolean => action === 'dispatch' || action === 'shed'
export const remedyInWords = ({ action, label, to = 0, emergency }: Remedy): string =>
  action === 'open' ? `Open ${label} (switch it off)` : action === 'close' ? `Close ${label} (switch it on)` : action === 'dispatch' ? `Order ${label} to give ${inMW(to)}` : `Serve ${label} only ${inMW(to)}${emergency ? ', in an emergency' : ''}`
/** `against`: the one outage they are tried against, by its name inside the grid; left out, the loss of every line. */
export const sentToTry = (grid: string, remedies: readonly Remedy[], options: Options, against?: string): Named<Data> => ({
  ...sentFor(options), ...(against === undefined ? {} : { outages: [`${grid}/${against}`] }),
  remedies: Object.fromEntries(remedies.map(({ label: _label, ...remedy }, i) => [`remedy-${i + 1}`, remedy])) as Named<Data>,
})
export type Beside = { readonly says: string; readonly before: string; readonly after: string; readonly is: 'better' | 'worse' | 'the same' }
/** Before and after beside each other; less is better in all of them. `one`: against one outage alone, whose sums say nothing of others. */
export const besideEachOther = ({ before, after }: Compared, one: boolean): readonly Beside[] => {
  const row = (says: string, of: (sums: Sums) => number, words = (x: number): string => x.toLocaleString('en-GB')): Beside => {
    const x = of(before), y = of(after)
    return { says, before: words(x), after: words(y), is: y < x ? 'better' : y > x ? 'worse' : 'the same' }
  }
  return [
    row('Lines overloaded now', sums => sums['overloaded now']), row('Loaded most now', sums => sums['loaded most now']?.loading ?? 0, percent),
    ...(one ? [row('Lines overloaded after the outage', sums => sums.overloads)] : [row('Outages that overload a line', sums => sums['with overloads']), row('Overloads over all outages', sums => sums.overloads), row('Outages that split the grid', sums => sums['that split the grid'])]),
  ]
}
