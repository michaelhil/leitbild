// What the panels of the dispatch read of the components a role sees. No page and no session in it.
import type { Data, Named } from '@leitbild/scenario'
import type { PanelGiven } from '../../views/panel.ts'

type Seen = Pick<PanelGiven, 'all' | 'definitions'>
export type Found = { readonly name: string; readonly label: string; readonly is: Named<Data> }
export type Unit = Found & { readonly moves: boolean }
export type Call = Found & { readonly rank: number; readonly priority: string }

export const listIn = <T>(data: unknown): readonly T[] => (data as { readonly list?: readonly T[] } | null | undefined)?.list ?? []
export const lastOf = (name: string): string => name.slice(name.lastIndexOf('/') + 1)
const isNamed = (x: unknown): x is Named<Data> => typeof x === 'object' && x !== null && !Array.isArray(x)

/** The components that offer an action, with what they say: a unit offers "recall", a call "suggest". */
const offering = ({ all, definitions }: Seen, action: string): readonly Found[] => [...all.values()].flatMap(held => {
  if (definitions.get(held.of ?? '')?.actions?.[action] === undefined) return []
  const is: Named<Data> = { ...held.parameters, ...held.variables }
  return [{ name: held.name, label: String(is.label ?? lastOf(held.name)), is }]
})
export const labelOf = ({ all }: Seen, name: unknown): string => String(all.get(String(name))?.parameters?.label ?? lastOf(String(name)))

/** What the dispatch says for all: its priorities, its words, the kinds of load and of incident. */
export const saidByDispatch = ({ all }: Seen) => {
  const own = [...all.values()].find(held => held.parameters?.priorities !== undefined)?.parameters ?? {}, words = isNamed(own.words) ? own.words : {}, loads = isNamed(own.loads) ? own.loads : {}
  return {
    priorities: listIn<{ readonly id: string; readonly label: string; readonly code: string }>(own.priorities), kinds: listIn<{ readonly id: string; readonly label: string }>(own['incident-types']), suggests: own['needs-hidden'] !== true && own['scripted-advice'] !== true,
    word: (one: string, other: string): string => String(words[one] ?? other),
    /** "2 acute, 1 urgent". */
    carried: (many: unknown): string => (isNamed(many) ? Object.entries(many).filter(([, count]) => Number(count) > 0).map(([kind, count]) => { const load = loads[kind]; return `${String(count)} ${(isNamed(load) ? String(load.label) : kind).toLowerCase()}` }).join(', ') : ''),
  }
}
export type Said = ReturnType<typeof saidByDispatch>
export const unitsIn = (seen: Seen): readonly Unit[] => offering(seen, 'recall').map(one => ({ ...one, moves: one.is['mobility-mode'] !== undefined })).sort((a, b) => (a.label < b.label ? -1 : 1))
/** The calls, the most urgent first and of those the one that came first. */
export const callsIn = (seen: Seen, { priorities }: Said): readonly Call[] => offering(seen, 'suggest').map(one => {
  const at = priorities.findIndex(({ id }) => id === one.is.priority), rank = at < 0 ? Math.max(0, priorities.length - 1) : at
  return { ...one, rank, priority: priorities[rank]?.code ?? '' }
}).sort((a, b) => a.rank - b.rank || Number(a.is['came in']) - Number(b.is['came in']) || (a.name < b.name ? -1 : 1))

const DOES: Named<string> = { available: 'free', mobilizing: 'turns out', 'en-route': 'on its way', 'on-task': 'at the call', transporting: 'brings its load', 'at-site': 'hands over', returning: 'returns', holding: 'waits', destroyed: 'lost' }
/** What a unit does, in the words of the scenario, or of the unit itself. */
export const doesOf = ({ is }: Unit, { word }: Said): string => {
  const does = String(is.does ?? 'available'), own = isNamed(is.lexicon) ? is.lexicon[does] : undefined
  return is['by hand'] === true ? 'driven by its crew' : is.stopped === true ? 'told to stand' : typeof own === 'string' ? own : word(does, DOES[does] ?? does)
}
/** Busy: an order to it says when. */
export const isBusy = ({ is }: Unit): boolean => typeof is.call === 'string' || listIn(is.plan).length > 0
/** Free, as the engine counts it when it suggests: at no call, with no load, and not lost. One that only goes to a place may be sent elsewhere at once. */
export const isFree = ({ is }: Unit): boolean => typeof is.call !== 'string' && is.does !== 'destroyed' && !(isNamed(is.load) && Object.values(is.load).some(count => Number(count) > 0))
export const inMinutes = (seconds: number): string => (seconds < 90 ? `${Math.max(0, Math.round(seconds))} s` : `${Math.round(seconds / 60)} min`)
