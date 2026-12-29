// What an AI at a desk asks in one request in place of many looks: how things stand, how it went so far, and where a unit could go. Each is
// put together of what the components say already, in the words of the desk; nothing is changed by it.
import type { Data, Definition, Read, Refusal } from '@leitbild/scenario'
import { no } from './orders.ts'
import { outcomeInWords, outcomesOf } from './outcomes.ts'
import { idOf, type Run } from './run.ts'
import { type Call, callsIn, carriesOf, countsOf, doesOf, inMinutes, isFree, labelOf, saidByDispatch, type Unit, unitsIn, waitOf } from './seen.ts'
import { sitesIn } from './deliver.ts'
import { isCallFor } from './setup.ts'
import { stopsTold } from './told.ts'

type Tells = { readonly tells: Data; readonly told: string }
/** The units and the calls as a desk that sees all of them has them. */
const deskOf = (read: Read) => {
  const names = [read.engine, ...read.moves], definitions = new Map<string, Definition>()
  const all = new Map(names.map(name => {
    const { of, parameters, variables, actions, contains } = read.component(name)!
    definitions.set(of, { form: 'definition/1', name: of, means: '', actions: Object.fromEntries(actions.map(action => [action, { means: '' }])) })
    return [name, { name, of, parameters, variables, contains }]
  }))
  const seen = { all, definitions } as unknown as Parameters<typeof unitsIn>[0], said = saidByDispatch(seen)
  return { seen, said, units: unitsIn(seen), calls: callsIn(seen, said), time: read.computedTo }
}
const callIn = (call: Call, time: number): { readonly [name: string]: Data } => {
  const { late, seconds, says } = waitOf(call, time)
  return { name: call.name, label: call.label, priority: call.priority, does: call.is.does ?? null, seconds: Math.round(seconds), ...(call.target === undefined ? {} : { target: call.target }), late, says }
}
/** How things stand: the open calls, the most urgent first, the units that can be sent, and the sites. */
const situation = (read: Read): Tells => {
  const { said, units, calls, time, seen } = deskOf(read), open = calls.filter(({ is }) => is.does !== 'closed'), sites = sitesIn(units)
  const unitTold = (unit: Unit): Data => {
    const { is } = unit, carries = carriesOf(unit, said)
    return { name: unit.name, label: unit.label, does: doesOf(unit, said), free: isFree(unit), ...(typeof is.call === 'string' ? { call: is.call, for: labelOf(seen, is.call) } : {}), ...(typeof is['arrives at'] === 'number' ? { 'there in': Math.round(is['arrives at'] - time) } : {}), ...(typeof is['free at'] === 'number' ? { 'free in': Math.round(is['free at'] - time) } : {}), ...(carries === '' ? {} : { carries }) }
  }
  return {
    tells: {
      calls: open.map(call => ({ ...callIn(call, time), there: call.is.there ?? [], 'on the way': call.is['on the way'] ?? [], ...(call.is.needs == null ? {} : { needs: call.is.needs }), ...(call.is['would send'] == null ? {} : { 'would send': call.is['would send'] }) })),
      units: units.filter(({ moves }) => moves).map(unitTold), sites: sites.map(({ name, label, is }) => ({ name, label, 'takes in': is['takes in'] !== false })),
    },
    told: `${countsOf(calls, units, said, time)}.`,
  }
}
const outcomes = (read: Read): Tells => {
  const { calls, time } = deskOf(read), { each, all } = outcomesOf(calls, time)
  return { tells: { calls: calls.map(call => callIn(call, time)), each: each.map(one => ({ ...one })), all: { ...all } }, told: `${outcomeInWords(all)}.` }
}
/** What the dispatch itself is asked. */
export const summed = (action: string, read: Read): Tells | Refusal => (action === 'situation' ? situation(read) : action === 'outcomes' ? outcomes(read) : no(`This engine does not carry out "${action}".`))

type Offered = { readonly name: string; readonly seconds?: number; readonly why?: string }
type Advice = { readonly units: readonly Offered[]; readonly others: readonly Offered[]; readonly not: readonly Offered[] }
/** The open calls of its side that are for its group, as places for one unit, the most urgent first: whether it would be sent there, would serve too or would not, as "would send" of
 *  each call has it. That says only what free units would do, so of one that is busy neither is told. */
export const optionsOf = (component: string, read: Read, run: Run): Tells | Refusal => {
  const { calls, units, said, time } = deskOf(read), unit = units.find(({ name }) => name === component), { law } = run, side = law.units.get(component)?.side
  if (unit === undefined || !unit.moves) return no(`${component} goes nowhere.`, 'Ask it of a unit that can be sent.')
  const own = calls.filter(({ name, is }) => is.does !== 'closed' && law.tasks.get(idOf(run, name))?.side === side && isCallFor(read, name, component)), free = isFree(unit)
  const options = own.map(call => {
    const { units: first = [], others = [], not = [] } = (call.is['would send'] ?? {}) as unknown as Partial<Advice>, find = (list: readonly Offered[]) => list.find(({ name }) => name === component)
    const sent = find(first), serves = sent ?? find(others), refused = find(not), found = serves ?? refused
    return { ...callIn(call, time), ...(found === undefined ? {} : { serves: serves !== undefined, suggested: sent !== undefined }), ...(found?.seconds === undefined ? {} : { 'there in': found.seconds }), ...(found?.why === undefined ? {} : { why: found.why }) }
  })
  const best = own.filter((_, at) => { const one = options[at]!; return 'suggested' in one && one.suggested })
  return {
    tells: { does: doesOf(unit, said), free, ...(typeof unit.is.call === 'string' ? { call: unit.is.call } : {}), ...(typeof unit.is['free at'] === 'number' ? { 'free in': Math.round(unit.is['free at'] - time) } : {}), calls: options },
    told: !free ? `${unit.label} is not free: ${doesOf(unit, said)}.` : best.length === 0 ? `${unit.label} is free, and is suggested for no call now.` : `${unit.label} is suggested for ${best.map(({ label }) => label).join(', ')}.`,
  }
}

/** What an order that is only tried comes to, a sentence for each unit: "A4 would be at Tistedal fall in 6 min, then at Halden clinic in 21 min". */
export const wouldGo = (run: Run, was: Run, units: readonly string[]): readonly string[] => units.flatMap(name => {
  const unit = run.law.units.get(name)!, now = run.law.timeMs / 1_000, dropped = was.law.units.get(name)?.taskId, call = dropped === undefined || unit.orders.some(({ target }) => 'taskId' in target && target.taskId === dropped) ? undefined : run.law.tasks.get(dropped)
  const at = stopsTold(run, unit).map(({ to, 'arrives at': arrives }) => `at ${to}${arrives === undefined ? ', at a time that cannot be told yet' : ` in ${inMinutes(arrives - now)}`}`)
  return [...(at.length === 0 ? [] : [`${unit.label} would be ${at.join(', then ')}`]), ...(call === undefined ? [] : [`${unit.label} would leave ${call.label}`])]
})
