// What every engine that has alarms does with them: it raises them, lets them go, and carries out what is requested of them. An alarm
// is a component of tools/alarm, a list of them one of tools/alarms; the definition of the engine names both under `moves`.
//
//   compute:   variables: { ...own, ...tellAlarms(read, to, { '/unit/alarms/pressure-low': pressure < 12.8 ? `${pressure} MPa` : undefined }) }
//              or, beside the cause, what the engine says of its order: { why: '12.1 MPa', 'came first': false, 'follows from': '/unit/alarms/pump-trip' }
//   carryOut:  return carryOutAlarm(request, read) ?? …the engine's own actions
//
// tools/alarm says an action and no engine carries it out of itself: whichever engine moves the alarm does, by carryOutAlarm.
// When an alarm is raised is the engine's: it owns the cause. So is which one came first and which follows from which: nothing here knows
// a cause, and nothing here concludes from the time that one alarm follows from another.
import type { CarriedOut, Named, Data, Read, Refusal, Requested } from '@leitbild/scenario'

export const ALARM = 'tools/alarm', ALARMS = 'tools/alarms'
/** Why an alarm stands, in words with its numbers, and what its engine says of its order among the others. What is left out changes
 *  nothing; null under `follows from` is that it stands by itself. */
export type Cause = { readonly why: string; readonly 'came first'?: boolean; readonly 'follows from'?: string | null }
/** The cause of each alarm; undefined where it is not there. */
export type Causes = { readonly [alarm: string]: string | Cause | undefined }
type Told = { readonly [name: string]: Named<Data> }
const PRIORITIES = ['notice', 'caution', 'warning', 'alarm', 'emergency']

const isOf = (read: Read, name: string, of: string): boolean => read.component(name)?.ofs.includes(of) === true
const moved = (read: Read, of: string): readonly string[] => read.moves.filter(name => isOf(read, name, of))
/** The names of the alarms the engine moves. */
export const alarmsOf = (read: Read): readonly string[] => moved(read, ALARM)

/** What a list says of the alarms in it, with what of them is told now. */
const listed = (read: Read, told: Told): Told => Object.fromEntries(moved(read, ALARMS).map(list => {
  const all = read.component(list)!.contains.filter(name => isOf(read, name, ALARM)).map(name => ({ name, priority: read.component(name)!.parameters.priority as string, is: { ...read.component(name)!.variables, ...told[name] } }))
  const open = all.filter(({ is }) => is.standing === true || is.acknowledged === false).sort((a, b) => (a.is.since as number) - (b.is.since as number) || (a.name < b.name ? -1 : 1))
  return [list, {
    standing: all.filter(({ is }) => is.standing === true).length, 'not acknowledged': all.filter(({ is }) => is.acknowledged === false).length,
    worst: PRIORITIES[Math.max(-1, ...open.map(({ priority }) => PRIORITIES.indexOf(priority)))] ?? '', first: open[0]?.name ?? null,
  }]
}))

/** What of its order is told anew. An alarm that is raised begins without what was said of it before. One that goes did not come first any
 *  more; which it followed from stays said, so that it is not news when only its cause has gone. */
const orderOf = (had: Named<Data>, cause: Cause | undefined, raised: boolean): Named<Data> => {
  const first = cause === undefined ? (had['came first'] === true ? false : undefined) : cause['came first'] ?? (raised ? null : undefined)
  const from = cause === undefined ? undefined : cause['follows from'] ?? (raised || cause['follows from'] === null ? null : undefined)
  return Object.fromEntries(([['came first', first], ['follows from', from]] as const).filter(([name, x]) => x !== undefined && x !== (had[name] ?? null))) as Named<Data>
}

/** The variables of the alarms and their lists at this time. An alarm that is not named under `causes` is left as it is. */
export const tellAlarms = (read: Read, time: number, causes: Causes): Told => {
  const told: { [name: string]: Named<Data> } = {}
  for (const [name, said] of Object.entries(causes)) {
    const alarm = read.component(name)
    if (alarm === undefined) throw new Error(`there is no alarm ${name}`)
    const { standing, times } = alarm.variables, cause = typeof said === 'string' ? { why: said } : said, stood = standing === true
    if (cause === undefined && !stood) continue
    const now = cause === undefined ? { standing: false, 'gone at': time } : stood ? {} : { standing: true, acknowledged: false, why: cause.why, since: time, 'gone at': null, times: (times as number) + 1, 'acknowledged from': null }
    const all = { ...now, ...orderOf(alarm.variables, cause, !stood) }
    if (Object.keys(all).length > 0) told[name] = all
  }
  return { ...told, ...listed(read, told) }
}

/** Carries out what is requested of an alarm or of a list. Undefined: the request is of neither, and the engine's own. */
export const carryOutAlarm = ({ component, action, from }: Requested, read: Read): CarriedOut | Refusal | undefined => {
  const one = isOf(read, component, ALARM)
  if (!one && !isOf(read, component, ALARMS)) return undefined
  if (action !== (one ? 'acknowledge' : 'acknowledge all')) return { done: false, why: `${action} is not carried out by an alarm` }
  const open = (one ? [component] : read.component(component)!.contains.filter(name => isOf(read, name, ALARM))).filter(name => read.component(name)!.variables.acknowledged === false)
  if (open.length === 0) return { done: false, why: one ? 'it is acknowledged already, or was never raised' : 'none of them asks for attention', instead: 'Look at the variable "acknowledged".' }
  const told = Object.fromEntries(open.map(name => [name, { acknowledged: true, 'acknowledged from': from ?? null }]))
  return { done: true, variables: { ...told, ...listed(read, told) } }
}
