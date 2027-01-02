// The one form: a definition, a use, `at`, what stands under `engine`, `role` and `session`, visuals, a line, and the answer.
// A name of the model is told from a name of an author by where it stands: `properties`, `parameters` and `variables` hold only
// the names an author gives, and no check here reads a name inside them.

import { type Check, type Data, type Fault, type Named, type Shape, above0, byName, checked, data, dataWithNames, either, held, isNamed, lazy, listOf,
  notBelow0, number, oneOf, orNull, refuse, seconds, shape, text, under, whole, wrong, yes } from './data.ts'
import { type ComponentName, SESSION_ACTIONS, agent, componentName, definitionName, fullComponentName, isInOneOf, isPart, isSessionAction, outermostOf, part, placeOrOne, readComponentName,
  readDefinitionName } from './names.ts'
import { type ActionSpec, type Spec, action, spec, specKept, specForAll } from './spec.ts'

/** Where a component is put (12): metres from where the scenario around it is, or on the earth. `from` stands only in what is sent with an action. */
export type At = ({ readonly pos: readonly [number, number, number] } | { readonly lon: number; readonly lat: number;
  readonly up?: number }) & { readonly turn?: number; readonly from?: string }
/** `as`: a name of its own, and the name there (14). */
export type Link = { readonly to: string; readonly as?: Named<string> }
/** `kept`: it would not begin from what was kept of it, so the session cannot go on from there. */
export type Stands = { readonly time: number; readonly why: string; readonly kept?: true }
/** A file with its checksum, as a visual and an engine name one. */
/** `list`: the file is a list of files, those of its folder: each that it says counts as named here. */
export type FileForm = { readonly file: string; readonly checksum: string; readonly list?: true }
const folderOf = (file: string): string => file.slice(0, file.lastIndexOf('/') + 1)
/** What a file is called in the folder of a list, where it lies in one: `oslo.facts`. The list itself is not in it. */
export const inList = ({ file: said, list }: FileForm, name: string): string | undefined => {
  const folder = folderOf(said)
  return list && name !== said && name.startsWith(folder) ? name.slice(folder.length) : undefined
}
/** What stands under `engine`. `files` names the files its code reads: it is given those and no others.
 *  `program` names another program that does its work (32): it is run, and never read. The last two are written
 *  by the session only. */
export type EngineForm = {
  readonly code?: string; readonly moves?: readonly string[]; readonly files?: readonly FileForm[]
  readonly program?: FileForm
  readonly 'computed to'?: number; readonly stands?: Stands
}
/** The limits of a session (68): each a number, 0 or more, and the most. `carried`: the signs of all that one engine carries (39);
 *  `text` is held against what is sent, and not against that. `requests in` is said by the server alone:
 *  a scenario that says it does not start. */
export const LIMITS = ['components', 'far in', 'lines', 'speed', 'text', 'request', 'answer', 'carried', 'requests', 'requests in'] as const
export type Limits = { readonly [name in (typeof LIMITS)[number]]?: number }
/** An agent is let go from a role after so many real seconds with no look and no request from that role. */
export type LetGo = { readonly it: 'let go'; readonly after: number }
/** What stands under `role`. In a use null is "not said". Where it says no `when left`, an agent has it until it leaves or the
 *  session ends. `at most`: so many agents have it at once, and no more; said nowhere, any number. `taken by` is written by the session only. */
export type RoleForm = {
  readonly 'when left'?: LetGo | null; readonly for?: readonly string[] | null; readonly sees?: readonly string[] | null
  readonly requests?: readonly string[] | null; readonly changes?: readonly string[] | null; readonly 'at most'?: number | null;
  readonly 'taken by'?: readonly string[]
  /** Of those, the persons and AIs from whom nothing came from this role for 30 real seconds. The session only says so. */
  readonly away?: readonly string[]
}
export type WhenLeft = { readonly it: 'rests' | 'runs on' | 'ends'; readonly after?: number }
/** What stands under `session`: it holds where the scenario is the one that was requested. The last six are written by the
 *  session only: who started it, how fast the time runs now, the number of the first line it wrote itself, and the times it can be set back to. */
export type SessionForm = {
  readonly time?: number; readonly speed?: number; readonly date?: string; readonly 'when left'?: WhenLeft
  readonly 'keep writes'?: 'all' | 'none' | number; readonly limits?: Limits
  readonly 'started by'?: string; readonly 'runs at'?: number; readonly 'first line'?: number
  /** False: an engine of it would not begin from what was kept. Every role is told it, whether or not it sees that engine. */
  readonly 'goes on'?: false
  /** Of what is kept under the session's name: the number of the last line then. No look tells it. */
  readonly 'last line'?: number
  readonly 'goes back to'?: readonly number[]
  /** After it was set back: the last of the times it left, until it next keeps itself. */
  readonly 'goes forward to'?: number
  /** Under which release of its server the lines were written: each from its first line on, and with no name where that is not known. It is told
   *  and kept, and nothing that is carried out reads it. */
  readonly releases?: readonly UnderRelease[]
}
export type UnderRelease = { readonly 'first line': number; readonly release?: string }
/** A use says only what differs from its definition (16). In `contains`, null says that a component is not there (17). */
export type Use = {
  readonly of?: string; readonly at?: At; readonly link?: Link | null; readonly connected?: readonly string[]
  readonly parameters?: Named<Data>; readonly variables?: Named<Data>
  readonly engine?: EngineForm; readonly role?: RoleForm; readonly session?: SessionForm
  readonly contains?: Named<Use | null>; readonly written?: readonly Line[]
}
/** What a look gives as data: a component in the one form, whole, with what only a session knows. */
export type Seen = SeenInside & { readonly name: string }
/** A component told inside another: with `of`, `at` and `variables`; held open, whole (92) but for `where`, which
 *  follows from the `where` of the component looked at and each `at` on the way. */
export type SeenInside = Omit<Use, 'contains'> & {
  readonly 'moved by'?: string | null; readonly where?: At | null
  readonly 'may be requested'?: readonly string[]; readonly 'may be changed'?: readonly string[]
  /** Where not all of it may be changed from this role: the parameters that may be set, and nothing else (44). */
  readonly 'may be set'?: readonly string[] | null
  readonly contains?: { readonly [name: string]: SeenInside | null }
}
export type Visual = Named<Data>
export type Definition = {
  readonly form: 'definition/1'; readonly name: string; readonly means: string; readonly of?: string; readonly kept?: true
  readonly properties?: Named<Spec>; readonly parameters?: Named<Spec>; readonly variables?: Named<Spec>; readonly actions?: Named<ActionSpec>
  readonly visuals?: Named<Visual>; readonly takes?: readonly string[]
  readonly engine?: EngineForm; readonly role?: RoleForm; readonly session?: SessionForm; readonly at?: At
  readonly contains?: Named<Use | null>; readonly written?: readonly Line[]
}
/** One request with its answer, or what a log wrote of variables: written down and numbered (62, 67). */
export type Line = {
  readonly n: number; readonly time: number; readonly component: string
  readonly by?: string; readonly from?: string; readonly action?: string; readonly with?: Named<Data>; readonly answer?: Answer
  readonly through?: string; readonly once?: string; readonly tried?: true; readonly variables?: Named<Data>
  /** Of a later refusal (100): the number of the line of the request that is refused. */
  readonly refuses?: number
  /** It does not count now, for the session was set back over it (76): the number of the line whose `set` did that. */
  readonly undone?: number
  /** When it was written in real time, in UTC, as the server says. Left out: not known. It is told and kept, and nothing that is carried out reads it. */
  readonly 'written at'?: string
}
export const BECAUSE = ['message', 'name', 'role', 'data', 'engine', 'limit', 'server', 'agent'] as const
export type Because = (typeof BECAUSE)[number]
export type AnswerFault = { readonly component: string; readonly why: string }
type InEveryAnswer = { readonly told?: string; readonly n?: number; readonly time?: number; readonly faults?: readonly AnswerFault[] }
export type Done = InEveryAnswer & {
  readonly done: true; readonly now?: Use | null
  /** What was, to be sent back as it is (98): after `take out` with its name, so that `take in` takes it. */
  readonly was?: (Use & { readonly name?: string }) | null
  /** A component, a definition, a list of data that each say `name`; or a text, where the look asked for one. */
  readonly seen?: Seen | Definition | readonly Named<Data>[] | string
  readonly written?: readonly Line[]; readonly tells?: Data; readonly session?: string; readonly cut?: { readonly after: string }
  readonly stays?: readonly string[]; readonly 'keeps under'?: string
  /** Of a request that stays open: for so many real seconds from now, unless it is sent again. Left out: until it is ended, or whoever sent it is gone. */
  readonly 'held for'?: number
}
export type Refused = InEveryAnswer & { readonly done: false; readonly why: string; readonly instead: string; readonly because: Because }
/** Every answer says whether it was done (97). */
export type Answer = Done | Refused

const xyz: Check<readonly [number, number, number]> = (x, here, faults) => {
  const read = listOf(number)(x, here, faults)
  if (read.length !== 3) wrong(faults, here, 'pos is [x, y, z] in metres')
  return [read[0] ?? 0, read[1] ?? 0, read[2] ?? 0]
}
const atWith = (from: Named<Check<unknown>>): Shape<At> =>
  shape<At>({ pos: xyz, turn: number, lon: number, lat: number, up: number, ...from }, [], (read, here, faults) => {
  const earth = 'lon' in read || 'lat' in read || 'up' in read
  if (earth === 'pos' in read) wrong(faults, here, 'says "pos", or "lon" and "lat": not both and not neither')
  else if (earth && !('lon' in read && 'lat' in read)) wrong(faults, here, 'says "lon" and "lat" together')
})
export const at = atWith({}), atSent = atWith({ from: componentName })
export const link = shape<Link>({ to: componentName, as: byName(part, isPart) }, ['to'])

const stands = shape<Stands>({ time: notBelow0, why: text, kept: oneOf<true>(true) }, ['time', 'why'])
const file = shape<FileForm>({ file: text, checksum: text, list: yes }, ['file', 'checksum'], (read, here, faults) => {
  if (read.list && !read.file?.includes('/')) wrong(faults, here, 'a list lies in a folder with the files it says, and in no other: "map/list.json"')
})
const engineNames = { code: part, moves: listOf(definitionName), files: listOf(file), program: file }, engineBySession = { 'computed to': notBelow0, stands }
const engineIn = (definition: boolean, bySession: boolean): Check<EngineForm> =>
  definition || bySession ? shape<EngineForm>({ ...(definition ? engineNames : {}), ...(bySession ? engineBySession : {}) })
  : refuse('under "engine" of a use only the session writes: no use changes "code", "moves", "files" or "program" (23)')

/** Whether a place may be seen where these are, all read from one scenario. False: it surely is not. Of two names that do not begin alike, one of them full or
 *  further up than the other, only a session can tell, and they are let through. The places are read once, however many are held against them. */
const mayBeSeen = (sees: readonly string[]): ((place: string) => boolean) => {
  const read = sees.map(readComponentName), first = read[0]
  const asFull = (one: ComponentName | undefined): string | undefined =>
    (one !== undefined && first !== undefined && one.full === first.full && one.up === first.up ? `/${one.parts.join('/')}` : undefined)
  const all = read.map(asFull)
  if (all.includes(undefined)) return () => true
  const isSeen = isInOneOf(all as string[])
  return place => { const one = asFull(readComponentName(place)); return sees.length > 0 && (one === undefined || isSeen(one)) }
}
const WHO = ['person', 'ai', 'engine', 'whoever started']
const forWhom: Check<string> = (x, here, faults) => (WHO.includes(x as string) ? (x as string) : agent(x, here, faults))
const letGo = shape<LetGo>({ it: oneOf('let go'), after: notBelow0 }, ['it', 'after'])
const atLeast1: Check<number> = (x, here, faults) => (whole(x, here, faults) > 0 ? (x as number)
  : (wrong(faults, here, 'is a number of agents, at least 1'), 1))
const roleNames = {
  'when left': letGo, for: listOf(forWhom), sees: listOf(componentName), requests: listOf(placeOrOne), changes: listOf(placeOrOne),
  'at most': atLeast1,
}
const roleInUse = Object.fromEntries(Object.entries(roleNames).map(([name, check]) => [name, orNull(check as Check<unknown>)]))
export const roleIn = (bySession: boolean, definition: boolean): Shape<RoleForm> => shape<RoleForm>({
  ...(definition ? roleNames : roleInUse), ...(bySession ? { 'taken by': listOf(agent), away: listOf(agent) } : {}),
}, [], (read, here, faults) => {
  // Where a form says `sees`, what it lets request and change is held to it (43). The whole role is checked where a scenario starts.
  const isSeen = read.sees && mayBeSeen(read.sees)
  if (isSeen) for (const list of ['requests', 'changes'] as const) for (const place of read[list] ?? [])
    if (!isSeen(place))
      wrong(faults, under(here, list), `"${place}" is not seen: every place in "${list}" is also in "sees"`)
})

const DATE = /^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)$/
const date = held(x => typeof x === 'string' && DATE.test(x), 'is not a day and hour with its zone, as 2027-01-12T07:00:00+01:00', '')
export const whenLeft = shape<WhenLeft>({ it: oneOf('rests', 'runs on', 'ends'), after: notBelow0 }, ['it'])
export const allNoneOrSeconds: Check<'all' | 'none' | number> = either(x => typeof x === 'number', notBelow0, oneOf('all', 'none'))
const limits = shape<Limits>(Object.fromEntries(LIMITS.map(name => [name, notBelow0])))
const sessionNames = { time: seconds, speed: notBelow0, date, 'when left': whenLeft, 'keep writes': allNoneOrSeconds, limits }
const sessionBySession = { 'goes on': oneOf<false>(false), 'started by': agent, 'runs at': notBelow0, 'first line': whole, 'last line': whole, 'goes back to': listOf(notBelow0), 'goes forward to': notBelow0,
  releases: listOf(shape<UnderRelease>({ 'first line': whole, release: text }, ['first line'])) }
export const sessionIn = (bySession: boolean): Shape<SessionForm> => shape<SessionForm>({ ...sessionNames, ...(bySession ? sessionBySession : {}) })

const read4 = shape<Visual>({ file: text, checksum: text, list: yes, shows: byName(part, isPart), code: part }, [], (read, here, faults) => {
  if (('file' in read) !== ('checksum' in read)) wrong(faults, here, 'a file is written with its checksum: {"file": …, "checksum": …}')
  else if ('list' in read) file(Object.fromEntries(Object.entries(read).filter(([name]) => file.names.includes(name))), here, faults)
})
/** A visual is data with names, checked by views of its sort. Four names are read by all: a file with its checksum, `shows`, `code`. */
export const visual: Check<Visual> = (x, here, faults) => {
  const read = dataWithNames(x, here, faults)
  read4(Object.fromEntries(Object.entries(read).filter(([name]) => read4.names.includes(name))), here, faults)
  return read
}

const WRITTEN_AT = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/
const writtenAt = held(x => typeof x === 'string' && WRITTEN_AT.test(x), 'is not a real time in UTC, as 2026-12-31T09:12:05Z', '')
export const line: Shape<Line> = shape<Line>({
  n: whole, time: notBelow0, component: fullComponentName, by: agent, from: fullComponentName, action: part, with: dataWithNames,
  answer: lazy(() => answer), through: fullComponentName, once: part, tried: yes, refuses: whole, undone: whole, variables: byName(data, isPart), 'written at': writtenAt,
}, ['n', 'time', 'component'], (read, here, faults) => {
  if (read.refuses !== undefined && (read.by ?? read.from ?? read.with) !== undefined)
    wrong(faults, here, 'a line that refuses an earlier request says no "by", "from" or "with": they stand in the line it refuses')
  if ((read.action === undefined) === (read.variables === undefined))
    wrong(faults, here, 'a line has an action with its answer, or variables: not both and not neither')
  else if (read.action !== undefined && read.answer === undefined) wrong(faults, here, 'a request is written with its answer')
})
/** `written`: lines in the order of `n`. */
export const lines: Check<Line[]> = (x, here, faults) => {
  const read = listOf(line)(x, here, faults)
  read.forEach((l, i) => { if (i > 0 && l.n <= read[i - 1]!.n) wrong(faults, `${here}[${i}]`, 'the lines are not in the order of n') })
  return read
}

// A use is read in five ways: as people write it or as the session writes it, at the top or inside `contains`; and as it is sent with a request, which brings
// no lines: a line has an answer, and an answer whole definitions.
const useNames = (bySession: boolean, top: boolean, isSent = false): Named<Check<unknown>> => ({
  of: definitionName, at, link: orNull(link), connected: listOf(componentName), parameters: byName(data, isPart), variables: byName(data, isPart),
  engine: engineIn(false, bySession), role: roleIn(bySession, false),
  session: top ? sessionIn(bySession) : refuse('"session" is said of the scenario that was requested, not of a scenario inside'),
  contains: byName(orNull(lazy(() => (bySession ? insideBySession : isSent ? insideSent : inside))), isPart, '/'),
  written: isSent ? refuse('lines are written by the session only: send it with no "written"') : lines,
})
export const useAsSent = useNames(false, true, true)
export const use = shape<Use>(useNames(false, true)), useBySession = shape<Use>(useNames(true, true)), useSent = shape<Use>(useAsSent)
const inside = shape<Use>(useNames(false, false)), insideBySession = shape<Use>(useNames(true, false)), insideSent = shape<Use>(useNames(false, false, true))
// What an open look tells of a component that is moved by nothing any more is `null` (92).
const seenOnly = { name: fullComponentName, 'moved by': orNull(fullComponentName), where: orNull(at), 'may be requested': listOf(part),
  'may be changed': listOf(oneOf(...SESSION_ACTIONS)), 'may be set': orNull(listOf(part)) }
const seenNames = { ...useNames(true, true), ...seenOnly, contains: byName(orNull(lazy(() => seenInside)), isPart, '/') }
export const seen = shape<Seen>(seenNames, ['name']), seenInside: Check<SeenInside> = shape<SeenInside>(seenNames)

/** For whom a definition under an agent's name is, beside that agent: names of agents, or all (70). */
const form = held<'definition/1'>(x => x === 'definition/1', x => `the form ${JSON.stringify(x)} is not known: this reads "definition/1"`, 'definition/1')
const LISTS = ['properties', 'parameters', 'variables', 'actions'] as const
/** The names used more than once across the four lists of a definition, each where it stands the second time. */
export const usedTwice = (read: Pick<Definition, (typeof LISTS)[number]>): readonly (readonly [list: string, name: string])[] => {
  const used = new Set<string>()
  return LISTS.flatMap(list => Object.keys(read[list] ?? {}).flatMap(name => { const twice = used.has(name); used.add(name); return twice
    ? [[list, name] as const] : [] }))
}
const definitionBy = (kept: boolean): Shape<Definition> => shape<Definition>({
  form, name: definitionName, means: text, of: definitionName, kept: yes,
  properties: byName(specForAll, isPart), parameters: byName(specForAll, isPart), variables: byName(kept ? specKept : spec, isPart), actions: byName(action, isPart),
  visuals: byName(visual, isPart), takes: listOf(definitionName), engine: engineIn(true, kept), role: roleIn(kept, true),
    session: sessionIn(kept), at,
  contains: byName(orNull(kept ? insideBySession : inside), isPart, '/'), written: lines,
}, ['form', 'name', 'means'], (read, here, faults) => {
  const first = readDefinitionName(read.name)?.name.split('/')[0] ?? ''
  for (const [list, name] of usedTwice(read)) wrong(faults, under(here, `${list}.${name}`),
    `the name "${name}" is used twice: a name is used once across properties, parameters, variables and actions`)
  for (const list of LISTS) for (const name of Object.keys(read[list] ?? {})) {
    // What a session keeps of a component that is taken out says it as a variable, as an engine computed it (12).
    if (name === 'at' && !(kept && list === 'variables')) wrong(faults, under(here, `${list}.at`),
      '"at" says where a component is, and is no name of an author: where an engine has moved it to, the variable "at" says without the definition')
    if (list === 'actions' && isSessionAction(name))
      wrong(faults, under(here, `actions.${name}`), `"${name}" is an action every component offers: no action of a component's own has this name`)
  }
  // A definition that is of no other says the whole role: without "sees" nothing is seen from it (43).
  if (read.of === undefined && read.role !== undefined && read.role.sees === undefined) for (const list of ['requests', 'changes'] as const)
    if (read.role[list]?.length) wrong(faults, under(here, `role.${list}`), `the role says no "sees": every place in "${list}" is also in "sees"`)
  // Two visuals of two definitions, one with the list and one with a file of its folder, nothing holds against each other: a view reads both.
  const files = ([...read.engine?.files ?? [], ...Object.values(read.visuals ?? {})] as FileForm[]).filter(one => typeof one.file === 'string')
  const lists = new Map<string, string>()
  for (const { file, list } of files) if (list && !lists.has(folderOf(file))) lists.set(folderOf(file), file)
  // Each is held against the first list of the outermost folder it lies in: where two lists lie in one folder, or one in the other's, that finds one of them.
  const liesIn = lists.size === 0 ? () => undefined : outermostOf([...lists.keys()])
  for (const { file: other } of files) {
    const folder = folderOf(other), by = folder === '' ? undefined : lists.get(liesIn(folder) ?? '')
    if (by !== undefined && by !== other) wrong(faults, here, `the file "${other}" lies in the folder of the list "${by}": its list names it, and no definition does`)
  }
  // Whose a definition is, its first part says (9). Only a session writes under `session` and `agent`, and it says `kept`.
  if (kept !== (first === 'session' || first === 'agent'))
    wrong(faults, under(here, "name"), kept ? 'what a session wrote lies under "session" or "agent"'
    : 'no file that people write begins with "session" or "agent"')
})
const asPeopleWrite = definitionBy(false), asKept = definitionBy(true)
export const definition: Check<Definition> = (x, here, faults) => (isNamed(x) && x.kept === true ? asKept : asPeopleWrite)(x, here, faults)

const fault = shape<AnswerFault>({ component: fullComponentName, why: text }, ['component', 'why'])
const seenList = listOf<Named<Data>>((x, here, faults) => { const read = dataWithNames(x, here, faults);
if (typeof read.name !== 'string') wrong(faults, here, 'says no "name"'); return read })
const anySeen: Check<Seen | Definition | readonly Named<Data>[] | string> =
  either(x => typeof x === 'string', text, either(Array.isArray, seenList, either(x => isNamed(x) && 'form' in x, definition, seen)))
// What "take out" answers under `was` is sent back as it is with "take in", which needs a name (98).
const wasSo = shape<Use & { readonly name?: string }>({ ...useNames(true, true), name: part })
export const answer: Shape<Answer> = shape<Answer>({
  done: oneOf(true, false), told: text, now: orNull(useBySession), was: orNull(wasSo), seen: anySeen, written: lines, tells: data, session: part,
  stays: listOf(definitionName), 'keeps under': definitionName, 'held for': above0,
  n: whole, time: notBelow0, why: text, instead: text, because: oneOf(...BECAUSE), faults: listOf(fault),
    cut: shape<{ readonly after: string }>({ after: text }, ['after']),
}, ['done'], (read, here, faults: Fault[]) => {
  const refusal = ['why', 'instead', 'because'].filter(name => name in read)
  if (read.done ? refusal.length > 0 : refusal.length < 3)
    wrong(faults, here, read.done ? `what was done says no "${refusal[0]}"` : 'a refusal says "why", "instead" and "because"')
})

/** How a look with no session tells a session (87). */
export type Listed = {
  readonly name: string; readonly scenario: string; readonly is: 'running' | 'resting'; readonly roles: readonly string[]
  /** What the agent may in it: one of the three words, and by "in charge" they end it. Left out: they were let in for roles alone. */
  readonly may?: string
}
/** What a look at all of one's own tells of each: a session, with its scenario, or a definition the agent kept, with what it means. It wakes none. */
export type ListedOwn = {
  readonly name: string
  readonly scenario?: string; readonly is?: 'running' | 'resting'; readonly roles?: readonly string[]
  /** What the agent may in the session: one of the three words, or nothing where it was let in for a role alone. */
  readonly may?: string
  readonly means?: string
  /** The bytes it has on the disk, and the real time, in UTC, at which anybody last came to it or it was kept. */
  readonly bytes: number; readonly last: string
  /** The persons who have a role in the session, without whoever looks. */
  readonly others?: number
  /** The real time at which it goes into the bin where nobody comes to it. Left out: it runs, or that is switched off. */
  readonly 'bin at'?: string
  /** Of what the agent kept, where others may use it too: everybody now, or some. */
  readonly 'open to'?: 'everybody' | 'some'
  /** Who kept it, of what somebody else kept and let the agent in to. To whoever looks after the server it is told of everything: who started or kept it, and how many
   *  numbers lie under the name of what was kept. */
  readonly whose?: Whose; readonly numbers?: number
  /** Of a group: what people call it, and how many are in it now. */
  readonly called?: string; readonly people?: number
  /** Of what a group has: from when and until when, where that is said. */
  readonly from?: string; readonly until?: string
}
export type Whose = { readonly person: string; readonly called?: string }
/** The same of what lies in the agent's bin. */
export type ListedBin = {
  readonly name: string; readonly called?: string; readonly scenario?: string; readonly means?: string; readonly bytes: number
  readonly whose?: Whose; readonly numbers?: number
  /** When it came there, and who put it there: a person or an AI as it is written, "administrator" for whoever looks after the server, or nobody where it had
   *  rested for too long. */
  readonly since: string; readonly by?: string
  /** The real time from which on it is gone. Left out: that is switched off. */
  readonly 'gone at'?: string
}
/** One limit, as a look at the limits tells it. */
export type ListedLimit = {
  readonly name: string
  /** What it holds. `off`: it is switched off. */
  readonly is: number | 'off'
  readonly in: 'bytes' | 'seconds' | 'signs' | 'times' | 'each'
  readonly means: string
  /** Who can change it: whoever runs the server sets it or switches it off, and with `a scenario` a scenario may say less too; or it fits the machine and is changed in the program alone. */
  readonly 'changed by': 'a scenario' | 'whoever runs the server' | 'the program'
  /** What the program has. Left out: no other than it is now. */
  readonly 'as built'?: number | 'off'
  /** What it is set to, where that holds only once the server has started again. */
  readonly 'next start'?: number | 'off'
  /** From when on it holds where it is set here. Left out: it is not set here. */
  readonly holds?: 'at once' | 'for sessions that start or go on from then' | 'once the server has started again'
}
/** The rows of the table of names that stand in this file. */
export const NAMES: Named<readonly string[]> = {
  'a definition': asPeopleWrite.names, 'a use': use.names, 'one property, parameter, variable': spec.names, 'an action': action.names,
  engine: Object.keys(engineNames), 'a file': file.names, limits: LIMITS, role: Object.keys(roleNames), session: Object.keys(sessionNames),
  'a session, in the answer to a look with no session': ['name', 'scenario', 'is', 'roles'], 'when left': whenLeft.names, at: atSent.names,
  link: link.names, 'a visual': read4.names, 'a line': line.names, 'an answer': answer.names,
  'written by the session only, at a component': Object.keys(seenOnly), 'written by the session only, under engine': Object.keys(engineBySession),
  'written by the session only, under role': ['taken by', 'away'], 'written by the session only, under session': Object.keys(sessionBySession),
}

export const checkDefinition = checked(definition)
/** A use as people write it and as it is sent with a request. */
export const checkUse = checked(use)
/** A component as a look gives it. */
export const checkSeen = checked(seen)
export const checkVariableAt = checked(at), checkAtSent = checked(atSent)
export const checkLine = checked(line)
export const checkAnswer = checked(answer)
