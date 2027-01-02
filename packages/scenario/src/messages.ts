// The four messages, and what is sent with the actions every component offers.
// Who the agent is, the server says: no message carries it (83). A message that is not understood is refused whole (106).

import { type Check, type Checked, type Data, type Fault, type Named, above0, checked, dataWithNames, either, held, isNamed, oneOf, same, shape, text, under,
  whole, wrong, yes } from './data.ts'
import { NAMES, type Use, allNoneOrSeconds, useAsSent, useSent } from './form.ts'
import { EVERYBODY, type LetIn, MAY, groupIn } from './may.ts'
import { isCalled } from './proof.ts'
import { ALL, BIN_ACTIONS, CALL, GROUP, OF_LIMITS, type BinAction, RIGHTS_ACTIONS, type RightsAction, SESSION_ACTIONS, type SessionAction, agent, definitionName, definitionNameWithNoNumber, fullComponentName, isGroupName, isPart, isRightsAction, isSessionAction,
  part } from './names.ts'

export type LookAtDefinitionsMessage = {
  readonly do: 'look at definitions'; readonly name?: string; readonly word?: string; readonly after?: string
  /** The session through which it is looked for: whoever may come into it sees what it is made of, also what was kept for others. */
  readonly session?: string
}
export type StartMessage = { readonly do: 'start'; readonly scenario: string }
export type LookMessage = {
  readonly do: 'look'; readonly session?: string; readonly from?: string; readonly component?: string; readonly word?: string
  readonly since?: number; readonly undone?: true; readonly as?: 'text'; readonly open?: true; readonly after?: string
  /** Who may come to what lies under a name: a session, what somebody kept, or a group. Said together, and with nothing else: whoever holds the sessions answers it. The name
   *  of a group without `rights`, and with `after`: what is open to that group. */
  readonly name?: string; readonly rights?: true
  /** All that is the agent's own, its bin, the limits, or everything on the server. Said with "after" and nothing else: whoever holds the sessions answers it. */
  readonly all?: (typeof ALL)[number]
}
export type RequestMessage = {
  readonly do: 'request'; readonly session: string; readonly from?: string; readonly component: string; readonly action: string
  readonly with?: Named<Data>; readonly once?: string; readonly tried?: true
  /** It stays open (105): for so many real seconds, or `true`, as long as whoever runs the server says; and for as long again each time it is sent again. */
  readonly open?: true | number
  /** It takes a change back (98): the number of that change's line. Where a later line has set the same, it is refused. */
  readonly reverses?: number
}
/** A request of what lies under a name, `session/` and its name or `agent/` and what the agent kept, and of nothing in a session (88). `take out`: into the bin, from
 *  where `bring back` brings it for as long as the limits say. `end`: a session that lies there is gone for good. The others say who may come to it.
 *  `call`: of a group, what it is called; of `group` alone, a new one. `tried`: only told what would be so. */
export type NameMessage<Action extends BinAction | RightsAction | typeof CALL = BinAction | RightsAction | typeof CALL> =
  { readonly do: 'request'; readonly name: string; readonly action: Action; readonly with?: Named<Data>; readonly tried?: true }
/** Sets limits of the server, for whoever looks after it: each by its name, to a number, to "off", or to "as built", the number the program has. `tried`: only told
 *  whether it can be. */
export type LimitsMessage = { readonly do: 'request'; readonly name: typeof OF_LIMITS; readonly action: 'set'; readonly with: Named<LimitSaid>; readonly tried?: true }
export type LimitSaid = number | 'off' | 'as built'
export type Message = LookAtDefinitionsMessage | StartMessage | LookMessage | RequestMessage | NameMessage | LimitsMessage

/** Sent with `keep`: the name to keep under, what it means, and of "/" how much of what was written down goes along (72). */
export type Keep = {
  readonly as: string; readonly means: string; readonly written?: 'all' | 'none' | number
  /** The number under this name that what is kept was begun from; left out: from none. Where a newer one stands there, the keep is refused. */
  readonly 'begun from'?: number
}
/** Sent with `take in`: a name, and a use; or a name, and a component of this session, which enters as it is (77). */
export type TakeIn = Use & { readonly name: string; readonly component?: string }
export type Leave = { readonly who?: string }
/** Sent with `let out`: whose right goes, as the rights say it. `stay`: of a link, those who came in by it stay. */
export type LetOut = { readonly who: string; readonly stay?: true }
export type GoIn = { readonly link: string }
/** Sent with `call`. */
export type Call = { readonly called: string }

const keep = shape<Keep>({ as: definitionNameWithNoNumber, means: text, written: allNoneOrSeconds, 'begun from': whole }, ['as', 'means'],
  (read, here, faults) => {
  const [first, whose, name] = read.as.split('/')
  if ((first !== 'session' && first !== 'agent') || whose === undefined || name === undefined)
    wrong(faults, under(here, 'as'), 'keep writes under "session/" and the name of the session, or "agent/" and the name of the agent, and then a name')
  if (read['begun from'] === 0) wrong(faults, under(here, 'begun from'), 'numbers count up from 1: left out, it was begun from none')
})
const takeIn = shape<TakeIn>({ ...useAsSent, name: part, component: fullComponentName }, ['name'], (read, here, faults) => {
  if ((read.of === undefined) === (read.component === undefined))
    wrong(faults, here, 'take in is sent "of", a definition, or "component", a component of this session: not both and not neither')
})
const leave = shape<Leave>({ who: agent })
const isPerson = (x: string): boolean => x.startsWith('person ') && isPart(x.slice('person '.length))
const isGroup = (x: string): boolean => groupIn(x) !== undefined && isPart(groupIn(x)!)
const whoSent = (...more: readonly string[]): Check<string> => held(x => typeof x === 'string' && (x === EVERYBODY || isPerson(x) || isGroup(x) || more.some(one => (one.endsWith(' ') ? x.startsWith(one) : x === one))), 'is neither "everybody", nor "person" or "group" and a name, nor a link', EVERYBODY)
const realTime = held(x => typeof x === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(x) && !Number.isNaN(Date.parse(x)), 'is not a real time in UTC, as 2026-12-31T14:30:00Z', '')
const letIn = shape<LetIn>({ who: whoSent('link', 'link '), may: either(x => typeof x === 'string' && x.startsWith('/'), fullComponentName, oneOf(...MAY)), from: realTime, until: realTime,
  many: held(x => Number.isInteger(x) && (x as number) > 0, 'is not a whole number of 1 or more', 1) }, ['who', 'may'])
const letOut = shape<LetOut>({ who: whoSent('link '), stay: yes }, ['who'], (read, here, faults) => {
  if (read.stay && !read.who.startsWith('link ')) wrong(faults, under(here, 'stay'), 'only of a link it is said that those who came in stay')
})
const goIn = shape<GoIn>({ link: text }, ['link'])
const call = shape<Call>({ called: held(x => typeof x === 'string' && isCalled(x), 'is no name for people to read: 1 to 60 signs', '') }, ['called'])
const nothing = (name: string): Check<unknown> => held<unknown>(x => x === undefined || same(x, {}), `"${name}" is sent nothing`, undefined)
/** What is sent with each action of the session, and with those that say who comes in: a check of `with`. */
const sent: { readonly [A in SessionAction | RightsAction | typeof CALL]: Check<unknown> } = {
  set: useSent, keep, 'take in': takeIn, 'take out': nothing('take out'), take: nothing('take'), end: nothing('end'),
  'let in': letIn, 'let out': letOut, 'nobody new': nothing('nobody new'), 'go in': goIn, call,
  leave: (x, here, faults) => (x === undefined ? undefined : leave(x, here, faults)),
}
export const checkSent = (name: SessionAction | RightsAction, x: unknown): Checked<unknown> => checked(sent[name])(x)

const lookAtDefinitions = shape<LookAtDefinitionsMessage>({ do: oneOf('look at definitions'), name: definitionName, word: text, after: text, session: part }, ['do'], (read, here, faults) => {
  if (read.session !== undefined && (read.name === undefined || read.word !== undefined || read.after !== undefined)) wrong(faults, here, '"session" is said with one "name": it is through a session that this one is seen')
})
const start = shape<StartMessage>({ do: oneOf('start'), scenario: definitionName }, ['do', 'scenario'])
const isSessionName = (name: string): boolean => /^session\/[^/#]+$/.test(name)
/** What has rights of its own: a session, a group, and what somebody kept, in all its numbers together. */
const hasRights = (name: string): boolean => isSessionName(name) || isGroupName(name) || /^agent\/[^/#]+\/[^#]+$/.test(name)
const OF_WHAT = 'who may come to it is said of a session, "session/" and its name, of a group, "group/" and its name, or of what somebody kept, "agent/", their name and its own, with no number'
const look = shape<LookMessage>({
  do: oneOf('look'), session: part, from: fullComponentName, component: fullComponentName, word: text, since: whole, undone: yes, as: oneOf('text'),
    open: yes, after: text, name: definitionName, rights: yes, all: oneOf(...ALL),
}, ['do'], (read, here, faults) => {
  if (read.all !== undefined && Object.keys(read).some(name => !['do', 'all', 'after'].includes(name))) wrong(faults, here, '"all" is said with "after" and nothing else: it is of no session')
  if (read.rights || read.name !== undefined) {
    // What a group has is a list, and is looked at with the name alone.
    const isOfGroup = read.name !== undefined && isGroupName(read.name) && Object.keys(read).every(name => ['do', 'name', 'after'].includes(name))
    if (isOfGroup) return
    if (Object.keys(read).sort().join() !== 'do,name,rights') wrong(faults, here, 'who may come in is looked at with "name" and "rights", and nothing else')
    else if (!hasRights(read.name!)) wrong(faults, under(here, 'name'), OF_WHAT)
  }
  if (read.from !== undefined && read.session === undefined) wrong(faults, here, '"from" names a role of a session: say "session" too')
  for (const name of ['component', 'word', 'since', 'undone', 'open'] as const) if (read[name] !== undefined && read.from === undefined)
    wrong(faults, here, `"${name}" is said from a role: say "from" too`)
  if (read.open === true && read.component === undefined) wrong(faults, here, 'a look that stays open names one "component"')
  if (read.component !== undefined && read.word !== undefined) wrong(faults, here, 'a look names a component, or a word: not both')
})
const request = shape<RequestMessage>({
  do: oneOf('request'), session: part, from: fullComponentName, component: fullComponentName, action: part, with: dataWithNames, once: part,
    tried: yes, open: either(x => x === true, yes, above0), reverses: whole,
}, ['do', 'session', 'component', 'action'], (read, here, faults: Fault[]) => {
  if (isSessionAction(read.action)) sent[read.action](read.with, under(here, 'with'), faults)
  if (read.open !== undefined && read.once === undefined) wrong(faults, here, 'a request that stays open has a name: say "once"')
  if (read.open !== undefined && isSessionAction(read.action))
    wrong(faults, here, `"${read.action}" is done at once: only a component's own action stays open`)
  if (read.reverses !== undefined && !['set', 'take in', 'take out'].includes(read.action))
    wrong(faults, under(here, 'reverses'), 'a change is taken back with "set", "take in" or "take out"')
  if (read.from === undefined && !['take', 'leave', 'end'].includes(read.action))
    wrong(faults, here, `"${read.action}" is requested from a role: say "from". Only take, leave and end are requested with no role`)
})
const ofName = shape<NameMessage>({ do: oneOf('request'), name: definitionName, action: oneOf(...BIN_ACTIONS, ...RIGHTS_ACTIONS, CALL), with: dataWithNames, tried: yes }, ['do', 'name', 'action'],
  (read, here, faults) => {
    const isSession = isSessionName(read.name), isGroup = isGroupName(read.name)
    if (read.action === CALL) {
      sent[CALL](read.with, under(here, 'with'), faults)
      if (!isGroup && read.name !== GROUP) wrong(faults, under(here, 'name'), 'what is called something is a group, "group/" and its name, or "group" alone for a new one')
      return
    }
    if (isRightsAction(read.action)) {
      sent[read.action](read.with, under(here, 'with'), faults)
      if (!hasRights(read.name)) wrong(faults, under(here, 'name'), OF_WHAT)
      const its = read.with as unknown as Partial<LetIn> | undefined
      if (isGroup) {
        if (read.action === 'let in' && its?.may !== 'use' && its?.may !== 'in charge') wrong(faults, under(under(here, 'with'), 'may'), 'into a group somebody is let in to "use", to be in it, or to be "in charge"')
        if ((read.action === 'let in' || read.action === 'let out') && (its?.who === EVERYBODY || groupIn(its?.who ?? '') !== undefined)) wrong(faults, under(under(here, 'with'), 'who'), 'into a group come persons, by name or by a link: not everybody, and no other group')
        return
      }
      if (!isSession && read.action === 'let in' && its?.may?.startsWith('/')) wrong(faults, under(under(here, 'with'), 'may'), 'what somebody kept has no roles to be let in for: say one of the three words')
      if (!isSession && read.action === 'let in' && its?.who === EVERYBODY && its.many !== undefined) wrong(faults, under(under(here, 'with'), 'many'), 'of everybody nobody counts who came to what was kept: make a link, and say it there')
      return
    }
    if (read.with !== undefined) wrong(faults, under(here, 'with'), `"${read.action}" is sent nothing`)
    if (!isSession && !isGroup && !read.name.startsWith('agent/')) wrong(faults, under(here, 'name'), 'an agent takes away only what lies under "agent/" and its own name, or "session/" or "group/" and a name')
    if (read.action === 'end' && !isSession) wrong(faults, under(here, 'action'), 'only a session is ended: what was kept goes by itself, once nothing needs it, and a group once its time in the bin is over')
  })
const limitSaid: Check<LimitSaid> = either(x => typeof x === 'number', above0, oneOf('off', 'as built'))
const ofLimits = shape<LimitsMessage>({ do: oneOf('request'), name: oneOf(OF_LIMITS), action: oneOf('set'), with: (x, here, faults) => {
  const read = dataWithNames(x, here, faults)
  if (Object.keys(read).length === 0) wrong(faults, here, 'names no limit')
  return Object.fromEntries(Object.entries(read).map(([name, is]) => [name, limitSaid(is, under(here, name), faults)]))
}, tried: yes }, ['do', 'name', 'action', 'with'])
const requestOfEither: Check<RequestMessage | NameMessage | LimitsMessage> = either(x => isNamed(x) && 'name' in x && !('session' in x), either(x => isNamed(x) && x.name === OF_LIMITS, ofLimits, ofName), request)
const byDo: Named<Check<Message>> = { 'look at definitions': lookAtDefinitions, start, look, request: requestOfEither }
export const message: Check<Message> = (x, here, faults) => {
  const does = isNamed(x) && typeof x.do === 'string' && Object.hasOwn(byDo, x.do) ? byDo[x.do] : undefined
  if (does !== undefined) return does(x, here, faults)
  return wrong(faults, here, `"do" is ${JSON.stringify(isNamed(x) ? x.do : x) ?? 'left out'}: a message is one of ${Object.keys(byDo).join(', ')}`), { do: 'look' }
}
export const checkMessage = checked(message)

/** The names of the form, in one place: each row of the table with its names. Where the model reads, a name that is not in its row is refused. */
export const FORM: Named<readonly string[]> = {
  ...NAMES, 'a message': [...new Set([lookAtDefinitions, start, look, request, ofName].flatMap(does => does.names))],
  'sent with keep': keep.names, 'sent with take in': ['name', 'component'], 'sent with leave': leave.names, 'sent with let in': letIn.names, 'sent with let out': letOut.names, 'sent with go in': goIn.names, 'sent with call': call.names, 'among the variables': ['at'],
  'a name': ['/', '.', '..', '#', 'session', 'agent', GROUP], 'actions of the session': SESSION_ACTIONS, 'actions on a name': [...BIN_ACTIONS, ...RIGHTS_ACTIONS, CALL],
}
