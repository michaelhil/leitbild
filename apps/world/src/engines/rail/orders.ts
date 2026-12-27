// What is requested of the line's components and of its trains, as the orders the railway's law takes.
import { isIn, type Read, type Refusal, type Requested } from '@leitbild/scenario'
import type { RailwayOrder } from '../../plugins/railway/capabilities.ts'
import { DISPATCHER } from '../../plugins/railway/model.ts'
import type { Run } from '../../plugins/railway/run/run.ts'
import { atTheDesk, lastOf } from './built.ts'
import { desksOf, isTaken, type Train } from './trains.ts'

export type Order = { readonly order: RailwayOrder; readonly with: { readonly [name: string]: unknown } }
export const no = (why: string, instead?: string): Refusal => ({ done: false, why, ...(instead === undefined ? {} : { instead }) })

const FROM_THE_CAB: { readonly [action: string]: RailwayOrder } =
  { 'set handle': 'handle.set', 'press awake': 'awake.press', 'release brake': 'brake.release', 'change ends': 'train.turn' }

/** A request of a train: from its cab, by whoever drives it. */
const ofTheTrain = ({ id, label, cabs }: Train, { action, with: sent, from }: Requested, says: string, desk: string): Order | Refusal => {
  if (from === undefined || !cabs.includes(from)) return no(`${label} is driven from its cab only.`,
    `${cabs[0] === undefined ? 'It has no cab, and drives itself.' : `Take ${cabs[0]}, and request it from there.`} Its driver is told something with "say" of ${desk}.`)
  return action === 'say' ? { order: 'message.send', with: { from: id, to: DISPATCHER, text: says } }
    : { order: FROM_THE_CAB[action]!, with: { train: id, ...(action === 'set handle' ? { notch: sent.notch } : {}) } }
}
/** A request of a train as the desk knows it. */
const ofTheDesk = ({ id, label, cabs }: Train, { action }: Requested, says: string, read: Read, run: Run): Order | Refusal => {
  if (action === 'say') return { order: 'message.send', with: { from: DISPATCHER, to: id, text: says } }
  if (run.railway.state.trains[id]!.driver === 'automatic') return { order: 'train.order', with: { train: id, order: action } }
  return isTaken(read, cabs) ? no(`${label} is driven by hand.`, 'Tell its driver with "say".')
    : no(`${label} waits until its cab is taken.`, `Take ${cabs[0]}, or wait for whoever drives it.`)
}
const ofASignal = (id: string, { action, with: sent }: Requested, engine: string, { net, interlocking }: Run['railway']): Order | Refusal => {
  const set = interlocking.routeFrom(id), { label } = net.signal(id), ways = net.routes.filter(route => route.from.id === id)
  if (action === 'take back') return set === undefined
    ? no(`No route is set from ${label}.`, `The variable "routes" of ${engine} has every route that is set.`) : { order: 'route.cancel', with: { route: set.id } }
  const way = ways.find(route => `${engine}/signals/${route.to.id}` === sent.to)
  if (way !== undefined) return { order: 'route.set', with: { route: way.id } }
  return no(`No route leads straight from ${label} there.`, ways.length === 0 ? 'The line ends here: no route begins at this signal.'
    : `From here a route leads to ${ways.map(route => `${engine}/signals/${route.to.id}`).join(' or ')}.`)
}
/** The order a request is, or why it is none, and what to do instead. */
export const orderOf = (request: Requested, read: Read, run: Run, trains: readonly Train[]): Order | Refusal => {
  const { component, action, with: sent, from } = request, { engine } = read, id = lastOf(component), says = String(sent.text ?? '').trim()
  if (action === 'say' && (says === '' || says.length > 200)) 
    return no('A message has 1 to 200 signs.', 'Say it in fewer words, or in two messages.')
  const driven = trains.find(train => train.name === component)
  if (driven !== undefined) return ofTheTrain(driven, request, says, atTheDesk(engine, driven))
  const desks = desksOf(read), known = trains.find(train => atTheDesk(engine, train) === component)
  if (isTaken(read, desks) && !desks.some(desk => desk === from))
    return no('The trains are directed from the desk of the line while somebody has it.', `Take ${desks[0]} when it is free, or tell whoever has it.`)
  if (known !== undefined) return ofTheDesk(known, request, says, read, run)
  if (!isIn(component, `${engine}/sections`)) return ofASignal(id, request, engine, run.railway)
  return action === 'close' ? { order: 'section.close', with: { section: id, why: String(sent.why ?? '').slice(0, 120) } }
    : { order: 'section.reopen', with: { section: id } }
}
const INSTEAD: { readonly [code: string]: string } = {
  occupied: 'Wait until the train has left it, or set another route.', held: 'Take that route back, or wait until its train is through.',
  safety: 'Wait until its train has had time to stop, or set the way on for it.', closed: 'Reopen the section, or set another route.',
  moving: 'Request it again in a few seconds.', already: 'Take that route back first where another is wanted.', leaving: 'Wait until its time is out.',
}
/** What to do where the law refuses, by its own code of why. */
export const instead = (code: string): string | undefined => INSTEAD[code]
