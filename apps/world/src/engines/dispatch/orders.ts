// What is requested of units and calls, as the intents today's law takes: from which role, by whom, and what is sent. Pure.
import type { Data, Named, Read, Refusal, Requested } from '@leitbild/scenario'
import { commandsEveryUnit, type EngineActor, type Intent } from '../../plugins/fieldwork/engine/intents.ts'
import type { EngineState } from '../../plugins/fieldwork/engine/model.ts'
import { refusalCode } from '../../plugins/fieldwork/refusal.ts'
import { idOf, isUnit, type Run, whyOf } from './run.ts'
import { pointOf } from './setup.ts'

type Stop = Extract<Intent, { kind: 'order' }>['stops'][number]
export type Asked = { readonly intents: readonly Intent[]; readonly by: EngineActor; readonly orders: number }

export const no = (why: string, instead?: string): Refusal => ({ done: false, why, ...(instead === undefined ? {} : { instead }) })
const INSTEAD: Named<string> = {
  when_required: 'Send "when": "after" puts it behind what it does now, and "now" drops that: then name the call it drops in "drops".',
  drops_mismatch: 'Look at the "call" of the unit, and name that one in "drops".', unit_unavailable: 'Send another unit.', unit_committed: 'Wait until it moves on, or give it an order.',
  task_closed: 'Look at the calls that are open.', routing_unavailable: 'Try again in a moment.', no_road_near_point: 'Name a place within a kilometre of a road.',
  newer_order_exists: 'Give it a new order.', place_too_far: 'Send where it is more often.', site_not_accepting: 'Name another site, or none: it then finds one by itself.',
}
/** What a request must say, where the engine can do nothing without it. */
const NEEDS: { readonly [action: string]: { readonly name: string; readonly instead: string } } = {
  'remove stop': { name: 'stop', instead: 'Send the "id" of a stop in the "plan" of the unit.' }, 'may fire': { name: 'when', instead: 'Send "hold", "return-fire" or "free".' },
  engage: { name: 'contact', instead: 'Send the "number" of a contact of its side.' }, send: { name: 'units', instead: 'Name the units to send.' },
  ask: { name: 'question', instead: 'Send the "id" of a question under "may be asked".' }, 'set kind': { name: 'kind', instead: 'Send the "id" of one of the "incident-types" of the dispatch.' },
}
/** What the law refuses, in its words, and what to do instead. */
export const refusedBy = (reason: string): Refusal => no(`${whyOf(reason)}.`.replace(/\.\.$/, '.'), INSTEAD[refusalCode(reason)])

const listIn = (x: Data | undefined): readonly Data[] => (x as { readonly list?: readonly Data[] } | undefined)?.list ?? []
const stopsOf = (sent: Named<Data>, read: Read, run: Run): readonly Stop[] | Refusal => {
  const stops: Stop[] = []
  for (const name of (sent.to ?? []) as readonly string[]) {
    if (run.law.tasks.has(idOf(run, name))) stops.push({ taskId: idOf(run, name) } as Stop)
    else if (isUnit(read, name)) stops.push({ siteId: name } as Stop)
    else return no(`${name} is no call and no site.`, 'Name a call or a site, or say a point under "stops".')
  }
  for (const point of listIn(sent.stops)) {
    const at = pointOf(point)
    if (at === undefined) return no('A stop says no "lon" and "lat".', 'Say each stop as a point, or name calls and sites under "to".')
    stops.push({ point: at } as Stop)
  }
  return stops.length > 0 ? stops : no('Neither "to" nor "stops" says where.', 'Name calls or sites under "to", or say points under "stops".')
}
const whenOf = ({ when, drops }: Named<Data>, run: Run): { readonly when?: 'now' | 'after'; readonly drops?: string } =>
  ({ ...(when === undefined ? {} : { when: when as 'now' | 'after' }), ...(drops === undefined ? {} : { drops: idOf(run, drops as string) }) })

/** What is requested of a site: whether it takes in from then on. */
export const SITE_ACTIONS: { readonly [action: string]: boolean } = { 'close for arrivals': false, 'open for arrivals': true }

/** A unit that somebody drives by hand is driven from a role inside it: its crew. */
const drive = (request: Requested, read: Read, run: Run): readonly Intent[] | Refusal => {
  const { component: unitId, from, with: sent } = request, here = read.component(unitId)!, unit = run.law.units.get(unitId)!, at = pointOf(sent.at)
  if (from === undefined || !here.contains.includes(from)) return no(`${unit.label} is driven by its crew only.`, `Take ${here.contains.find(name => read.component(name)?.taken !== undefined) ?? 'a role inside it'}, and request it from there.`)
  if (at === undefined) return no('"at" says no "lon" and "lat".', 'Say where it is now.')
  const place = { kind: 'unit.place', unitId, at, speedMps: Number(sent.speed ?? 0) } as Intent
  return unit.byHand === true ? [place] : [{ kind: 'unit.halt', unitId, halted: true, byHand: true } as Intent, place]
}
const ofAUnit = (request: Requested, read: Read, run: Run): readonly Intent[] | Refusal => {
  const { component: unitId, action, with: sent } = request, unit = run.law.units.get(unitId)!
  if (action === 'order') {
    const stops = stopsOf(sent, read, run)
    return 'done' in stops ? stops : [{ kind: 'order', units: [unitId], stops: [...stops], ...whenOf(sent, run) } as Intent]
  }
  if (action === 'undo') return unit.lastCommand === undefined ? no(`${unit.label} has no order that can be taken back.`, 'Give it a new order.') : [{ kind: 'undo', unitId, commandId: unit.lastCommand.id } as Intent]
  if (SITE_ACTIONS[action] !== undefined) return [{ kind: 'site.set', siteId: unitId, accepting: SITE_ACTIONS[action] } as Intent]
  if (action === 'drive') return drive(request, read, run)
  if (action === 'engage') return [{ kind: 'engage', unitId, trackId: `track:${unit.side}:${String(sent.contact)}` } as Intent]
  const all: { readonly [action: string]: object } = {
    recall: { kind: 'recall' }, 'remove stop': { kind: 'stop.remove', stopId: sent.stop }, halt: { kind: 'unit.halt', halted: true }, 'go on': { kind: 'unit.halt', halted: false }, 'may fire': { kind: 'set-roe', roe: sent.when },
  }
  return all[action] === undefined ? no(`This engine does not carry out "${action}".`) : [{ unitId, ...all[action] } as Intent]
}
const ofACall = ({ component, action, with: sent }: Requested, run: Run): readonly Intent[] | Refusal => {
  const taskId = idOf(run, component)
  if (action === 'send') return [{ kind: 'order', units: [...(sent.units as readonly string[])], stops: [{ taskId }], ...whenOf(sent, run) } as unknown as Intent]
  const all: { readonly [action: string]: object } = { close: { kind: 'task.close', ...(sent.why === undefined ? {} : { reason: sent.why }) }, ask: { kind: 'question.ask', question: sent.question }, 'set kind': { kind: 'incident.set', type: sent.kind } }
  return all[action] === undefined ? no(`This engine does not carry out "${action}".`) : [{ taskId, ...all[action] } as Intent]
}

/** A request as the intents it is, or why it is none. */
export const askedOf = (request: Requested, read: Read, run: Run): Asked | Refusal => {
  const { component, from } = request, orders = run.orders + 1
  if (!run.law.units.has(component) && !run.law.tasks.has(idOf(run, component))) return no(`${component} offers nothing of its own.`)
  const needs = NEEDS[request.action]
  if (needs !== undefined && (request.with[needs.name] === undefined || request.with[needs.name] === '')) return no(`"${request.action}" says no "${needs.name}".`, needs.instead)
  const intents = run.law.units.has(component) ? ofAUnit(request, read, run) : ofACall(request, run)
  if ('done' in intents) return intents
  // The law holds the role's full name; what is told of it is a name and its label, see told.ts.
  return { intents, orders, by: { by: from ?? 'nobody', commandable: commandsEveryUnit, commandId: `order-${orders}` as NonNullable<EngineActor['commandId']> } }
}

/** The units that were driven by hand and that nobody drives now: their crew left, or no longer holds "drive" open. They go on by themselves. */
export const letGo = (law: EngineState, read: Read): readonly string[] => {
  const ended = new Set(read.requested.flatMap(({ component, action, done }) => (action === 'drive' && done ? [component] : [])))
  return [...law.units.values()].flatMap(unit => (unit.byHand === true && (ended.has(unit.id) || !read.component(unit.id)!.contains.some(name => read.component(name)?.taken === true)) ? [unit.id] : []))
}

