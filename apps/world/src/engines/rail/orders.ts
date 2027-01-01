// What is requested of the line's components and of its trains, carried out by the railway's law: what it told, or why not and what
// to do instead.
import { type Data, isIn, type Named, type Read, type Refusal, type Requested } from '@leitbild/scenario'
import type { Shape } from './laws/line/shape.ts'
import type { Refusal as Refused } from './laws/engine/interlocking.ts'
import { trackAhead } from './ahead.ts'
import { atTheDesk, lastOf } from './built.ts'
import { DISPATCHER, type Run } from './run.ts'
import { desksOf, isTaken, type Train, trackOf } from './trains.ts'

/** What was done, in a sentence without its full stop; `tells`: the data of an action that only tells; `more`: data of the component beside what the run says of it. */
export type Did = { readonly told: string; readonly tells?: Data; readonly more?: Named<Data> }
export const no = (why: string, instead?: string): Refusal => ({ done: false, why, ...(instead === undefined ? {} : { instead }) })

const INSTEAD: { readonly [code: string]: string } = {
  occupied: 'Wait until the train has left it, or set another route.', held: 'Take that route back, or wait until its train is through.',
  safety: 'Wait until its train has had time to stop, or set the way on for it.', closed: 'Reopen the section, or set another route.',
  emergency: 'Wait until it stands.', moving: 'Request it again in a few seconds.', already: 'Take that route back first where another is wanted.', leaving: 'Wait until its time is out.',
}
/** What the law did, or its refusal with what to do instead, by its own code of why. */
const done = (refused: Refused | undefined, told: string): Did | Refusal => (refused === undefined ? { told } : no(`${refused.reason}.`, INSTEAD[refused.code]))

/** A request of a train: from its cab, by whoever drives it. */
const ofTheTrain = ({ id, label, cabs }: Train, { component, action, with: sent, from, 'let go': lets, gone }: Requested, says: string, desk: string, read: Read, run: Run): Did | Refusal => {
  if (from === undefined || !cabs.includes(from)) return no(`${label} is driven from its cab only.`,
    `${cabs[0] === undefined ? 'It has no cab, and drives itself.' : `Take ${cabs[0]}, and request it from there.`} Its driver is told something with "say" of ${desk}.`)
  const { railway } = run
  if (action === 'say') { run.say(id, DISPATCHER, says); return { told: says } }
  if (action === 'set handle') return done(railway.setNotch(id, sent.notch as number), `Handle of ${label} to ${String(sent.notch)}`)
  if (action === 'drive') {
    const levers = { ...(typeof sent.go === 'number' ? { go: sent.go } : {}), ...(typeof sent.brake === 'number' ? { brake: sent.brake } : {}) }
    if (Object.keys(levers).length === 0) return no('Neither "go" nor "brake" was sent.', 'Send one or both.')
    const refused = railway.drive(id, levers, lets === undefined ? undefined : gone ? 'gone' : 'let go'), x = railway.state.trains[id]!
    return done(refused, x.levers !== undefined ? `Levers of ${label}: ${x.levers.brake > 0 ? `brake ${x.levers.brake}` : `go ${x.levers.go}`}`
      : x.keeps === undefined ? `Nobody holds the levers of ${label}` : x.keeps === 0 ? `${label} stands, held by its brake` : `${label} keeps ${Math.round(x.keeps * 3.6)} km/h`)
  }
  if (action === 'change ends') return done(railway.turn(id), `${label} changes ends`)
  if (action === 'release brake') return done(railway.releaseStop(id), `Forced brake of ${label} let go`)
  // The run knows no horn: it is heard by people, and the lamps and the devices go on as they were.
  if (action === 'sound horn') return railway.state.trains[id]!.stands !== 'here' ? no(`${label} is not on the line yet.`, 'Request it again when it is.')
    : { told: `Horn of ${label}`, more: { horn: Number(read.component(component)?.variables.horn ?? 0) + 1 } }
  railway.pressAwake(id)
  return { told: `Awake button of ${label}` }
}
/** How the track lies ahead of a train: told to whoever may request it, which the roles in the train say. */
const ofTheTrack = ({ id, label }: Train, { with: sent }: Requested, run: Run, shape: Shape): Did | Refusal => {
  const x = run.railway.state.trains[id]!, asked = typeof sent.from === 'string' && sent.from !== '' ? sent.from : undefined
  if (x.stands !== 'here' && asked === undefined) return no(`${label} is not on the line yet.`, 'Request it again when it is, or say "from", the track to begin with.')
  const tells = trackAhead(run.railway.net, shape, { from: asked, on: x.motion.head, direction: x.direction })
  return tells === undefined ? no(`The line has no track ${asked}.`, 'Leave "from" out, or say what the last answer named under "next".') : { told: `The track ahead of ${label}`, tells }
}
/** A request of a train as the desk knows it. */
const ofTheDesk = ({ id, label, cabs }: Train, { action }: Requested, says: string, read: Read, run: Run): Did | Refusal => {
  if (action === 'say') { run.say(DISPATCHER, id, says); return { told: says } }
  if (run.railway.state.trains[id]!.driver !== 'automatic') return isTaken(read, cabs) ? no(`${label} is driven by hand.`, 'Tell its driver with "say".')
    : no(`${label} waits until its cab is taken.`, `Take ${cabs[0]}, or wait for whoever drives it.`)
  run.railway.setHeld(id, action === 'hold')
  return { told: action === 'hold' ? `${label} is told to wait` : `${label} is told to leave when its signal clears` }
}
const ofASignal = (id: string, { action, with: sent }: Requested, engine: string, who: string, { net, interlocking, ask, takeBack }: Run['railway']): Did | Refusal => {
  const set = interlocking.routeFrom(id), { label } = net.signal(id), ways = net.routes.filter(route => route.from.id === id)
  const named = (route: string): string => { const { from, to } = net.route(route); return `${from.label} to ${to.label}` }
  if (action === 'take back') return set === undefined ? no(`No route is set from ${label}.`, `The variable "routes" of ${engine} has every route that is set.`)
    : done(takeBack(set.id), `Route taken back: ${named(set.id)}`)
  const way = ways.find(route => `${engine}/signals/${route.to.id}` === sent.to)
  if (way !== undefined) return done(ask(way.id, who), `Route set: ${named(way.id)}`)
  return no(`No route leads straight from ${label} there.`, ways.length === 0 ? 'The line ends here: no route begins at this signal.'
    : `From here a route leads to ${ways.map(route => `${engine}/signals/${route.to.id}`).join(' or ')}.`)
}
/** Carries a request out on a run. Where it is refused, the run is as it was. */
export const carriedOut = (request: Requested, read: Read, run: Run, trains: readonly Train[], shape: Shape): Did | Refusal => {
  const { component, action, with: sent, from } = request, { engine } = read, id = lastOf(component), says = String(sent.text ?? '').trim()
  if (action === 'say' && (says === '' || says.length > 200)) return no('A message has 1 to 200 signs.', 'Say it in fewer words, or in two messages.')
  const driven = trains.find(train => train.name === component)
  if (driven !== undefined) return ofTheTrain(driven, request, says, atTheDesk(engine, driven), read, run)
  const rides = trains.find(train => trackOf(train) === component)
  if (rides !== undefined) return ofTheTrack(rides, request, run, shape)
  const desks = desksOf(read), sits = isTaken(read, desks), known = trains.find(train => atTheDesk(engine, train) === component)
  if (sits && !desks.some(desk => desk === from))
    return no('The trains are directed from the desk of the line while somebody has it.', `Take ${desks[0]} when it is free, or tell whoever has it.`)
  if (known !== undefined) return ofTheDesk(known, request, says, read, run)
  // In whose name a route is set or a section closed: the desk's, or that of whoever directs while it is free.
  const who = sits ? 'the dispatcher' : 'an agent', { railway } = run
  if (!isIn(component, `${engine}/sections`)) return ofASignal(id, request, engine, who, railway)
  const { label } = railway.net.section(id), why = String(sent.why ?? '').trim().slice(0, 120)
  return action === 'close' ? done(railway.close(id, who, why), `Closed: ${label}${why === '' ? '' : ` (${why})`}`) : done(railway.reopen(id), `Reopened: ${label}`)
}
