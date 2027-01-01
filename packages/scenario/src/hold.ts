// What is held (105). A lever is data sent with an action that says where it springs to. While somebody holds it, it stands where it is held; when
// nobody does any more it goes back there by itself, whoever let go and however: sent with no `open`, late, left out of what was sent next, or
// because whoever held it is gone.
//
// One open request is one hand on a machine: a keyboard, a controller, a panel, an AI. Where several hold one lever, the one that moved it farthest
// counts, and of two that moved it as far, the one that moved it last. So a brake that one hand presses is not let go by another that does not.

import { type Data, type Named, once, same, saidOf } from './data.ts'
import { type CarriedOut, type Refusal, type Requested, isRefusal } from './engine.ts'
import { call, carryLater, end, give, gone, readFor, running, started } from './engines.ts'
import type { Hold, Inside, Levers } from './inside.ts'
import { nearIn } from './near.ts'
import { endRequest } from './open.ts'
import type { Spec } from './spec.ts'

const NONE: Named<Data> = {}
const springsIn = once((specs: Named<Spec>): Named<Data> => Object.fromEntries(Object.entries(specs).flatMap(([name, { 'springs to': to }]) => (to === undefined ? [] : [[name, to]]))))
/** The levers among what is sent with an action, and where each springs to. */
export const leversOf = (specs: Named<Spec> | undefined): Named<Data> => (specs === undefined ? NONE : springsIn(specs))

/** What a hand holds now, of what it held before: a lever that is where it was keeps its count. */
export const heldNow = (on: Inside, springs: Named<Data>, sent: Named<Data>, before: Levers = {}): Levers => Object.fromEntries(Object.entries(sent).flatMap(([name, is]) => {
  if (saidOf(springs, name) === undefined) return []
  const was = saidOf(before, name)
  return [[name, was !== undefined && same(was.is, is) ? was : { is, moved: on.moves += 1 }]]
}))

/** How far a lever is from where it springs to. What is no number is there, or is not. */
const away = (is: Data, rest: Data): number => (typeof is === 'number' && typeof rest === 'number' ? Math.abs(is - rest) : same(is, rest) ? 0 : 1)
/** Where these levers of an action stand, among all hands that hold them; one that nobody holds is where it springs to, and is named as let go.
 *  `hand`: one more hand, in the place of the open request of that key where there is one. */
export const standing = (on: Inside, { component, action, springs }: Omit<Hold, 'levers'>, names: Iterable<string>, hand?: { readonly key: string; readonly levers: Levers }): Pick<Requested, 'with' | 'let go'> => {
  const all = [...on.openRequests].flatMap(([key, { hold }]) => (key === hand?.key || hold?.component !== component || hold.action !== action ? [] : [hold.levers]))
  if (hand !== undefined) all.push(hand.levers)
  const stand: { [name: string]: Data } = {}, letGo: string[] = []
  for (const name of new Set(names)) {
    const rest = saidOf(springs, name)
    if (rest === undefined) continue
    const held = all.flatMap(levers => saidOf(levers, name) ?? []).sort((a, b) => away(b.is, rest) - away(a.is, rest) || b.moved - a.moved)[0]
    stand[name] = held === undefined ? rest : held.is
    if (held === undefined) letGo.push(name)
  }
  return { with: stand, ...(letGo.length > 0 ? { 'let go': letGo } : {}) }
}

/** Somebody ordered levers of this action without holding them: that is newer than what any hand does, and stays until it is ordered otherwise. */
export const ordered = (on: Inside, component: string, action: string, sent: Named<Data>): void => {
  for (const open of on.openRequests.values()) if (open.hold?.component === component && open.hold.action === action)
    open.hold = { ...open.hold, levers: Object.fromEntries(Object.entries(open.hold.levers).filter(([name]) => saidOf(sent, name) === undefined)) }
}

/** Real seconds are summed up in small steps: so much less than what was said is as good as that. */
const NEARLY = 1e-6
/** An open request that was not sent again in time ends: whoever sent it is as good as gone. `isComing`: it was sent again, and waits its turn. */
export const endLate = (on: Inside, isComing: (key: string) => boolean): void => {
  for (const [key, { until, seconds }] of [...on.openRequests]) if (on.real >= until - NEARLY && !isComing(key)) {
    endRequest(on, key, true)
    on.ranOut.set(on.lines.at(-1)!, seconds)
  }
}
/** Real seconds until the next open request ends that is not sent again. */
export const nextEnd = (on: Inside): number =>
  [...on.openRequests.values()].reduce((least, { until }) => (until - on.real > NEARLY ? Math.min(least, until - on.real) : least), Infinity)

/** Levers whose hand is gone go back, or to where another hand still has them. The engine is told it as a request; it is no line of its own, since the
 *  line of the request that held them says it. Where the engine refuses, its levers stay where they are, and whoever runs the server is told. */
export const springBack = async (on: Inside): Promise<void> => {
  for (const { hold, from, isGone } of on.loose.splice(0)) {
    const { component, action, levers } = hold, here = on.copy.get(component), names = Object.keys(levers)
    const engine = here === undefined ? undefined : here.engine ? component : nearIn(on.copy).movedBy.get(component)
    // What stands there now may be of another definition, and an engine that stands moves nothing.
    if (here === undefined || engine === undefined || saidOf(here.definition.actions, action) === undefined || running(on, engine)?.engine.carryOut === undefined) continue
    const now = standing(on, hold, names)
    if (now['let go'] === undefined && same(now.with, standing(on, hold, names, { key: '', levers }).with)) continue
    const why = await carryOutBy(on, engine, { component, action, from, ...now, ...(isGone && now['let go'] !== undefined ? { gone: true as const } : {}) })
    if (isRefusal(why)) on.given.tells?.(`${engine} did not let go of the levers of ${component}: ${why.why}`)
  }
}

/** An engine carries out a request, and what it gives is written, whole or not at all. `tried`: nothing is. `reads` is called in between, where
 *  the copy is as it is, or as it would be. */
export const carryOutBy = async (on: Inside, engine: string, request: Requested, reads?: () => void): Promise<CarriedOut | Refusal> => {
  const { engine: code, program } = running(on, engine)!, journal = on.copy.begin(), waits = on.later.length
  // Nothing is written yet, so whoever looks now is answered (92).
  on.isComputing = true, on.looks?.()
  const gave = await call(on, () => code.carryOut!(request, readFor(on, engine)), program)
  on.isComputing = false
  const why = isRefusal(gave) ? gave.why : await give(on, engine, gave), fresh = started(on, journal.before)
  reads?.()
  if (why !== undefined || request.tried) journal.back(), on.later.length = waits, await end(on, fresh)
  else journal.stay(), await end(on, gone(on, journal.before)), carryLater(on)
  return why === undefined || isRefusal(gave) ? gave : { done: false, why }
}
