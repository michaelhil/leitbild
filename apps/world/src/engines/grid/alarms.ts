// The alarms of a grid, each a component in its list as long as the law holds a record of it: it comes when the law raises it, and goes
// once its cause is gone, somebody has seen it, and the law has let it go. What an alarm and a list say is the shared form (../alarms.ts).
// Also what is told as news, and since when the lowest frequency is counted.
import type { Data, Named, Read, Use } from '@leitbild/scenario'
import type { GridAlarmRecord } from '../../plugins/electric-grid/runtime/alarms.ts'
import { ALARM, tellAlarms } from '../alarms.ts'
import type { Grid } from './law.ts'
import { nameOf } from './names.ts'
import { fine, type Parts } from './variables.ts'

export const LIST = 'alarms'
const PRIORITY = { 1: 'alarm', 2: 'warning', 3: 'caution' } as const
/** An alarm's name in the list, of what it is of and what is wrong with it: "osm-1-tripped". One part of a name holds 64 signs. */
export const alarmName = ({ assetId, condition }: Pick<GridAlarmRecord, 'assetId' | 'condition'>): string =>
  `${nameOf(assetId.replace(/^island:/, ''))}-${condition.replace(/^loading-/, '').replace('-frequency-', '-')}`
/** The second a date of the law stands for, counted as the session counts. */
export type SecondOf = (date: string) => number

/** The law says in one sentence what is so and, after a semicolon, what to do about it. */
const saidOf = (message: string): { readonly why: string; readonly then: string } => {
  const [why = '', ...rest] = message.split('; '), then = rest.join('; ')
  return { why: `${why}.`, then: then === '' ? '' : `${then[0]!.toUpperCase()}${then.slice(1)}.` }
}
/** What whoever was not looking is told: that something tripped, split off, lost its power or was shed. That a line is loaded high is an alarm, and no news. */
const isNews = (condition: string): boolean => /^(tripped|formed|de-energised|unserved-load|lfdd-.*-operated|exchange-voided)$/.test(condition)

export type AlarmsTold = {
  /** The list, and the alarms that the session has, by their names in the grid. */
  readonly variables: ReadonlyMap<string, Named<Data>>
  readonly comes: ReadonlyMap<string, Use>; readonly goes: readonly string[]; readonly news: readonly string[]
}
/** `has`: what the session has of each component. `from`: the role from which what is acknowledged only now was acknowledged. */
export const alarmsTold = (grid: Grid, { nameById, said }: Parts, read: Read, has: ReadonlyMap<string, Named<Data>>, secondOf: SecondOf, from?: string): AlarmsTold => {
  const variables = new Map<string, Named<Data>>(), comes = new Map<string, Use>(), news: string[] = [], all = new Map<string, { readonly priority: string; readonly is: Named<Data> }>()
  for (const record of grid.alarms.records.values()) {
    const name = `${LIST}/${alarmName(record)}`, had = has.get(name), since = secondOf(record.raisedAt), isRaised = had?.since !== since, { acknowledged } = record, { why, then } = saidOf(said(record.message))
    const is: Named<Data> = {
      standing: record.active, acknowledged, why: isRaised ? why : had!.why!, since, 'gone at': record.clearedAt === null ? null : secondOf(record.clearedAt), times: record.occurrences,
      'acknowledged from': !acknowledged ? null : had?.acknowledged === true && !isRaised ? had['acknowledged from'] ?? null : from ?? null,
      'shelved until': record.shelvedUntil === null ? null : secondOf(record.shelvedUntil),
    }
    if (isRaised && isNews(record.condition)) news.push(why)
    const about = nameById.get(record.assetId), priority = PRIORITY[record.priority]
    all.set(name, { priority, is })
    if (had !== undefined) variables.set(name, is)
    else comes.set(name, {
      of: 'grid/alarm', variables: Object.fromEntries(Object.entries(is).filter(([, x]) => x !== null)),
      parameters: { label: about === undefined ? record.title : `${record.title}: ${grid.definition.index.assetById.get(record.assetId)?.definition.label ?? about}`, priority, about: `../${about ?? 'islands'}`, ...(then === '' ? {} : { then }) },
    })
  }
  // The list says of them what every list of alarms says.
  const list = `${read.engine}/${LIST}`, here = read.component(list)!, names = new Map([...all].map(([name, one]) => [`${read.engine}/${name}`, one]))
  const asIs: Read = { ...read, moves: [list, ...names.keys()], component: name => {
    const one = names.get(name)
    return name === list ? { ...here, contains: [...names.keys()] } : one && { ...here, ofs: [ALARM], contains: [], parameters: { priority: one.priority }, variables: one.is }
  } }
  variables.set(LIST, tellAlarms(asIs, 0, {})[list]!)
  return { variables, comes, goes: [...has.keys()].filter(name => name.startsWith(`${LIST}/`) && !all.has(name)), news }
}

/** The lowest frequency of the largest island since power was last lost, with when; none is set before that. */
export type Low = { readonly 'lost-at': number | null; readonly 'lowest-since-loss': number | null; readonly 'lowest-at': number | null }
/** Power is lost where a unit or a link trips, or a part of the grid splits off. */
const isLoss = ({ scope, condition }: GridAlarmRecord): boolean => condition === 'formed' || (condition === 'tripped' && scope !== 'branch')
export const lowAfter = (grid: Grid, low: Low, now: number, secondOf: SecondOf): Low => {
  let lost = low['lost-at']
  for (const record of grid.alarms.records.values()) if (isLoss(record)) { const at = secondOf(record.raisedAt); if (lost === null || at > lost) lost = at }
  if (lost === null || grid.projection.frequencyHz === null) return low
  const is = fine(grid.projection.frequencyHz)
  return lost !== low['lost-at'] || is < (low['lowest-since-loss'] ?? Infinity) ? { 'lost-at': lost, 'lowest-since-loss': is, 'lowest-at': now } : low
}
