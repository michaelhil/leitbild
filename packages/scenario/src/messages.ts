// The four messages, and what is sent with the actions every component offers.
// Who the agent is, the server says: no message carries it (83). A message that is not understood is refused whole (106).

import { type Check, type Checked, type Data, type Fault, type Named, checked, dataWithNames, either, held, isNamed, oneOf, same, shape, text, under,
  whole, wrong, yes } from './data.ts'
import { NAMES, type Use, allNoneOrSeconds, forAgents, use, useAsSent } from './form.ts'
import { SESSION_ACTIONS, type SessionAction, agent, definitionName, definitionNameWithNoNumber, fullComponentName, isSessionAction,
  part } from './names.ts'

export type LookAtDefinitionsMessage = { readonly do: 'look at definitions'; readonly name?: string; readonly word?: string; readonly after?: string }
export type StartMessage = { readonly do: 'start'; readonly scenario: string }
export type LookMessage = {
  readonly do: 'look'; readonly session?: string; readonly from?: string; readonly component?: string; readonly word?: string
  readonly since?: number; readonly undone?: true; readonly as?: 'text'; readonly open?: true; readonly after?: string
}
export type RequestMessage = {
  readonly do: 'request'; readonly session: string; readonly from?: string; readonly component: string; readonly action: string
  readonly with?: Named<Data>; readonly once?: string; readonly tried?: true; readonly open?: true
  /** It takes a change back (98): the number of that change's line. Where a later line has set the same, it is refused. */
  readonly reverses?: number
}
/** A request of a definition under the agent's own name, and not of a session: the agent takes it away (88). */
export type TakeAwayMessage = { readonly do: 'request'; readonly name: string; readonly action: 'take out' }
export type Message = LookAtDefinitionsMessage | StartMessage | LookMessage | RequestMessage | TakeAwayMessage

/** Sent with `keep`: the name to keep under, what it means, and of "/" how much of what was written down goes along (72). */
export type Keep = {
  readonly as: string; readonly means: string; readonly written?: 'all' | 'none' | number
  /** Under the agent's name: who else may see, request and take in what is kept (70). */
  readonly for?: readonly string[] | 'all'
  /** The number under this name that what is kept was begun from; left out: from none. Where a newer one stands there, the keep is refused. */
  readonly 'begun from'?: number
}
/** Sent with `take in`: a name, and a use; or a name, and a component of this session, which enters as it is (77). */
export type TakeIn = Use & { readonly name: string; readonly component?: string }
export type Leave = { readonly who?: string }

const keep = shape<Keep>({ as: definitionNameWithNoNumber, means: text, written: allNoneOrSeconds, for: forAgents, 'begun from': whole }, ['as', 'means'],
  (read, here, faults) => {
  const [first, whose, name] = read.as.split('/')
  if ((first !== 'session' && first !== 'agent') || whose === undefined || name === undefined)
    wrong(faults, under(here, 'as'), 'keep writes under "session/" and the name of the session, or "agent/" and the name of the agent, and then a name')
  if (read.for !== undefined && first === 'session') wrong(faults, under(here, 'for'), 'what a session keeps is its own: "for" goes with "agent/"')
  if (read['begun from'] === 0) wrong(faults, under(here, 'begun from'), 'numbers count up from 1: left out, it was begun from none')
})
const takeIn = shape<TakeIn>({ ...useAsSent, name: part, component: fullComponentName }, ['name'], (read, here, faults) => {
  if ((read.of === undefined) === (read.component === undefined))
    wrong(faults, here, 'take in is sent "of", a definition, or "component", a component of this session: not both and not neither')
})
const leave = shape<Leave>({ who: agent })
const nothing = (name: string): Check<unknown> => held<unknown>(x => x === undefined || same(x, {}), `"${name}" is sent nothing`, undefined)
/** What is sent with each action of the session: a check of `with`. */
const sent: { readonly [A in SessionAction]: Check<unknown> } = {
  set: use, keep, 'take in': takeIn, 'take out': nothing('take out'), take: nothing('take'), end: nothing('end'),
  leave: (x, here, faults) => (x === undefined ? undefined : leave(x, here, faults)),
}
export const checkSent = (name: SessionAction, x: unknown): Checked<unknown> => checked(sent[name])(x)

const lookAtDefinitions = shape<LookAtDefinitionsMessage>({ do: oneOf('look at definitions'), name: definitionName, word: text, after: text }, ['do'])
const start = shape<StartMessage>({ do: oneOf('start'), scenario: definitionName }, ['do', 'scenario'])
const look = shape<LookMessage>({
  do: oneOf('look'), session: part, from: fullComponentName, component: fullComponentName, word: text, since: whole, undone: yes, as: oneOf('text'),
    open: yes, after: text,
}, ['do'], (read, here, faults) => {
  if (read.from !== undefined && read.session === undefined) wrong(faults, here, '"from" names a role of a session: say "session" too')
  for (const name of ['component', 'word', 'since', 'undone', 'open'] as const) if (read[name] !== undefined && read.from === undefined)
    wrong(faults, here, `"${name}" is said from a role: say "from" too`)
  if (read.open === true && read.component === undefined) wrong(faults, here, 'a look that stays open names one "component"')
  if (read.component !== undefined && read.word !== undefined) wrong(faults, here, 'a look names a component, or a word: not both')
})
const request = shape<RequestMessage>({
  do: oneOf('request'), session: part, from: fullComponentName, component: fullComponentName, action: part, with: dataWithNames, once: part,
    tried: yes, open: yes, reverses: whole,
}, ['do', 'session', 'component', 'action'], (read, here, faults: Fault[]) => {
  if (isSessionAction(read.action)) sent[read.action](read.with, under(here, 'with'), faults)
  if (read.open === true && read.once === undefined) wrong(faults, here, 'a request that stays open has a name: say "once"')
  if (read.open === true && isSessionAction(read.action))
    wrong(faults, here, `"${read.action}" is done at once: only a component's own action stays open`)
  if (read.reverses !== undefined && !['set', 'take in', 'take out'].includes(read.action))
    wrong(faults, under(here, 'reverses'), 'a change is taken back with "set", "take in" or "take out"')
  if (read.from === undefined && !['take', 'leave', 'end'].includes(read.action))
    wrong(faults, here, `"${read.action}" is requested from a role: say "from". Only take, leave and end are requested with no role`)
})
const takeAway = shape<TakeAwayMessage>({ do: oneOf('request'), name: definitionName, action: oneOf('take out') }, ['do', 'name', 'action'],
  (read, here, faults) => {
    if (!read.name.startsWith('agent/')) wrong(faults, under(here, 'name'), 'an agent takes away only what lies under "agent/" and its own name')
  })
const requestOfEither: Check<RequestMessage | TakeAwayMessage> = either(x => isNamed(x) && 'name' in x && !('session' in x), takeAway, request)
const byDo: Named<Check<Message>> = { 'look at definitions': lookAtDefinitions, start, look, request: requestOfEither }
export const message: Check<Message> = (x, here, faults) => {
  const does = isNamed(x) && typeof x.do === 'string' && Object.hasOwn(byDo, x.do) ? byDo[x.do] : undefined
  if (does !== undefined) return does(x, here, faults)
  return wrong(faults, here, `"do" is ${JSON.stringify(isNamed(x) ? x.do : x) ?? 'left out'}: a message is one of ${Object.keys(byDo).join(', ')}`), { do: 'look' }
}
export const checkMessage = checked(message)

/** The names of the form, in one place: each row of the table with its names. Where the model reads, a name that is not in its row is refused. */
export const FORM: Named<readonly string[]> = {
  ...NAMES, 'a message': [...new Set([lookAtDefinitions, start, look, request, takeAway].flatMap(does => does.names))],
  'sent with keep': keep.names, 'sent with take in': ['name', 'component'], 'sent with leave': leave.names, 'among the variables': ['at'],
  'a name': ['/', '.', '..', '#', 'session', 'agent'], 'actions of the session': SESSION_ACTIONS,
}
