// The options of a schedule as components: what one is told as, what stands in the tasks while it is shown, and how two differ.
import type { Data, Named, Read, Use, Variables } from '@leitbild/scenario'
import { hoursBetween } from './hours.ts'
import type { Said } from './inputs.ts'
import type { Inputs, Option, Row } from './solver.ts'

/** What of an option only the engine reads: what the solver holds of it, and the schedule it was worked out from. */
export type Whole = { readonly key: string; readonly held: Named<Data>; readonly inputs: Inputs }
/** A task in an option, by its full name, with hours as they are said. */
export type Told = { readonly task: string; readonly starts: string; readonly finishes: string; readonly by: readonly string[]; readonly spare: number
  /** By how much it is finished after the hour it aims at. */
  readonly 'hours late'?: number
  readonly hours: readonly { readonly by: string; readonly from: string; readonly to: string; readonly bought: boolean }[] }

const byHour = (a: { readonly starts: string }, b: { readonly starts: string }): number => Date.parse(a.starts) - Date.parse(b.starts)
const lastOf = (rows: readonly { readonly finishes: string }[]): string | undefined => rows.map(row => row.finishes).sort((a, b) => Date.parse(b) - Date.parse(a))[0]
export const toldOf = ({ inputs, nameOf, say }: Said, rows: readonly Row[]): readonly Told[] => {
  const aims = new Map(inputs.jobs.map(job => [job.key, job.target?.finishBy]))
  return [...rows].sort(byHour).map(row => {
    const aim = aims.get(row.task), late = aim === undefined ? 0 : hoursBetween(aim, row.finishes)
    return { task: nameOf(row.task), starts: say(row.starts), finishes: say(row.finishes), by: row.by.map(nameOf), spare: row.spare, ...(late > 0 ? { 'hours late': late } : {}),
      hours: row.hours.map(one => ({ by: nameOf(one.by), from: say(one.from), to: say(one.to), bought: one.bought })) }
  })
}

export const optionsIn = (read: Read): readonly string[] => read.moves.filter(name => read.component(name)!.ofs.includes('planning/option'))
export const wholeOf = (read: Read, option: string): Whole => {
  const whole = read.component(option)!.variables.whole
  if (whole === undefined || whole === null) throw new Error(`${option} was not worked out here`)
  return whole as unknown as Whole
}
export const tasksOf = (read: Read, option: string): readonly Told[] => ((read.component(option)!.variables.tasks as unknown as { readonly list?: readonly Told[] } | null)?.list ?? [])

/** What an option was requested with: by a `planning/try`, or by hand, and for how many seconds was looked. */
export type Wanted = { readonly answers?: string; readonly 'requested with'?: Named<Data>; readonly 'looked for'?: number }
export const wantedOf = (read: Read, option: string): Wanted =>
  Object.fromEntries(['answers', 'requested with', 'looked for'].flatMap(name => { const is = read.component(option)!.variables[name] ?? null; return is === null ? [] : [[name, is]] }))
export const useOf = (said: Said, option: Option, recommended: boolean, wanted: Wanted): Use => {
  const tasks = toldOf(said, option.rows), finishes = lastOf(tasks), whole: Whole = { key: option.key, held: option.held, inputs: said.inputs }
  return { of: 'planning/option', variables: {
    label: option.label, is: option.is, recommended, says: option.says, notes: option.notes, buys: option.buys.map(said.nameOf), tasks: { list: tasks as unknown as Data },
    ...(tasks.length === 0 ? {} : { starts: tasks[0]!.starts, finishes: finishes!, cost: option.cost }), whole: whole as unknown as Data, ...wanted,
  } }
}

/** An option in one sentence more than the solver says: when it is finished and what it costs beside the schedule. */
export const inShort = ({ inputs, nameOf, say }: Said, { rows, cost, buys }: Option): string => {
  const finishes = lastOf(rows)
  return finishes === undefined ? '' : ` Finished ${say(finishes)}, ${cost} ${inputs.settings.currency} beside the schedule${buys.length === 0 ? '' : `, with ${buys.map(nameOf).join(' and ')}`}.`
}

/** What stands in the tasks and the items while these are shown. With none, nothing stands there. */
export const shownIn = (read: Read, rows: readonly Told[]): Variables => {
  const by = new Map(rows.map(row => [row.task, row])), out = new Map<string, string[]>(), back = new Map<string, string[]>(), into: { [name: string]: Named<Data> } = {}
  for (const name of read.moves) {
    const one = read.component(name)!
    if (!one.ofs.includes('planning/task')) continue
    const row = by.get(name)
    into[name] = { starts: row?.starts ?? null, finishes: row?.finishes ?? null, by: row?.by ?? [], spare: row?.spare ?? null, 'hours late': row?.['hours late'] ?? null }
    if (row !== undefined) for (const item of one.parameters.on as readonly string[]) {
      if (one.parameters.does === 'takes out') out.set(item, [...(out.get(item) ?? []), row.starts])
      if (one.parameters.does === 'tests and puts back') back.set(item, [...(back.get(item) ?? []), row.finishes])
    }
  }
  const first = (all: readonly string[] | undefined): string | null => (all === undefined ? null : [...all].sort((a, b) => Date.parse(a) - Date.parse(b))[0]!)
  for (const name of read.moves) if (read.component(name)!.ofs.includes('planning/item')) into[name] = { 'out from': first(out.get(name)), 'back at': lastOf((back.get(name) ?? []).map(finishes => ({ finishes }))) ?? null }
  return into
}

/** How these tasks lie otherwise than those: each that starts or finishes at another hour, or that only one of them has. */
export const otherwise = (these: readonly Told[], those: readonly Told[]): Named<Data> => {
  const was = new Map(those.map(row => [row.task, row])), is = new Set(these.map(row => row.task)), a = lastOf(these), b = lastOf(those)
  return {
    ...(a === undefined ? {} : { finishes: a }), ...(a === undefined || b === undefined ? {} : { 'hours later': hoursBetween(b, a) }),
    tasks: [
      ...these.flatMap((row): Data[] => {
        const old = was.get(row.task)
        if (old === undefined) return [{ task: row.task, starts: row.starts, finishes: row.finishes }]
        return old.starts === row.starts && old.finishes === row.finishes && old.by.join() === row.by.join() ? [] : [{ task: row.task, starts: row.starts, finishes: row.finishes, by: row.by, 'hours later': hoursBetween(old.starts, row.starts) }]
      }),
      ...those.filter(row => !is.has(row.task)).map((row): Data => ({ task: row.task, 'is not in it': true })),
    ],
  }
}
