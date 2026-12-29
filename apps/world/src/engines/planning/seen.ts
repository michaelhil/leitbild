// What the panel of a schedule reads of the components a role sees: the tasks of the option that is shown, in a line for each crew or
// for each item, the options and the goals. No page and no session in it, and nothing is worked out but where it stands.
import { type Data, type Named, fullName, isIn as liesIn, scenarioOf } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import type { PanelGiven } from '../../views/panel.ts'
import { sayer as exactly } from './hours.ts'
import { type Axis, type Frame, type Span, axisOf, inHours, isIn, onLines, sayer, spanOf } from './chart.ts'

export type Seen = Pick<PanelGiven, 'all' | 'definitions'>
type Hours = { readonly from: string; readonly to: string }
type Told = { readonly task: string; readonly starts: string; readonly finishes: string; readonly by: readonly string[]; readonly spare: number; readonly 'hours late'?: number; readonly hours: readonly (Hours & { readonly by: string; readonly bought: boolean })[] }

const listIn = <T>(data: unknown): readonly T[] => (data as { readonly list?: readonly T[] } | null | undefined)?.list ?? []
export const labelOf = ({ all }: Pick<Seen, 'all'>, name: string): string => String(all.get(name)?.parameters?.label ?? name.slice(name.lastIndexOf('/') + 1))
/** Full names of what a component names. */
const named = (held: Held, names: unknown): readonly string[] => (Array.isArray(names) ? names : [names]).flatMap(name => (typeof name === 'string' ? fullName(scenarioOf(held.name) ?? '/', name) ?? [] : []))

/** What a schedule contains, by sort: a component is of the sort whose data it has. */
const sortsIn = ({ all, definitions }: Seen, schedule: string) => {
  const inside = [...all.values()].filter(held => held.name !== schedule && liesIn(held.name, schedule)), having = (what: 'parameters' | 'variables', name: string): readonly Held[] => inside.filter(held => definitions.get(held.of ?? '')?.[what]?.[name] !== undefined)
  return {
    tasks: having('variables', 'spare'), items: having('variables', 'out from'), crews: having('variables', 'at work'), options: having('variables', 'still holds'), goals: having('parameters', 'near enough'),
    due: having('parameters', 'by').filter(held => typeof held.parameters?.task === 'string'), left: having('parameters', 'items'), links: having('parameters', 'waits for'),
  }
}

export type Bar = Span & { readonly task: string; readonly line: number; readonly label: string; readonly does: string; readonly late: boolean; readonly bought: boolean; readonly fixed: boolean; readonly told: string }
export type Lane = { readonly name: string; readonly label: string
  /** `item`: the head of the rows below it. `task`: one task, under its item. */
  readonly sort: 'crew' | 'item' | 'task'
  /** What an item is in the same session. */
  readonly component?: string; readonly note: string; readonly lines: number; readonly bars: readonly Bar[]
  /** Hours at which nobody is at work there, or for which the item is out. */
  readonly away: readonly Span[]; readonly out: readonly (Span & { readonly told: string })[] }
export type Mark = { readonly left: number; readonly label: string; readonly must: boolean }
export type Chart = { readonly axis: Axis; readonly now: number | undefined; readonly lanes: readonly Lane[]; readonly marks: readonly Mark[]; readonly late: readonly string[] }

/** The picture of the option that is shown. Undefined: none is shown, or it has no task. */
export const chartOf = (seen: Seen, schedule: Held, by: 'crew' | 'item', nowMs: number | undefined): Chart | undefined => {
  const { tasks, items, crews, due, left } = sortsIn(seen, schedule.name), p = schedule.parameters ?? {}, zone = String(p['time zone']), say = sayer(zone)
  const rows = listIn<Told>(seen.all.get(String(schedule.variables?.shown))?.variables?.tasks)
  if (rows.length === 0) return undefined
  const starts = rows.map(row => Date.parse(row.starts)), ends = rows.map(row => Date.parse(row.finishes))
  const frame: Frame = { from: Math.min(Date.parse(String(p.from)), ...starts), to: Math.max(Date.parse(String(p.to)), ...ends) }
  const taskOf = new Map(tasks.map(held => [held.name, held]))
  const barOf = (row: Told, start: number, end: number, bought: boolean) => {
    const own = taskOf.get(row.task)?.parameters ?? {}, label = labelOf(seen, row.task), late = row['hours late']
    return { start, end, task: row.task, label, does: String(own.does ?? 'work'), late: late !== undefined, bought, fixed: typeof own['fixed at'] === 'string',
      told: `${label}: ${say(row.starts)} to ${say(row.finishes)}${row.by.length === 0 ? '' : `, ${row.by.map(name => labelOf(seen, name)).join(' and ')}`}${bought ? ', hours that are bought' : ''}${late === undefined ? '' : `, ${inHours(late)} late`}` }
  }
  const lane = (name: string, label: string, note: string, bars: readonly ReturnType<typeof barOf>[], more: Partial<Pick<Lane, 'sort' | 'component' | 'away' | 'out'>> = {}): Lane => {
    const placed = onLines(bars)
    return { name, label, note, sort: 'crew', lines: placed.lines, bars: placed.bars.map(({ start, end, ...bar }) => ({ ...bar, ...spanOf(frame, start, end) })), away: [], out: [], ...more }
  }
  const whole = (row: Told) => barOf(row, Date.parse(row.starts), Date.parse(row.finishes), false)
  /** What is between the hours at work. */
  const awayOf = (held: Held): readonly Span[] => {
    if (held.variables?.['at work'] === undefined || held.variables['at work'] === null) return []
    const gaps: Span[] = []
    let from = frame.from
    for (const one of listIn<Hours>(held.variables['at work'])) { if (Date.parse(one.from) > from) gaps.push(spanOf(frame, from, Date.parse(one.from))); from = Math.max(from, Date.parse(one.to)) }
    return from < frame.to ? [...gaps, spanOf(frame, from, frame.to)] : gaps
  }
  const kept = new Set(left.flatMap(held => named(held, held.parameters?.items)))
  const lanesByCrew = (): readonly Lane[] => {
    const nobody = rows.filter(row => row.hours.length === 0)
    return [...crews.map(held => {
      const count = Number(held.parameters?.count ?? 1), hours = rows.flatMap(row => row.hours.filter(one => one.by === held.name).map(one => barOf(row, Date.parse(one.from), Date.parse(one.to), one.bought)))
      return lane(held.name, labelOf(seen, held.name), `${count === 1 ? 'one task' : `${count} tasks`} at a time${hours.length === 0 ? '; nothing to do' : ''}`, hours, { away: awayOf(held) })
    }), ...(nobody.length === 0 ? [] : [lane('', 'Needs nobody', '', nobody.map(whole))])]
  }
  const lanesByItem = (): readonly Lane[] => {
    const on = new Map(tasks.map(held => [held.name, named(held, held.parameters?.on)])), count = (row: Told): number => (on.get(row.task) ?? []).length
    /** A row for each task; whatever is on several items, or on none, stands once and by itself. */
    const under = (rows: readonly Told[]): readonly Lane[] => rows.map(row => lane(row.task, labelOf(seen, row.task), `${say(row.starts)} to ${say(row.finishes)}`, [whole(row)], { sort: 'task' }))
    const apart = (name: string, label: string, rows: readonly Told[]): readonly Lane[] => (rows.length === 0 ? [] : [lane(name, label, '', [], { sort: 'item' }), ...under(rows)])
    return [...items.flatMap(held => {
      const out = held.variables?.['out from'], back = held.variables?.['back at'], label = labelOf(seen, held.name), component = named(held, held.parameters?.component)[0]
      return [lane(held.name, label, kept.has(held.name) ? 'left in service' : typeof out === 'string' && typeof back === 'string' ? `out from ${say(out)} to ${say(back)}` : '', [], { sort: 'item', ...(component === undefined ? {} : { component }),
        ...(typeof out === 'string' ? { out: [{ ...spanOf(frame, Date.parse(out), typeof back === 'string' ? Date.parse(back) : frame.to), told: `${label} is out of service` }] } : {}) }),
      ...under(rows.filter(row => count(row) === 1 && on.get(row.task)![0] === held.name))]
    }), ...apart('several', 'On several items', rows.filter(row => count(row) > 1)), ...apart('none', 'On no item', rows.filter(row => count(row) === 0))]
  }
  const marks = [
    ...tasks.flatMap(held => (typeof held.parameters?.['aims at'] === 'string' ? [{ at: Date.parse(held.parameters['aims at']), label: `${labelOf(seen, held.name)} aims at ${say(held.parameters['aims at'])}`, must: false }] : [])),
    ...due.map(held => ({ at: Date.parse(String(held.parameters?.by)), label: `${named(held, held.parameters?.task).map(name => labelOf(seen, name)).join()} must be finished by ${say(String(held.parameters?.by))}`, must: true })),
  ].filter(({ at }) => isIn(frame, at)).map(({ at, ...mark }) => ({ ...mark, left: spanOf(frame, at, at).left }))
  return {
    axis: axisOf(frame, zone), now: nowMs !== undefined && isIn(frame, nowMs) ? spanOf(frame, nowMs, nowMs).left : undefined, marks, lanes: by === 'crew' ? lanesByCrew() : lanesByItem(),
    late: rows.flatMap(row => (row['hours late'] === undefined ? [] : [`${labelOf(seen, row.task)} is ${inHours(row['hours late'])} late.`])),
  }
}

/** One task of the option that is shown, with what it waits for. */
export type Picked = { readonly name: string; readonly label: string; readonly hours: string; readonly by: string; readonly spare: string; readonly late: string | undefined; readonly after: readonly { readonly name: string; readonly label: string }[] }
export const pickedIn = (seen: Seen, schedule: Held, task: string | undefined): Picked | undefined => {
  const held = task === undefined ? undefined : seen.all.get(task), row = listIn<Told>(seen.all.get(String(schedule.variables?.shown))?.variables?.tasks).find(one => one.task === task)
  if (held === undefined || row === undefined) return undefined
  const say = sayer(String(schedule.parameters?.['time zone'])), after = [...named(held, held.parameters?.after), ...sortsIn(seen, schedule.name).links.filter(link => named(link, link.parameters?.to).includes(held.name)).flatMap(link => named(link, link.parameters?.from))]
  return { name: held.name, label: labelOf(seen, held.name), hours: `${say(row.starts)} to ${say(row.finishes)}`, by: row.by.map(name => labelOf(seen, name)).join(', ') || 'nobody', spare: inHours(row.spare),
    late: row['hours late'] === undefined ? undefined : inHours(row['hours late']), after: [...new Set(after)].map(name => ({ name, label: labelOf(seen, name) })) }
}

export type OptionSeen = { readonly name: string; readonly label: string; readonly is: string; readonly recommended: boolean; readonly shown: boolean; readonly old: boolean; readonly finishes: string; readonly cost: string; readonly buys: string; readonly says: string; readonly notes: readonly string[]
  /** Each task that is finished after the hour it aims at. */
  readonly late: readonly string[]
  /** How long was looked for it, in words: it is the best that was found in that time. */
  readonly best: string | undefined
  /** What it was requested with beside the schedule. */
  readonly requested: Named<Data> | undefined; readonly heldAs: string | undefined; readonly heldNote: string | undefined }
export const optionsOf = (seen: Seen, schedule: Held): readonly OptionSeen[] => {
  const say = sayer(String(schedule.parameters?.['time zone'])), currency = String(schedule.parameters?.currency), text = (x: Data | undefined): string | undefined => (typeof x === 'string' ? x : undefined)
  return sortsIn(seen, schedule.name).options.map(({ name, variables: is = {} }: { readonly name: string; readonly variables?: Named<Data> }) => ({
    name, label: text(is.label) ?? labelOf(seen, name), is: String(is.is), recommended: is.recommended === true, shown: schedule.variables?.shown === name, old: is['still holds'] === false,
    finishes: typeof is.finishes === 'string' ? say(is.finishes) : '–', cost: typeof is.cost === 'number' ? `${is.cost.toLocaleString('en-GB')} ${currency}` : '–', buys: (is.buys as readonly string[] | undefined ?? []).map(one => labelOf(seen, one)).join(', ') || 'nothing',
    says: String(is.says ?? ''), notes: (is.notes as readonly string[] | undefined) ?? [], late: listIn<Told>(is.tasks).flatMap(row => (row['hours late'] === undefined ? [] : [`${labelOf(seen, row.task)} is ${inHours(row['hours late'])} late.`])),
    best: is.is === 'fits' && typeof is['looked for'] === 'number' ? 'The best that was found in the time allowed.' : undefined, requested: (is['requested with'] ?? undefined) as Named<Data> | undefined, heldAs: text(is['held as']), heldNote: text(is['held note']),
  }))
}

/** The tasks one can try something with, in the order in which they start: how long each lasts, and the hour to try with it, as a clock there shows it. */
export type ToTry = { readonly name: string; readonly label: string; readonly lasts: number; readonly by: string; readonly aims: boolean }
export const toTryIn = (seen: Seen, schedule: Held): readonly ToTry[] => {
  const exact = exactly(String(schedule.parameters?.['time zone']))
  return listIn<Told>(seen.all.get(String(schedule.variables?.shown))?.variables?.tasks).flatMap(row => {
    const own = seen.all.get(row.task)?.parameters
    if (own === undefined) return []
    const aim = own['aims at']
    return [{ name: row.task, label: labelOf(seen, row.task), lasts: Number(own.lasts), by: exact(new Date(typeof aim === 'string' ? aim : row.finishes).toISOString()).slice(0, 16), aims: typeof aim === 'string' }]
  })
}
/** What becomes of an option when a task lasts otherwise, in sentences, from what `try` tells. */
export const becomesOf = (seen: Seen, schedule: Held, tells: unknown): readonly string[] => {
  const say = sayer(String(schedule.parameters?.['time zone']))
  const { finishes, breaks = [], tasks = [], 'hours later': later = 0 } = tells as { readonly finishes?: string; readonly breaks?: readonly string[]; readonly 'hours later'?: number; readonly tasks?: readonly { readonly task: string; readonly starts?: string; readonly finishes?: string }[] }
  return [
    ...(finishes === undefined ? [] : [`Finished ${say(finishes)}, ${later === 0 ? 'at the same hour as before' : `${inHours(Math.abs(later))} ${later > 0 ? 'later' : 'earlier'}`}.`]), ...(breaks.length === 0 ? ['Every rule is still kept.'] : breaks),
    ...tasks.map(one => `${labelOf(seen, one.task)}: ${one.starts === undefined || one.finishes === undefined ? 'it is not in it any more' : `now ${say(one.starts)} to ${say(one.finishes)}`}.`),
  ]
}
/** Whether the panel has it worked out by itself: the schedule says so, it was never worked out, and nothing stands in the way. */
export const beginsBy = ({ variables = {}, name }: Held, begins: unknown, may: (component: string, action: string) => boolean): boolean =>
  begins === true && variables.ready === true && (variables['worked out at'] ?? null) === null && may(name, 'work out')
/** A sentence with the tasks it names, so that each can be pressed. */
export type Part = { readonly says: string; readonly task?: string }
export const partsOf = (seen: Seen, schedule: Held, sentence: string): readonly Part[] => {
  const named = new Map(sortsIn(seen, schedule.name).tasks.map(({ name }) => [labelOf(seen, name), name])), parts: Part[] = []
  if (named.size === 0) return [{ says: sentence }]
  // The longest first: the name of one task may lie in that of another.
  const any = [...named.keys()].sort((a, b) => b.length - a.length).map(label => label.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')).join('|')
  let from = 0
  for (const found of sentence.matchAll(new RegExp(`(?<![\\p{L}\\d])(?:${any})(?![\\p{L}\\d])`, 'gu'))) {
    if (found.index > from) parts.push({ says: sentence.slice(from, found.index) })
    parts.push({ says: found[0], task: named.get(found[0])! })
    from = found.index + found[0].length
  }
  return from < sentence.length ? [...parts, { says: sentence.slice(from) }] : parts
}

const LEAST: Named<string> = { late: 'least late', cost: 'least cost', finish: 'finished first', 'hours out': 'fewest hours out', 'longest out': 'a group out for the shortest time' }
/** What makes one option better than another, the first goal first. */
export const goalsIn = (seen: Seen, schedule: Held): readonly string[] =>
  [...sortsIn(seen, schedule.name).goals].sort((a, b) => Number(a.parameters?.number) - Number(b.parameters?.number)).map(held => LEAST[String(held.parameters?.least)] ?? String(held.parameters?.least))
