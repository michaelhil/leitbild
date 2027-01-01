// From the copy to the one form: what differs from the definitions (69). It writes what is kept, a session that rests (78), and what
// an answer says was so (98).

import { namesWrongIn, wrongIn } from './check.ts'
import { refusedFor } from './change.ts'
import { type InCopy, copyWith, within } from './copy.ts'
import { type Data, type Mutable, type Named, inOneText, same, saidOf, tidy } from './data.ts'
import type { NotAfter } from './definitions.ts'
import { type Definition, type Limits, type Line, type Refused, type RoleForm, type SessionForm, type Use, checkDefinition } from './form.ts'
import { grow } from './grow.ts'
import type { Inside } from './inside.ts'
import { limitsOf, no } from './limits.ts'
import { chosen, toldOne } from './lines.ts'
import type { Keep } from './messages.ts'
import { inScenario, isIn, isOfItself, nameFrom, plainName, scenarioOf } from './names.ts'
import { nearIn } from './near.ts'
import { type Rights, withNames } from './rights.ts'
import { type Spec, sortOf } from './spec.ts'
import { realTimeInWords, timeInWords } from './text.ts'
import { allMarked } from './undone.ts'
import { type Who, isFor, keptForSome } from './whole.ts'

/** `sent`: as a request can say it. `kept`: with the time engines have computed to. `rests`: with everything only a session writes. */
type Style = 'sent' | 'kept' | 'rests'
type Writing = {
  readonly on: Inside; readonly style: Style; readonly root: string
  /** The numbered definition of each component: of what is kept, the first that is not a session's own (69), and is for all it is kept for. */
  readonly of: ReadonlyMap<string, string>
  /** The lines of a log that go along. */
  readonly lines?: (log: string) => readonly Line[]
  /** What is told of one component to a role that may not see all of it. */
  readonly told?: (here: InCopy, use: Use) => Use
}
type Base = ReadonlyMap<string, InCopy>

/** Whether a definition is for all of these. */
const isForThem = (definition: Definition, whom: NonNullable<Keep['for']>): boolean => (whom === 'all' ? isFor(definition, undefined) : whom.every(name => isFor(definition, name)))
/** `whom`: for whom it is kept beside whoever keeps it. Then it is of nothing that is not for them, or they could not start it: what differs is written out. */
const writing = async (on: Inside, style: Style, root: string, lines?: Writing['lines'], whom?: Keep['for']): Promise<Writing> => {
  const of = new Map<string, string>()
  const isNotTheirs = async (name: string): Promise<boolean> => {
    const whole = whom === undefined || !name.startsWith('agent/') ? 'not looked at' : await on.reader.whole(name)
    return typeof whole !== 'string' && whole.all[0]!.of !== undefined && whole.all.some(one => !isForThem(one, whom!))
  }
  for (const here of within(on.copy, root)) {
    let name = here.of
    while (style === 'kept' && (name.startsWith('session/') || await isNotTheirs(name))) name = (await on.reader.read(name))?.of ?? ''
    of.set(here.name, name)
  }
  return { on, style, root, of, ...(lines ? { lines } : {}) }
}
const grown = async (w: Writing, name: string, of: string): Promise<Base> =>
  new Map((await grow({ reader: w.on.reader, time: 0 }, name, { of })).here.map(here => [here.name, here]))
/** What differs of names and data; null for what is not said any more. */
const differs = (below: Named<Data>, now: Named<Data>, saysNull = false): Named<Data> | undefined => {
  const out = Object.fromEntries([...new Set([...Object.keys(below), ...Object.keys(now)])]
    .filter(name => !same(saidOf(below, name) ?? null, saidOf(now, name) ?? null)
      || (saysNull && saidOf(now, name) === null && saidOf(below, name) === undefined)).map(name => [name, saidOf(now, name) ?? null]))
  return Object.keys(out).length > 0 ? out : undefined
}
/** Names in what is kept of a component inside are written from where they stand, so that they hold wherever it is taken in. */
const written = (w: Writing, here: InCopy): InCopy => {
  if (w.root === '/' || w.style !== 'kept') return here
  const scenario = scenarioOf(here.name) ?? '/', near = (name: string): string => (name.startsWith('/') ? nameFrom(scenario, name) : name)
  const outside = (nearIn(w.on.copy).connected.get(here.name) ?? []).filter(name => !isIn(name, w.root)).map(name => nameFrom(scenario, name))
  return tidy<InCopy>({
    ...here, parameters: withNames(here.definition.parameters, here.parameters, near),
      connected: [...new Set([...here.connected.map(near), ...outside])],
    link: here.link && { ...here.link, to: near(here.link.to) },
    role: here.role && { ...here.role, sees: here.role.sees.map(near), requests: here.role.requests.map(near), changes: here.role.changes.map(near) },
  })
}
const useOf = async (w: Writing, name: string, above: Base): Promise<Use> => {
  const here = written(w, w.on.copy.get(name)!), of = w.of.get(name)!, use: Mutable<Use> = {}
  let base = above, below = base.get(name)
  if (below === undefined || below.of !== of) base = await grown(w, name, of), below = base.get(name)!, use.of = of
  if (here.at !== undefined && !same(here.at, below.at)) use.at = here.at
  if (!same(here.link, below.link)) use.link = here.link ?? null
  if (!same(here.connected, below.connected)) use.connected = here.connected
  const parameters = differs(below.parameters, here.parameters), { at: _was, ...notMoved } = here.variables
  // Where an engine has moved what is kept to is of the scenario around it, as where it is put is.
  const variables = differs(below.variables, name === w.root && w.style === 'kept' ? notMoved : here.variables, true)
  if (parameters !== undefined) use.parameters = parameters
  if (variables !== undefined) use.variables = variables
  if (here.role !== undefined) {
    const { 'taken by': takenBy, ...now } = here.role, { 'taken by': _by, ...before } = below.role!
    const role = { ...differs(before as Named<Data>, now as Named<Data>), ...(w.style === 'rests' && takenBy.length > 0 ? { 'taken by': takenBy } : {}) }
    if (Object.keys(role).length > 0) use.role = role as RoleForm
  }
  if (here.engine !== undefined && w.style !== 'sent')
    use.engine = { 'computed to': here.engine['computed to'], ...(w.style === 'rests' && here.engine.stands ? { stands: here.engine.stands } : {}) }
  const lines = here.engine && name !== '/' ? w.lines?.(name) ?? [] : []
  if (lines.length > 0) use.written = lines
  const contains: { [name: string]: Use | null } = {}
  for (const inner of below.contains) if (!here.contains.includes(inner)) contains[inner] = null
  for (const inner of here.contains) { const one = await useOf(w, inScenario(name, inner), base);
  if (Object.keys(one).length > 0) contains[inner] = one }
  if (Object.keys(contains).length > 0) use.contains = contains
  return w.told === undefined ? use : w.told(here, use)
}
/** What differs, as a definition: a definition says everything of a parameter together, so each that differs is said whole (5). */
const definitionOf = async (w: Writing, name: string, means: string): Promise<Definition> => {
  const of = w.of.get(w.root)!, base = await grown(w, w.root, of), use = await useOf(w, w.root, base), here = w.on.copy.get(w.root)!.definition
  const specs = (own: Named<Spec> | undefined, now: Named<Data> | undefined): Named<Spec> | undefined => now
    && Object.fromEntries(Object.entries(now).map(([name, x]) => {
    const { is: _is, ...spec } = saidOf(own, name) ?? { means: 'where it is now', sort: 'data' as const }
    return [name, { ...spec, sort: sortOf(saidOf(own, name) ?? spec) ?? 'data', ...(x === null ? {} : { is: x }) }]
  }))
  const role = use.role && Object.fromEntries(Object.entries(use.role).filter(([, x]) => x !== null)) as RoleForm
  return tidy<Definition>({
    form: 'definition/1', name, means, of, kept: true, for: undefined, properties: undefined, parameters: specs(here.parameters, use.parameters),
    variables: specs(here.variables, use.variables), role, engine: use.engine, contains: use.contains, at: w.root === '/' ? use.at : undefined,
  })
}
/** What is written of the session itself: what differs from what its definition says. */
const sessionOf = async (on: Inside, of: string, says = on.says): Promise<SessionForm> => {
  const whole = await on.reader.whole(of), below = typeof whole === 'string' ? {} : whole.definition.session ?? {}
  const now = { ...says, speed: on.speed }, was: SessionForm = { speed: 1, ...below }
  return { time: on.time, ...Object.fromEntries(Object.entries(now).filter(([name, x]) => !same(x, was[name as keyof SessionForm]))) }
}

/** A keep that would write over what it did not begin from: the refusal says what stands there and since when, and nothing is written. */
export const newerStands = ({ as, 'begun from': begun }: Pick<Keep, 'as' | 'begun from'>, not: NotAfter): Refused => {
  if ('never' in not) return no('data', `Nothing was kept: there was never a ${as}#${begun} to begin from.`, 'Send as "begun from" the number that stood behind the name when you began from it, or leave it out.')
  const since = not.at === undefined ? '' : ` since ${realTimeInWords(not.at)}`
  return no('name', begun === undefined ? `Nothing was kept: this name is taken. ${not.newest} stands under it${since}, and yours is not known to have begun from it.`
    : `Nothing was kept: a newer one stands under this name, ${not.newest}${since}. Yours began from ${as}#${begun}.`,
  `What is so here stays as it is. Keep it under a new name, or go on from ${not.newest} in its place.`)
}
const whomOf = ({ for: whom }: Keep): Keep['for'] => (whom === undefined || whom.length === 0 ? undefined : whom)
/** The names of what is in a component and was kept for fewer than it is kept for now: they see that too. */
export const shownNow = async (on: Inside, root: string, sent: Keep): Promise<readonly string[]> => {
  const whom = whomOf(sent)
  return whom === undefined ? [] : [...new Set((await keptForSome(on.given.definitions, within(on.copy, root).map(({ of }) => of))).filter(one => !isForThem(one, whom)).map(({ name }) => plainName(name)))]
}
/** What another keeps for fewer is shown to nobody else by this: only whoever keeps it opens it. */
const ofAnother = (names: readonly string[], keeps: string | undefined): Refused | undefined => {
  const name = names.find(name => name.split('/')[1] !== keeps), whose = name?.split('/')[1]
  return name === undefined ? undefined : no('role', `It has ${name} in it, which ${whose} keeps, and not for all whom this is for.`,
    `${whose} can keep it for them too: take that in, in its place. Or take ${name} out first.`)
}
/** What the session says, with no limit above what holds: whoever runs the server may have lowered one since it began, and what is kept is to start here. */
const saysAsHeld = ({ says, limits }: Inside): Inside['says'] => (says.limits === undefined ? says
  : { ...says, limits: Object.fromEntries(Object.entries(says.limits).map(([name, most]) => [name, Math.min(most, limits[name as keyof Limits] ?? most)])) })
/** Makes the definition that keep writes, and checks what a start would check, with the same words (71). */
export const kept = async (on: Inside, who: Who, from: { readonly rights: Rights; readonly role: InCopy }, root: string,
  sent: Keep): Promise<Refused | Definition> => {
  const [first, whose] = sent.as.split('/'), own = first === 'session', { rights, role } = from
  if (own ? whose !== on.name : who.keeps === undefined || whose !== who.keeps)
    return no('role', `You keep under session/${on.name}/${who.keeps === undefined ? '' : ` or agent/${who.keeps}/`}, and under no other name.`, 'Give it such a name.')
  if (own && sent.as.split('/')[2]?.startsWith('time '))
    return no('name', `The session keeps itself under session/${on.name}/time and a number: no agent keeps under such a name.`, 'Give it another name.')
  if (own && isOfItself(sent.as)) return no('name', 'The session keeps what is taken out under such a name: no agent does.', 'Give it another name.')
  if (sent.written !== undefined && root !== '/') return no('data', '"written" is sent with a keep of "/" only.', 'Send it with no "written".')
  const not = await on.given.definitions.notAfter(sent.as, sent['begun from'])
  if (not !== undefined) return newerStands(sent, not)
  const another = ofAnother(await shownNow(on, root, sent), who.keeps)
  if (another !== undefined) return another
  const how = root === '/' ? sent.written ?? on.says['keep writes'] ?? 'none' : 'none',
    w = await writing(on, 'kept', root, log => (rights.sees(log) ? allMarked(on.undone, chosen(on, on.logs.read(log), how)) : []), whomOf(sent))
  const lines = chosen(on, on.lines, how).flatMap(line => toldOne(on, line, role, rights.sees)
    ?? []).map(line => { const { by: _by, ...rest } = line; return own ? line : rest })
  const written = tidy<Definition>({
    ...await definitionOf(w, sent.as, sent.means), for: whomOf(sent),
    session: root === '/' ? { ...await sessionOf(on, w.of.get('/')!, saysAsHeld(on)), ...(own ? { 'last line': on.count } : {}),
      ...(how !== 'none' && on.releases.length > 0 ? { releases: on.releases } : {}) } : undefined, written: lines.length > 0 ? lines : undefined,
  })
  const { faults } = checkDefinition(written)
  if (faults !== undefined) return no('data', `It cannot be written: ${inOneText(faults)}.`,
    'Mend it, and keep it then.')
  const whole = await on.reader.whole(written, who)
  if (typeof whole === 'string') return no('name', `It would not start: ${whole}.`, 'Keep what it is of under a name of yours first.')
  const again = await grow({ reader: on.reader, who, time: on.time, brings: true, limits: on.limits }, root, { of: sent.as }, whole)
  // A name that leads out of what is kept is not held against it: where it is taken in decides that (71).
  const made = copyWith(again.here), names = again.here.map(here => here.name), wrong = again.refused.length > 0 ? again.refused
    : [...wrongIn(made, names), ...namesWrongIn(made, names).filter(one => root === '/' || isIn(one.to!, root))]
  const limits = root === '/' ? limitsOf(on.given.limits ?? {}, whole.definition.session ?? {}) : {}
  if (wrong.length > 0) { const refusal = refusedFor(rights.sees, wrong, 'Mend what "faults" names, and keep it then.');
  return { ...refusal, why: `It would not start: ${refusal.why}.` } }
  return typeof limits === 'string' ? no('limit', `It would not start: ${limits}.`, 'Mend it, and keep it then.') : written
}
/** What the session keeps of itself, to be set back to: as a keep of "/" with no lines (69, 76). It was so, and is not checked again. */
export const ofItself = async (on: Inside): Promise<Definition> => {
  const w = await writing(on, 'kept', '/'), time = Math.floor(on.time)
  return tidy<Definition>({
    ...await definitionOf(w, `session/${on.name}/time ${time}`, `The session ${on.name} as it was at ${timeInWords(time, on.says.date)}.`),
    session: { ...await sessionOf(on, w.of.get('/')!), 'last line': on.count },
  })
}
/** A component that is taken out, with all in it and what its engines carry, as a role that sees so much would send it: to be taken in again (77). */
export const takenOut = async (on: Inside, name: string, as: string, told: NonNullable<Writing['told']>): Promise<Definition> =>
  definitionOf({ ...await writing(on, 'sent', name), told }, as, `${name} as it was when it was taken out at ${timeInWords(on.time, on.says.date)}.`)
/** The whole session, for when it rests (78). */
export const atRest = async (on: Inside): Promise<Definition> => {
  const w = await writing(on, 'rests', '/', log => allMarked(on.undone, on.logs.read(log)))
  return tidy<Definition>({
    ...await definitionOf(w, `session/${on.name}`, `The session ${on.name}, at rest.`), written: on.lines.length > 0 ? allMarked(on.undone, on.lines) : undefined,
    session: { ...on.says, time: on.time, speed: on.speed, 'started by': on.startedBy, 'first line': on.firstLine, ...(on.releases.length > 0 ? { releases: on.releases } : {}) },
  })
}
