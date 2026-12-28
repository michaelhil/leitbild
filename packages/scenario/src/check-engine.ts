// The standard check of an engine (40): keep, start from what was kept, compute further, and compare with the session that went on,
// with nothing written down. When it first computes, what others may still take in is not there (34), and it goes on. Every engine passes it before it is used. It is exported, so a test of an engine is one call.

import { type Data, type Named, isNamed, saidOf } from './data.ts'
import type { Definitions } from './definitions.ts'
import { type EngineCode, type Read, isRefusal } from './engine.ts'
import type { Answer, Definition, Refused, Seen, Use } from './form.ts'
import type { Given, Session } from './given.ts'
import { fullName, isIn, plainName, withNoVariable } from './names.ts'
import { startSession } from './session.ts'

export type EngineTried = {
  /** Where the definitions lie. What is kept to be compared is written there too, under `session/`. */
  readonly definitions: Definitions
  readonly code: Named<EngineCode>
  /** A scenario with the engine in it. */
  readonly scenario: string
  readonly files?: Given['files']; readonly programs?: Given['programs']; readonly 'program files'?: Given['program files']
  readonly step?: number
  /** The time it is kept at, and how many seconds both sessions go on. */
  readonly 'kept at': number; readonly further: number
  /** How far a number may be off, where the engine does not go on exactly: one for all, or by the name of a variable, as `flow` of every
   *  component or `/plant/loop.flow` of that one, which goes first. Left out: 0. */
  readonly tolerance?: number | Named<number>
  /** The same in seconds, for an engine that passes a mark a step sooner or later: it may have what the session that went on had there at a
   *  step no further away than that, and no further than `further`; a number, within its `tolerance` of that. Left out: 0. */
  readonly 'tolerance in time'?: number | Named<number>
  /** What is requested before it is kept, each at its time: so the engine is kept in the middle of something. */
  readonly requests?: readonly { readonly time: number; readonly component: string; readonly action: string; readonly with?: Named<Data> }[]
}
const BY = 'person one', DESK = 'desk of the check'

/** The full names in data. */
const namesOf = (x: Data | undefined): string[] => (typeof x === 'string' ? (x.startsWith('/') ? [withNoVariable(x)] : [])
  : typeof x === 'object' && x !== null ? Object.values(x).flatMap(one => namesOf(one as Data)) : [])
/** The code of engines, and what each does where it first computes and what its parameters name in another engine is not there yet: that
 *  engine may take it in at the same time. It leaves the name for its next computing; one that refuses or fails is told. */
const notThereYet = (code: Named<EngineCode>, tell: (fault: string) => void): Named<EngineCode> => {
  const engines = new Set<string>()
  return Object.fromEntries(Object.entries(code).map(([called, starts]): [string, EngineCode] => [called, async started => {
    const engine = await starts(started)
    engines.add(started.engine)
    if (isRefusal(engine)) return engine
    let first = true
    return { ...engine, compute: async (to, read) => {
      if (!first) return engine.compute(to, read)
      first = false
      const own = [read.engine, ...read.moves], hidden = new Set(own.flatMap(name => namesOf(read.component(name)?.parameters)).filter(name =>
        !own.includes(name) && !isIn(read.engine, name) && [...engines].some(other => name !== other && isIn(name, other))))
      if (hidden.size === 0) return engine.compute(to, read)
      const less = Object.assign(Object.create(read) as Read, { component: (name: string) => (hidden.has(name) ? undefined : read.component(name)) })
      const not = (why: string): void => tell(`${read.engine} does not leave a name for its next computing: when it first computes, ${[...hidden].join(', ')} may not be there yet. ${why}`)
      try {
        const gave = await engine.compute(to, less)
        if (isRefusal(gave)) not(gave.why)
        return gave
      } catch (failure) { not(`Its code failed: ${String(failure)}`); throw failure }
    } }
  }]))
}

/** What is wrong, in words; an empty list where the engine goes on as it was. */
export const checkEngine = async (tried: EngineTried): Promise<string[]> => {
  const { definitions, 'kept at': keptAt, further, requests = [], tolerance = 0, 'tolerance in time': inTime = 0 } = tried, faults: string[] = []
  const from = `/${DESK}`, desk = 'tools/desk of the check', withDesk = 'tools/scenario of the check'
  const base = await definitions.read(tried.scenario)
  if (base === undefined) return [`there is no definition ${tried.scenario}`]
  // Its own desk sees everything, whatever roles the scenario has.
  const more: Named<Definition> = {
    [desk]: { form: 'definition/1', name: `${desk}#1`, means: 'The desk from which an engine is checked.',
      role: { sees: ['/'], requests: ['/'], changes: ['/'] } },
    [withDesk]: { form: 'definition/1', name: `${withDesk}#1`, means: 'The scenario with the desk of the check.', of: base.name,
      contains: { [DESK]: { of: desk } } },
  }
  const port: Definitions = {
    read: name => saidOf(more, plainName(name)) ?? definitions.read(name), write: one => definitions.write(one), takeAway: name =>
      definitions.takeAway(name),
    find: name => saidOf(more, plainName(name))?.name ?? definitions.find(name), names: (under, every) => definitions.names(under, every),
  }
  const start = async (name: string, scenario: string, code = tried.code): Promise<Session | undefined> => {
    const { session, answer } = await startSession({
      definitions: port, code, name, by: BY, scenario, ...(tried.files ? { files: tried.files } : {}), ...(tried.programs ? { programs: tried.programs } : {}),
        ...(tried['program files'] ? { 'program files': tried['program files'] } : {}),
        ...(tried.step ? { step: tried.step } : {}),
    })
    if (session === undefined) faults.push(`${scenario}: ${(answer as Refused).why}`)
    return session
  }
  const say = (answer: Answer, what: string): Answer => { if (!answer.done) faults.push(`${what}: ${answer.why}`); return answer }
  const toDesk = async (session: Session): Promise<void> => {
    say(await session.request(BY, { component: from, action: 'take' }), 'the desk of the check is not taken')
    say(await session.request(BY, { from, component: '/', action: 'set', with: { session: { speed: 1, 'when left': { it: 'runs on' } } } }),
      'its speed is not set')
  }
  const all = async (session: Session): Promise<ReadonlyMap<string, Use>> => {
    const out = new Map<string, Use>()
    const walk = async (name: string): Promise<void> => {
      const answer = say(await session.look(BY, { from, component: name }), `a look at ${name}`), seen = answer.done ? answer.seen as Seen : undefined
      if (seen === undefined) return
      out.set(name, seen as Use)
      for (const inner of Object.keys(seen.contains ?? {})) await walk(name === '/' ? `/${inner}` : `${name}/${inner}`)
    }
    await walk('/')
    return out
  }
  const first = 'check-of-engine-1', as = `session/${first}/kept`
  const goesOn = await start(first, withDesk, notThereYet(tried.code, fault => faults.push(fault)))
  if (goesOn === undefined) return faults
  await toDesk(goesOn)
  let now = 0
  for (const { time, ...request } of [...requests].sort((a, b) => a.time - b.time)) {
    if (time > now) await goesOn.pass(time - now), now = time
    say(await goesOn.request(BY, { from, ...request }), `${request.action} of ${request.component}`)
  }
  if (keptAt > now) await goesOn.pass(keptAt - now)
  const answer = say(await goesOn.request(BY, { from, component: '/', action: 'keep',
    with: { as, means: 'What the check of an engine kept.' } }), 'it is not kept')
  if (!answer.done) return faults
  // What a session kept for itself another may not read: the check gives it to the second session under its own name.
  const second = 'check-of-engine-2', kept = await definitions.read(as), again = `session/${second}/kept`
  await definitions.write({ ...kept!, name: again })
  const fromKept = await start(second, again)
  if (fromKept === undefined) return faults
  await toDesk(fromKept)
  // The seconds pass in both at once, so that their steps are the same: a step at a time where the session that goes on is looked at on the way.
  const around = Math.min(further, Math.max(0, ...(typeof inTime === 'number' ? [inTime] : Object.values(inTime))))
  const was: { readonly off: number; readonly all: ReadonlyMap<string, Use> }[] = []
  const looking = async (sessions: readonly Session[], from: number, to: number): Promise<void> => {
    for (let off = from; to - off > 1e-9;) {
      const next = Math.min(tried.step ?? 1, to - off)
      await Promise.all(sessions.map(session => session.pass(next)))
      off += next, was.push({ off, all: await all(goesOn) })
    }
  }
  if (further > around) await Promise.all([goesOn.pass(further - around), fromKept.pass(further - around)])
  if (around > 0) was.push({ off: -around, all: await all(goesOn) }), await looking([goesOn, fromKept], -around, 0)
  const [a, b] = [await all(goesOn), await all(fromKept)]
  await looking([goesOn], 0, around)
  const said = (one: number | Named<number>): ((name: string, variable: string) => number) => {
    if (typeof one === 'number') return () => one
    const full = Object.fromEntries(Object.entries(one).map(([name, x]) => [name.includes('.') ? fullName('/', name) ?? name : name, x]))
    return (name, variable) => saidOf(full, `${name}.${variable}`) ?? saidOf(full, variable) ?? 0
  }
  const far = said(tolerance), long = said(inTime)
  /** `near`: what the session that went on had there at the steps around. Each number, text and so on by itself, also in a list or in data. */
  const compare = (x: Data | undefined, y: Data | undefined, most: number, near: readonly (Data | undefined)[]): boolean =>
    (Array.isArray(x) && Array.isArray(y) && x.length === y.length
      ? x.every((item, i) => compare(item, y[i], most, near.map(one => (Array.isArray(one) ? one[i] as Data : undefined))))
    : isNamed(x) && isNamed(y) ? [...new Set([...Object.keys(x), ...Object.keys(y)])].every(name =>
      compare(x[name] as Data, y[name] as Data, most, near.map(one => (isNamed(one) ? one[name] as Data : undefined))))
    : x === y || (typeof x === 'number' && typeof y === 'number' && Math.abs(x - y) <= most) || near.some(one => compare(one, y, most, [])))
  for (const [name, use] of a) {
    const other = b.get(name)
    if (other === undefined) { faults.push(`${name} is not there in what was started from what was kept`); continue }
    if (use.engine?.stands !== undefined) faults.push(`${name} stands: ${use.engine.stands.why}`)
    if (other.engine?.stands !== undefined) faults.push(`${name} stands, started from what was kept: ${other.engine.stands.why}`)
    for (const variable of new Set([...Object.keys(use.variables ?? {}), ...Object.keys(other.variables ?? {})])) {
      const x = saidOf(use.variables, variable), y = saidOf(other.variables, variable)
      const near = was.filter(({ off }) => Math.abs(off) <= long(name, variable) + 1e-9).map(one => saidOf(one.all.get(name)?.variables, variable))
      if (!compare(x, y, far(name, variable), near)) faults.push(`${name}.${variable} is ${JSON.stringify(x)}, and started from what was kept ${JSON.stringify(y)}`)
    }
  }
  for (const name of b.keys()) if (!a.has(name)) faults.push(`${name} is there only in what was started from what was kept`)
  for (const session of [goesOn, fromKept]) await session.request(BY, { component: '/', action: 'end' })
  return faults
}
