// From a definition to a session that runs (89), and from a session that rests to the same session going on (78).

import { namesWrongIn, wrongIn } from './check.ts'
import { refusedFor } from './change.ts'
import { type Wrong, copyWith } from './copy.ts'
import { end, roomFor, round, startEngine } from './engines.ts'
import type { Definition, Refused, SessionForm } from './form.ts'
import type { Given } from './given.ts'
import { grow } from './grow.ts'
import { type Inside, letsOthers } from './inside.ts'
import { bytesOf, limitsOf, no } from './limits.ts'
import { cutLogs, logLinesInMemory, releasesFrom } from './lines.ts'
import { keptTime, plainName } from './names.ts'
import { nearIn } from './near.ts'
import { requestsOfEngines } from './request.ts'
import { readUndone, unmarked } from './undone.ts'
import { type Reader, type Who, readerOf } from './whole.ts'

/** Whether this is the session itself, at rest. */
export const goesOn = (given: Pick<Given, 'scenario' | 'name'>): boolean => plainName(given.scenario) === `session/${given.name}`

const startsNot = ({ scenario }: Given, wrong: readonly Wrong[]): Refused => {
  const refusal = refusedFor(() => true, wrong, 'Mend what "faults" names, and start it again.')
  return { ...refusal, why: `The scenario ${scenario} does not start: ${refusal.why}.` }
}
/** Everything a session holds, before any engine runs; or why the scenario does not start, with the first of what is wrong with it. */
export const insideOf = async (given: Given, who: Who): Promise<Inside | Refused> => {
  const reader: Reader = readerOf(given.definitions, given.name, given['may with']), rests = goesOn(given), rested = rests ? await reader.read(given.scenario)
    : undefined
  const refuse = (because: Refused['because'], why: string): Refused => no(because,
    `The scenario ${given.scenario} does not start: ${why}.`, 'Mend what is wrong, and start it again.')
  const whole = await reader.whole(rested?.of ?? given.scenario, rests ? undefined : who)
  if (typeof whole === 'string') return refuse('name', whole)
  const own: Definition = rested ?? whole.definition, says: SessionForm = rested?.session ?? whole.definition.session ?? {}
  const limits = limitsOf(given.limits ?? {}, rests ? { ...says, limits: whole.definition.session?.limits ?? {} } : says, rests)
  if (typeof limits === 'string') return refuse('limit', limits)
  const time = says.time ?? 0, growing = { reader, time, brings: true, ...(rests ? { goesOn: true } : { who, limits }) }
  const grown = await grow({ ...growing, ...(rested ? { from: rested } : {}) }, '/', rested ? {} : { of: whole.definition.name })
  const copy = copyWith(grown.here), wrong = [...grown.refused, ...(rests ? [] : wrongIn(copy, grown.here.map(here => here.name)))]
  if (wrong.length > 0) return startsNot(given, wrong)
  const lines = unmarked(own.written ?? []), logs = given.logs ?? logLinesInMemory()
  logs.drop()
  let count = lines.at(-1)?.n ?? 0
  for (const [log, written] of grown.written) { logs.add(log, unmarked(written)); count = Math.max(count, written.at(-1)?.n ?? 0) }
  if (lines.length > (limits.lines ?? Infinity) && !rests)
    return refuse('limit', `it brings ${lines.length} lines, and the session holds at most ${limits.lines}`)
  const linesHave = lines.reduce((sum, line) => sum + bytesOf(line), 0), most = given['lines have'] ?? Infinity
  if (linesHave > most && !rests) return refuse('limit', `its lines have ${linesHave} bytes, and those of a session at most ${most}`)
  const { time: _time, speed: itsSpeed = 1, 'started by': startedBy = who.agent, 'first line': firstLine = count + 1, 'runs at': _runsAt, 'last line': _lastLine, releases = [], ...rest } = says
  const speed = Math.min(itsSpeed, limits.speed ?? Infinity)
  const goesBackTo = (rests ? await given.definitions.names(`session/${given.name}`) : []).flatMap(name => {
    const its = keptTime(name)
    return its === undefined ? [] : [{ name, time: its.time, left: its.time > time, carriedOut: [] }]
  }).sort((a, b) => a.time - b.time)
  const on: Inside = {
    given, name: given.name, reader, copy, logs, startedBy, says: rest, limits, time, speed, runsAt: speed, count, firstLine, lines, linesHave, releases: releasesFrom(releases, count + 1, given.stamps),
      undone: readUndone([...own.written ?? [], ...[...grown.written.values()].flat()]),
      heard: [], carriedOut: [], later: [], goesBackTo, keptAt: time,
    waiting: [], isComputing: false, openLooks: new Set(), openRequests: new Map(), ranOut: new WeakMap(), loose: [], moves: 0, lost: new Map(), real: 0, left: 0, lastFrom: new Map(), sent: new Map(), since: -Infinity,
  }
  cutLogs(on)
  return on
}
/** Starts every engine, each on what its definition and the scenario say (40); one that stood when the session rested stands still. Then
 *  each computes once, with no time passed, but those that go on from variables they left (35). Then the names in parameters are
 *  looked at, but in a session that goes on: where one leads nowhere nothing has started, and why is given back (11). So it is, and no engine
 *  was started, where there is no room for their programs. */
export const startEngines = async (on: Inside): Promise<Refused | undefined> => {
  const names = goesOn(on.given) ? [] : [...on.copy.all()].map(here => here.name)
  const starts = nearIn(on.copy).engines.filter(name => on.copy.get(name)!.engine!.stands === undefined), room = await roomFor(on, starts)
  if (typeof room !== 'function') { on.logs.drop(); return room }
  for (const name of starts) { await letsOthers(on); await startEngine(on, name) }
  await round(on, on.time, 'started')
  room()
  const wrong = namesWrongIn(on.copy, names)
  if (wrong.length > 0) {
    await end(on, [...on.copy.all()].flatMap(here => here.runs ?? []))
    on.logs.drop()
    return startsNot(on.given, wrong)
  }
  on.given['has begun']?.()
  await requestsOfEngines(on)
  return undefined
}
