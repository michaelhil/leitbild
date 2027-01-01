// One change of the copy, whole or not at all: it is made, checked, tried on the engines it touches, and stays; or everything is as it
// was (36, 103).

import { leadsNowhere, namesWrongIn, tooMuch, wrongIn } from './check.ts'
import type { Copy, InCopy, Wrong } from './copy.ts'
import { FAULTS_TOLD, cut, firstOf, same, saidOf, without } from './data.ts'
import type { AnswerFault, Definition, Refused, Use } from './form.ts'
import { type Refusal, isRefusal } from './engine.ts'
import { byName, carryLater, computeAll, computeOnce, end, give, gone, roomFor, running, started, startEngine } from './engines.ts'
import type { Growing } from './grow.ts'
import { type Inside, letsOthers } from './inside.ts'
import { no } from './limits.ts'
import { forEngine, nearIn } from './near.ts'
import { type Rights, type Sees, seenUse, toldTo } from './rights.ts'
import type { Who } from './whole.ts'
import type { Over } from './undone.ts'

/** What the change brought about beside what was requested (99). */
export type Changed = { readonly moved: readonly (readonly [component: string, engine: string | undefined])[];
  readonly faults: readonly AnswerFault[] }
export const isRefused = (x: object): x is Refused => 'done' in x && x.done === false
/** One refusal of everything that is wrong, with the first faults the role may be told, and how many more there are. */
export const refusedFor = (sees: Sees, wrong: readonly Wrong[], instead = 'Mend what "faults" names, and send it again.'): Refused => {
  const all = toldTo(sees, wrong), why = firstOf(all, fault => `${fault.component}: ${fault.why}`)
  const faults = all.slice(0, FAULTS_TOLD.faults).map(fault => ({ ...fault, why: cut(fault.why) }))
  return { ...no(wrong[0]?.because ?? 'data', why === '' ? 'Something this role may not see is against it.' : why, instead),
    ...(faults.length > 0 ? { faults } : {}) }
}
/** The first change among these that gives more than the requesting role has, refused; each with what it was. */
export const overIn = (copy: Copy, rights: Rights, all: readonly (readonly [now: InCopy, was: InCopy | undefined])[], instead: string): Refused | undefined => {
  for (const [now, was] of all) { const over = tooMuch(copy, rights, now, was); if (over !== undefined) return refusedFor(() => true, [over], instead) }
  return undefined
}
export const engineName = (sees: Sees, engine: string): string => (sees(engine) ? `The engine ${engine}` : 'The engine that moves it')

/** `settled`: called once, when the change stays. */
export const change = async (doing: Doing, tried: boolean, does: () => Promise<Refused | undefined>, settled: () => void): Promise<Refused | Changed> => {
  const { on, rights: { sees } } = doing, { copy } = on, journal = copy.begin(), before = nearIn(copy), nowhere = leadsNowhere(copy), { time, speed, says, limits, undone } = on,
    waits = on.later.length
  let asked: string[] = []
  const undo = async (): Promise<void> => {
    const fresh = started(on, journal.before)
    journal.back(), on.later.length = waits
    Object.assign(on, { time, speed, says, limits, undone })
    await end(on, fresh)
    // Those that computed on what is not so any more compute once more on what was. What they give then is as it was.
    for (const name of asked) if (running(on, name) !== undefined) { await letsOthers(on); await computeOnce(on, name, copy.get(name)!.engine!['computed to']) }
  }
  const refuse = async (refusal: Refused): Promise<Refused> => { await undo(); return refusal }, not = await does()
  if (not !== undefined) return refuse(not)
  const names = [...journal.before.keys()].filter(name => copy.has(name)), isAsItWas = doing.wasSo === true, wrong = isAsItWas ? [] : wrongIn(copy, names)
  if (wrong.length > 0) return refuse(refusedFor(sees, wrong))

  const starts = names.filter(name => { const here = copy.get(name)!; return here.engine !== undefined && here.engine.stands === undefined
    && here.runs === undefined }).sort(byName), room = await roomFor(on, starts)
  if (typeof room !== 'function') return refuse(room)
  for (const name of starts) { await letsOthers(on); await startEngine(on, name) }
  // Asked at once: the engines that moved or move what changed, and an engine that itself changed (35). One that stands is left out.
  const now = nearIn(copy), touched = new Set<string>(), moved: [string, string | undefined][] = []
  for (const [name, was] of journal.before) {
    if (unchanged(was, copy.get(name))) continue
    for (const engine of [before.movedBy.get(name), now.movedBy.get(name), copy.get(name)?.engine && name]) if (engine !== undefined)
      touched.add(engine)
  }
  if (now !== before) for (const here of copy.all()) {
    const was = before.movedBy.get(here.name), is = now.movedBy.get(here.name)
    if (was === is) continue
    for (const engine of [was, is]) if (engine !== undefined) touched.add(engine)
    if (!journal.before.has(here.name)) moved.push([here.name, is])
  }
  asked = [...touched].filter(name => running(on, name) !== undefined && !(starts.includes(name) && copy.get(name)!.engine!.left)).sort(byName)
  const all = await computeAll(on, asked, name => copy.get(name)!.engine!['computed to'])
  room()
  for (const [i, name] of asked.entries()) {
    await letsOthers(on)
    const gave = all[i]!, why = isRefusal(gave) ? gave.why : await give(on, name, gave)
    if (why !== undefined) return refuse(no('engine', `${engineName(sees, name)} cannot go on with it: ${why}`, (gave as Refusal).instead
      ?? 'Send other data, or leave it as it is.'))
  }
  const nameless = isAsItWas ? [] : namesWrongIn(copy, names)
  if (nameless.length > 0) return refuse(refusedFor(sees, nameless))
  const were = new Set(nowhere.map(one => `${one.component} ${one.why}`))
  const stands = starts.flatMap(name => { const why = copy.get(name)?.engine?.stands?.why; return why === undefined ? []
    : [{ component: name, why: `this engine stands: ${why}` }] })
  const changed: Changed = { moved: moved.filter(([name]) => sees(name)), faults: toldTo(sees,
    [...leadsNowhere(copy).filter(one => !were.has(`${one.component} ${one.why}`)), ...stands]) }
  if (tried) { await undo(); return changed }
  journal.stay()
  for (const name of asked) running(on, name)!.told = on.count
  await end(on, gone(on, journal.before))
  settled()
  carryLater(on)
  return changed
}
/** Whether nothing of a component changed that an engine reads. */
const unchanged = (a: InCopy | undefined, b: InCopy | undefined): boolean => a !== undefined && b !== undefined && a.runs === b.runs
  && (['of', 'at', 'link', 'connected', 'contains', 'parameters', 'variables', 'role', 'definition'] as const).every(name => a[name] === b[name])

/** Who requests a change, from a role with these rights. `leftOut`: something of what was is not told, since the role may not see it.
 *  `wasSo`: the session is set back to what it kept of itself (76): what leads nowhere led nowhere then, and is told and not refused. */
export type Doing = { readonly on: Inside; readonly who: Who; readonly rights: Rights; leftOut?: true; wasSo?: true
  /** It is a `set`: what is for an engine alone (39) is set, and told in no answer and in no line. */
  readonly sets?: boolean
  /** What was taken out, as the session keeps it (77): written once the change is made, and taken away if it is refused. */
  readonly out: Definition[]
  /** What a `set` of "/" to a definition goes back over (76). */
  over?: Over }
/** What a component was, as the role that changes it is told (48). `isKept`: it goes into what the session keeps, and what is for an engine too. */
export const wasTold = (doing: Doing, here: InCopy, was: Use, isKept = false): Use => {
  const { variables: all = {}, ...rest } = was, hidden = doing.sets && !isKept ? forEngine(here.definition) : [], open = without(all, hidden)
  const isLess = hidden.some(name => Object.hasOwn(all, name)), less: Use = !isLess ? was : same(open, {}) ? rest : { ...rest, variables: open }
  const told = seenUse(here, less, doing.rights.sees)
  if (!same(told, less) || hidden.some(name => (saidOf(all, name) ?? null) !== null)) doing.leftOut = true
  return told
}
export type Did = { readonly now: Use | null; readonly was: (Use & { readonly name?: string }) | null; readonly told?: string
  /** The words for it where "now" and "was" do not say it: done, and tried. */
  readonly says?: readonly [done: string, tried: string] }
/** How what the change brings grows into the copy. */
export const growing = ({ on, who }: Pick<Doing, 'on' | 'who'>): Growing =>
  ({ reader: on.reader, who, time: on.time, limits: on.limits, already: on.copy.size })
