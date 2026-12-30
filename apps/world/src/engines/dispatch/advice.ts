// What a call could be sent, by today's law: the smallest set of free units that serves it, and the units proposed for its kind. It
// only tells. Where the needs of calls are hidden it tells nothing that would say them. The same is worked out for every open call, so
// that a desk reads it and need not ask.
import type { Data, Named, Refusal } from '@leitbild/scenario'
import { proposePackage, recommend } from '../../plugins/fieldwork/recommend.ts'
import { openViewer } from '../../plugins/fieldwork/viewer.ts'
import { isFree } from '../../plugins/fieldwork/engine/rules.ts'
import type { Eta } from '../../plugins/fieldwork/recommendation-schema.ts'
import type { RoutingAdapter } from '../../routing/protocol.ts'
import { no, refusedBy } from './orders.ts'
import { type Advised, idOf, nameOf, type Run, whyOf } from './run.ts'
import { signOf } from './setup.ts'

type Offered = { readonly unitId: string; readonly label: string; readonly eta: Eta }
const offered = (units: readonly Offered[]): Data => units.map(({ unitId, label, eta }) => ({ name: unitId, label, ...(eta.kind === 'unavailable' ? { why: whyOf(eta.reason) } : { seconds: Math.round(eta.seconds), distance: Math.round(eta.distanceM) }) }))

export const suggested = async (run: Run, call: string, action: string, routing: RoutingAdapter): Promise<{ readonly tells: Data; readonly told: string } | Refusal> => {
  const { law } = run, { config } = law.catalog, asked = { state: law, viewer: openViewer, taskId: idOf(run, call), routing }
  try {
    if (action === 'propose') {
      const { units, refusal, type } = await proposePackage(asked)
      return { tells: { units: offered(units), kind: type.label, why: refusal }, told: refusal ?? `For "${type.label}": ${units.map(unit => unit.label).join(', ')}.` }
    }
    if (config.needsHidden === true) return no('In this scenario the desk finds out for itself what a call needs.', 'Ask the questions of the call, or give it a kind and request "propose".')
    if (config.scriptedAdvice === true) return no('In this scenario the advice of a call is written: it comes under "advice".')
    const { proposal, alternatives, whyNot } = await recommend(asked)
    return {
      tells: {
        units: offered(proposal?.units ?? []), covered: proposal?.covers.covered ?? null, needed: proposal?.covers.needed ?? null, 'still needed': proposal?.remainder ?? [],
        instead: alternatives.map(({ need, units }) => ({ need: need.label, units: offered(units) })), not: whyNot.map(({ unitId, label, reasons }) => ({ name: unitId, label, why: reasons.join('; ') })),
      },
      told: proposal === null ? 'No unit is suggested now: it needs none, what it needs is on its way, or none was found that is free and brings it. You may send one all the same.' : `Send ${proposal.units.map(unit => unit.label).join(', ')}: that covers ${proposal.covers.covered} of ${proposal.covers.needed}.`,
    }
  } catch (fault) { return refusedBy((fault as Error).message) }
}

/** What decides what would be sent, but for how far away the units are just now: which are free and what they do then, what each can bring,
 *  which stand, and where each is planned to go. While this is the same nothing is worked out again. */
const unitsSign = ({ law }: Run): string => signOf([...law.units.values()].map(unit => {
  const free = isFree(unit)
  return [unit.id, unit.unitType, unit.values, unit.held === true, free, free ? unit.phase : '', unit.orders.flatMap(({ target }) => ('taskId' in target ? [target.taskId] : []))]
}))
type Told = { readonly units?: readonly Named<Data>[]; readonly instead?: readonly { readonly units: readonly Named<Data>[] }[]; readonly not?: readonly Named<Data>[] }
/** The names and the times, for the variable "would send": shorter than what the actions tell. Why a unit that is busy is not sent changes from
 *  second to second, and its own variables say what it does, so only those are named under "not" that are free and do not serve. */
const briefly = ({ law }: Run, tells: Data, says: string): Data => {
  const { units = [], instead = [], not = [] } = tells as unknown as Told, short = ({ name, seconds, why }: Named<Data>): Data => ({ name: name!, ...(seconds === undefined ? {} : { seconds }), ...(why === undefined ? {} : { why }) })
  const others = new Map(instead.flatMap(one => one.units).map(one => [String(one.name), short(one)]))
  return { says, units: units.map(short), others: [...others.values()], not: not.filter(({ name }) => { const unit = law.units.get(String(name)); return unit !== undefined && isFree(unit) }).map(short) }
}
/** The run with what it would send to each open call: worked out where the call is new, or where it or a unit changed in what decides it. Where
 *  the desk finds out for itself what a call needs, it is what is proposed for the kind the call was given, and nothing before that. */
export const advise = async (run: Run, routing: RoutingAdapter): Promise<Run> => {
  const { law } = run, { config } = law.catalog, all = unitsSign(run), byKind = config.needsHidden === true || config.scriptedAdvice === true
  const open = [...law.tasks.values()].filter(({ id, closedAtMs, incident }) => closedAtMs === undefined && run.said.has(nameOf(run, id)) && (!byKind || incident?.type !== undefined))
  const advised = await Promise.all(open.map(async ({ id, template, coverage, loads, incident }): Promise<readonly [string, Advised]> => {
    const sign = `${signOf([template, coverage, loads, incident?.type ?? ''])} ${all}`, has = run.advised[id]
    if (has?.sign === sign) return [id, has]
    const is = await suggested(run, nameOf(run, id), byKind ? 'propose' : 'suggest', routing)
    return [id, { sign, tells: 'done' in is ? { says: is.why, units: [], others: [], not: [] } : briefly(run, is.tells, is.told) }]
  }))
  return advised.length === Object.keys(run.advised).length && advised.every(([id, one]) => run.advised[id] === one) ? run : { ...run, advised: Object.fromEntries(advised) }
}
