// The dispatch: the engine that sends units to calls. The law is today's (plugins/fieldwork/engine); this file tells it which components
// there are, lets it run up to a time, gives it what is requested, and gives what it holds as variables. Who may see and request
// what is said nowhere here: it is the lists of the roles in the scenario.
import type { CarriedOut, Computed, Data, EngineCode, Named, Read, Refusal, Requested, Variables } from '@leitbild/scenario'
import { advanceEngine, executeIntent } from '../../plugins/fieldwork/engine/engine.ts'
import { commandsEveryUnit } from '../../plugins/fieldwork/engine/intents.ts'
import { motionOf } from '../../plugins/fieldwork/engine/model.ts'
import { sameValue } from '../../plugins/fieldwork/engine/values.ts'
import { handLostBy } from '../../plugins/fieldwork/ids.ts'
import { createRoutingAdapterFromEnv } from '../../routing/config.ts'
import type { RoutingAdapter } from '../../routing/protocol.ts'
import { advise, suggested } from './advice.ts'
import { askedOf, letGo, lostHands, no, refusedBy, SITE_ACTIONS, steered, toldToSteer } from './orders.ts'
import { broughtThere, drivenOn, EARLIER, goesOn, inStep, inTheWeather, leftOf, type Run, shown, takenIn, toldToTakeIn, withNoHand } from './run.ts'
import { createNearby } from './nearby.ts'
import { timed } from './plan-times.ts'
import { optionsOf, summed, wouldGo } from './summaries.ts'
import { variablesOf } from './told.ts'

/** What is now otherwise than the components have it. */
const changedIn = (all: Variables, read: Read): Variables => {
  const changed: { [name: string]: Named<Data> } = {}
  for (const [name, variables] of Object.entries(all)) {
    const has = read.component(name)?.variables ?? {}, now = Object.entries(variables).filter(([variable, is]) => (is !== null || has[variable] !== undefined) && !sameValue(has[variable], is))
    if (now.length > 0) changed[name] = Object.fromEntries(now)
  }
  return changed
}

/** Whether what was kept is of components whose definitions lack something this engine tells: they keep the definitions they were started
 *  with, so an earlier version of this engine kept it. What is empty now counts too: it is told later. Only what is near a unit may be lacking
 *  while it is empty: a unit that no crew steers has not got it. */
const isOfEarlier = (run: Run, read: Read): boolean => Object.entries(variablesOf(run, read)).some(([name, variables]) => Object.entries(variables)
  .some(([variable, is]) => variable !== 'at' && !(variable === 'near' && is === null) && read.component(name)?.sorts[variable] === undefined))

/** The dispatch over what tells the ways on the roads. The ways come from outside the engine: a program on the server, or straight lines. */
export const dispatchOver = (routing: RoutingAdapter): EngineCode => started => {
  const kept = started.component(started.engine)!.variables.kept as Data | null | undefined
  const first = kept ? goesOn(kept, started) : inStep(undefined, started)
  if (typeof first === 'string') return no(first)
  if (kept && isOfEarlier(first, started)) return no(EARLIER)
  const ports = { routing }, nearby = createNearby()
  let run: Run = first, told: Run | undefined

  const compute = async (to: number, read: Read): Promise<Computed | Refusal> => {
    // A hand that is gone is gone, whatever becomes of this computing: it is told once.
    run = { ...run, driven: withNoHand(run.driven, lostHands(run.driven, read)) }
    const now = inStep(run, read)
    if (typeof now === 'string') return no(now)
    // The components were changed, or the session is about to rest. It may still take the change back, so nothing is held yet.
    if (to === read.computedTo) return { variables: changedIn(variablesOf(await timed(await advise(now, routing), routing), read, told), read) }
    let law = broughtThere(inTheWeather(now.law, read), now.driven, read), { driven } = now
    for (const unitId of letGo({ ...now, law }, read)) {
      const went = await executeIntent(law, { kind: 'unit.halt', unitId, halted: false } as Parameters<typeof executeIntent>[1], { by: handLostBy, commandable: commandsEveryUnit }, ports)
      // Where no road leads on it rolls out and stands, by hand as it was, and tries again after a while; one whose crew left, with the next computing.
      if (went.ok) law = went.state
      else driven = { ...driven, [unitId]: { ...withNoHand(driven, [unitId])[unitId]!, off: 0 } }
    }
    law = shown((await advanceEngine(law, Math.round(to * 1_000), ports)).state)
    const { run: taken, requests } = takenIn({ ...now, ...drivenOn(law, driven, to - read.computedTo, read) }, read), next = await timed(await advise(taken, routing), routing), all = variablesOf(next, read, told)
    const variables: Variables = { ...all, ...Object.fromEntries(Object.keys(next.driven).map(name => [name, { ...all[name], near: nearby(read, name, motionOf(next.law, name).point, to) }])) }
    run = told = next
    return { variables: { ...changedIn(variables, read), ...(read.component(read.engine)!.variables.kept ? { [read.engine]: { kept: null } } : {}) }, requests }
  }

  const carryOut = async (request: Requested, read: Read): Promise<CarriedOut | Refusal> => {
    const now = inStep(run, read)
    if (typeof now === 'string') return no(now)
    const { component, action } = request
    if (action === 'suggest' || action === 'propose') { const is = await suggested(now, component, action, routing); return 'done' in is ? is : { done: true, ...is } }
    if (component === read.engine || action === 'options') { const is = component === read.engine ? summed(action, read) : optionsOf(component, read, now); return 'done' in is ? is : { done: true, ...is } }
    const asked = askedOf(request, read, now)
    if ('done' in asked) return asked
    let { law } = now
    const notes: string[] = []
    for (const intent of asked.intents) {
      const gave = await executeIntent(law, intent, asked.by, ports)
      if (!gave.ok) return refusedBy(gave.reason)
      law = gave.state
      notes.push(...gave.notes)
    }
    // What is only tried says what it would do, and not what would be suggested after it.
    const takesIn = SITE_ACTIONS[action], held = takesIn === undefined ? now : toldToTakeIn(now, component, takesIn, read)
    const ordered: Run = { ...held, law, orders: asked.orders }, done = await timed(action === 'steer' ? steered(ordered, request, read) : ordered, routing), next = request.tried === true ? done : await advise(done, routing), variables = changedIn(variablesOf(next, read, told), read)
    if (request.tried !== true) run = told = next
    if (action === 'steer') notes.push(toldToSteer(done.driven[component]!))
    // Whoever checks an order before it is given is told what it comes to; one that is given shows that by itself.
    if (request.tried === true && (action === 'order' || action === 'send')) notes.unshift(...wouldGo(done, now, action === 'send' ? (request.with.units as readonly string[]) : [component]))
    return { done: true, variables, ...(notes.length === 0 ? {} : { told: `${notes.join('. ')}.` }) }
  }
  /** What was changed just before the rest is taken along: it is reconciled, and not lost. */
  const carries = (read: Read) => { const now = inStep(run, read); return { [read.engine]: { kept: leftOf(typeof now === 'string' ? run : now) } } }
  return { compute, carryOut, carries }
}

export const engine: EngineCode = dispatchOver(createRoutingAdapterFromEnv())
