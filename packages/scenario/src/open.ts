// What stays open (92, 105). A look is sent what changed, once for each request that was carried out and each time that passed; a
// request follows the latest that is sent with it, and is written down once, when it ends.

import type { InCopy } from './copy.ts'
import { type Named, isNamed, same } from './data.ts'
import type { Answer, Done, Line, Seen } from './form.ts'
import type { LookSent, Told } from './given.ts'
import type { Inside, OpenLook, ToldOnce } from './inside.ts'
import { no, sizeOf } from './limits.ts'
import { LAST, addLine, lastLine, linesTold, toldOne } from './lines.ts'
import { faultsNow, notSeen, roleFor, seenFrom } from './look.ts'
import { inScenario, isIn } from './names.ts'
import { type Rights, hasTaken, rightsOf } from './rights.ts'
import { asText } from './text.ts'
import { undoneBy } from './undone.ts'
import type { Who } from './whole.ts'

type Tree = { [name: string]: unknown; contains?: { [name: string]: Tree | null } }
type Entry = readonly [name: string, told: Tree | null, now?: ToldOnce]

/** Everything a role sees in a component, each as it is told now. What did not change since it was last told is not worked out again.
 *  The component looked at is, each time: it alone is told `where` it is, and that follows from what is around it. */
const allNow = (on: Inside, agent: string, name: string, rights: Rights, before: ReadonlyMap<string, ToldOnce>): Map<string, ToldOnce> => {
  const out = new Map<string, ToldOnce>(), { copy } = on
  const walk = (here: InCopy): void => {
    if (!rights.sees(here.name) && here.name !== '/') return
    const last = before.get(here.name), fresh = last?.here === here && last.shape === copy.shape && here.link === undefined
      // Who is away from a role changes with nothing in the copy.
      && !here.role?.['taken by'].length && here.name !== name
    out.set(here.name, fresh ? last : { here, shape: copy.shape, use: seenFrom(on, here, rights, here.name === name, agent) })
    if (rights.sees(here.name)) for (const inner of here.contains) walk(copy.get(inScenario(here.name, inner))!)
  }
  walk(copy.get(name)!)
  return out
}
/** What differs of one component: under parameters and variables by name, else whole; `null` for what is not so any more. */
const differs = (was: Named<unknown>, now: Named<unknown>): Tree => {
  const out: Tree = {}
  for (const name of new Set([...Object.keys(was), ...Object.keys(now)])) {
    const a = was[name], b = now[name]
    if (name === 'name' || name === 'contains' || same(a, b)) continue
    if ((name === 'parameters' || name === 'variables') && isNamed(a) && isNamed(b))
      out[name] = Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].filter(one => !same(a[one], b[one])).map(one =>
        [one, b[one] ?? null]))
    else out[name] = b ?? (name === 'connected' ? [] : null)
  }
  return out
}
/** Lays what is told of each component into one tree under the component looked at. */
const treeOf = (root: string, all: readonly Entry[]): Tree => {
  const tree: Tree = { name: root }
  for (const [name, told] of all) {
    const parts = name === root ? [] : name.slice(root === '/' ? 1 : root.length + 1).split('/'), last = parts.pop()
    if (last === undefined) { Object.assign(tree, told, { name: root }); continue }
    let at = tree
    for (const part of parts) { const inner = at.contains ??= {}, one = inner[part] ?? {}; inner[part] = one, at = one }
    (at.contains ??= {})[last] = told === null ? null : { ...told }
  }
  return tree
}
const whole = ({ use }: ToldOnce): Tree => { const { name: _name, contains: _contains, ...rest } = use as Seen; return rest }

/** What goes into one answer: as many as its limit lets, and at least one, so that each brings the look further. */
const asMuch = (on: Inside, entries: readonly Entry[], lines: readonly Line[]): { readonly entries: readonly Entry[];
readonly lines: readonly Line[]; readonly cut?: string } => {
  let room = (on.limits.answer ?? Infinity) - 300, many = 0, written = 0
  for (const [name, told] of entries)
    { room -= sizeOf(told) + name.length + 30; if (room < 0 && many > 0) return { entries: entries.slice(0, many), lines: [],
    cut: entries[many - 1]![0] }; many += 1 }
  for (const line of lines) { room -= sizeOf(line) + 1; if (room < 0 && many + written > 0) return { entries,
    lines: lines.slice(0, written), cut: String(lines[written - 1]?.n ?? 0) }; written += 1 }
  return { entries, lines }
}
/** One answer of an open look, with what of it was not told yet. What did not fit stays untold, and comes in the next. */
const nextOf = (on: Inside, open: OpenLook, entries: readonly Entry[], lines: readonly Line[]): Done => {
  const some = asMuch(on, entries, lines), before = new Map(open.before)
  for (const [name, , now] of some.entries) if (now === undefined)
    { for (const one of before.keys()) if (isIn(one, name)) before.delete(one) } else before.set(name, now)
  open.before = before, open.n = some.lines.length === lines.length ? on.count : some.lines.at(-1)?.n ?? open.n, open.time = on.time
  const seen = treeOf(open.component, some.entries)
  return {
    done: true, seen: open.text ? asText(seen) : seen as unknown as Seen, ...(some.lines.length > 0 ? { written: some.lines } : {}),
      n: on.count, time: on.time,
    ...(some.cut === undefined ? {} : { cut: { after: some.cut } }),
  }
}

/** The first answer is whole; above the limit it tells as much as fits, and the rest comes as what differs. */
export const openLook = (on: Inside, who: Who, sent: LookSent, told: Told | undefined, until: AbortSignal | undefined): Answer => {
  const found = roleFor(on, who.agent, sent.from!)
  if ('done' in found) return found
  const { role, rights } = found, component = sent.component!, not = notSeen(on, rights, component)
  if (not !== undefined) return not
  if (told === undefined) return no('server', 'A look stays open only where later answers can be sent.',
    'Look again with "since", the number of the last line you were told.')
  const lines = rights.sees(component) ? linesTold(on, role, rights.sees, component, sent.since, sent.undone) : [], faults = component === '/'
    ? faultsNow(on, rights.sees) : []
  const open: OpenLook = { who, role: sent.from!, component, told, before: new Map(), n: (lines[0]?.n ?? on.count + 1) - 1, time: on.time,
    // Where fewer than the last so many counted, it was told all there are.
    first: sent.since !== undefined ? sent.since + 1 : lines.length < LAST ? 0 : lines[0]!.n, undone: on.undone, text: sent.as === 'text', isNew: true }
  const first = nextOf(on, open, [...allNow(on, who.agent, component, rights, new Map())].map(([name, one]) => [name, whole(one), one]), lines)
  if (!until?.aborted) on.openLooks.add(open)
  return { ...first, ...(first.written === undefined ? { written: [] } : {}), ...(faults.length > 0 ? { faults } : {}) }
}
/** The refusal that ends a look whose role was lost: it says how. Of a request that a role was not told, it says nothing (48). */
const howLost = (on: Inside, { role: name, who: { agent } }: OpenLook, not: Answer): Answer => {
  const how = on.lost.get(`${name}\n${agent}`), role = on.copy.get(name)
  if (not.done || how === undefined || role === undefined) return not
  if ('may' in how) return { ...not, why: `You have ${name} no more: your time was over, or whoever is in charge ended it.`, instead: 'Look at the session with no "from": it says which roles you can take.' }
  if ('after' in how) return { ...not, why: `You were let go from ${name}: for ${how.after} seconds nothing came from you.` }
  if (how.by === agent) return { ...not, why: `You left ${name}.` }
  const line = lastLine(on.lines, one => one.component === name && one.action === 'leave' && one.by === how.by && one.from === how.from && one.answer?.done === true)
  return { ...not, why: line !== undefined && toldOne(on, line, role, rightsOf(role).sees) !== undefined
    ? `${how.by} let you go from ${name}, from the role ${how.from}.` : `You were let go from ${name}.` }
}
/** Sends every open look what changed since it was last told; one whose role is gone, or whose component is not seen any more, ends. */
export const tellOpen = (on: Inside): void => {
  for (const open of on.openLooks) {
    if (open.isNew) { open.isNew = false; continue }
    const { component } = open, found = roleFor(on, open.who.agent, open.role), not = 'done' in found ? howLost(on, open, found) : notSeen(on, found.rights, component)
    if ('done' in found || not !== undefined) { on.openLooks.delete(open); open.told(not!); continue }
    const { role, rights } = found, upTo = open.n, had = open.undone, isOther = (line: Line): boolean => line.n > upTo || undoneBy(had, line.n) !== line.undone
    // Set back or forward again, it is told those lines again that count now and did not, or the other way round (92).
    if (had !== on.undone) {
      open.undone = on.undone
      const again = rights.sees(component) ? linesTold(on, role, rights.sees, component, open.first - 1).find(isOther) : undefined
      if (again !== undefined) open.n = Math.min(upTo, again.n - 1)
    }
    for (let more = true; more;) {
      const { before } = open, now = allNow(on, open.who.agent, component, rights, before), changed: Entry[] = []
      for (const [name, one] of now) {
        const was = before.get(name)
        if (was === one) continue
        const told = was === undefined ? whole(one) : differs(was.use as Named<unknown>, one.use as Named<unknown>)
        if (was === undefined || Object.keys(told).length > 0) changed.push([name, told, one])
      }
      // Of what went, only the outermost is told: with it goes everything in it.
      for (const name of before.keys()) if (!now.has(name) && !changed.some(([other, told]) => told === null && isIn(name, other)))
        changed.push([name, null])
      const written = open.n === on.count || !rights.sees(component) ? [] : linesTold(on, role, rights.sees, component, open.n).filter(isOther)
      if (changed.length === 0 && written.length === 0 && open.time === on.time) { open.before = now, open.n = on.count; break }
      const answer = nextOf(on, open, changed, written)
      more = answer.cut !== undefined
      // What is as it was told is held as it is now, so that it is not worked out again.
      if (!more) open.before = now
      open.told(answer)
    }
  }
  on.lost.clear()
}
export const endLooks = (on: Inside, why: Answer): void => { for (const open of [...on.openLooks]) { on.openLooks.delete(open); open.told(why) } }

export const keyOf = (agent: string, once: string): string => `${agent}\n${once}`
/** A request that stayed open ends: it is written as one line, with the last that was carried out and its answer. Its levers are loose from then on.
 *  `isGone`: whoever held them did not end it themself. */
export const endRequest = (on: Inside, key: string, isGone: boolean, time = on.time): Answer | undefined => {
  const open = on.openRequests.get(key)
  if (open === undefined) return undefined
  on.openRequests.delete(key)
  open.off?.()
  if (open.hold !== undefined) on.loose.push({ hold: open.hold, from: open.sent.from, isGone })
  // The engine that carried it out reads it too, as any other: so it learns that what is no lever is not held open any more.
  const { who, sent, done: { carriedBy: _by, ...done } } = open, { answer } = done, line = addLine(on, who.agent, sent, done, time)
  return { ...answer, n: line.n, time: answer.time ?? line.time }
}
/** Before the session rests or ends, and when it starts again, all of them end; else only those whose role or component is gone.
 *  `time`: when they ended, where that is not now. */
export const endRequests = (on: Inside, which: 'all' | 'gone', time = on.time): void => {
  for (const [key, open] of [...on.openRequests])
    if (which === 'all' || !hasTaken(open.who.agent, on.copy.get(open.sent.from)) || !on.copy.has(open.sent.component)) endRequest(on, key, true, time)
}
