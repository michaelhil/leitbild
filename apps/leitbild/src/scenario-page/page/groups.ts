// A group of people, as the page has it: making one, joining it, who is in it and what is open to it. Who is in it is read and changed as the rights of a session are.

import type { Answer, Data, ListedOwn, Named } from '@leitbild/scenario'
import { type Messages, listIn } from './messages.ts'
import { type Line, type Person, type Rights, peopleInWords, rightsIn, rightsRequest } from './rights.ts'
import { type Own, isGroup } from './yours.ts'

export const fullGroup = (name: string): string => `group/${name}`
/** The groups this person is in, by what they are called. None, where the server does not answer. */
export const groupsOf = async (messages: Messages): Promise<readonly ListedOwn[]> =>
  listIn<ListedOwn>(await messages.list({ do: 'look', all: 'mine' })).filter(isGroup).sort((a, b) => (a.called ?? '').localeCompare(b.called ?? '', undefined, { numeric: true }))
/** A new one, or another word for one that is there. The answer to a new one tells its full name. */
export const callsGroup = (messages: Messages, name: string | undefined, called: string): Promise<Answer> =>
  messages.send({ do: 'request', name: name === undefined ? 'group' : fullGroup(name), action: 'call', with: { called } })
export const madeIn = (answer: Answer): string | undefined => { const name = answer.done ? (answer.tells as Named<Data> | undefined)?.name : undefined; return typeof name === 'string' ? name.slice('group/'.length) : undefined }

/** What somebody sees of a group they are not in, by the link that was sent to them. */
export type Invited = { readonly called: string; readonly people: number; readonly inCharge?: string }
/** Nothing is changed by it: the server only says what would be joined. It is sent again while the server is away. */
export const invitedTo = async (messages: Messages, name: string, link: string): Promise<Invited | Answer> => {
  const answer = await messages.list({ do: 'request', name: fullGroup(name), action: 'go in', with: { link }, tried: true }), tells = (answer.done ? answer.tells ?? {} : {}) as Named<Data>
  return typeof tells.called !== 'string' ? answer : { called: tells.called, people: Number(tells.people), ...(typeof tells['in charge'] === 'string' ? { inCharge: tells['in charge'] } : {}) }
}

export type Group = Rights & { readonly called: string; readonly many: number
  /** Whether this person is in it; and whether they look after the server, and so may put somebody in charge where nobody is left who is. */
  readonly isIn: boolean; readonly looksAfter: boolean }
export const looksAtGroup = async (messages: Messages, name: string): Promise<Group | { readonly out: string } | undefined> => {
  const answer = await messages.send({ do: 'look', name: fullGroup(name), rights: true })
  if (!answer.done) return answer.because === 'name' || answer.because === 'role' ? { out: answer.why } : undefined
  const rights = rightsIn(answer, fullGroup(name)), tells = answer.tells as Named<Data>
  return rights === undefined ? undefined : { ...rights, called: String(tells.called ?? ''), many: Number(tells.people ?? 0), isIn: rights.has.word !== undefined, looksAfter: tells['looks after'] === true }
}
/** Everything that is open to it, newest first. */
export const thingsOf = (messages: Messages, name: string): Promise<Answer> => messages.list({ do: 'look', name: fullGroup(name) })
/** Takes away from a session, or from what somebody kept, that it is open to this group. */
export const closesTo = (messages: Messages, one: Pick<Own, 'under'>, name: string): Promise<Answer> => rightsRequest(messages, one.under, { action: 'let out', sent: { who: `group ${name}` } })

/** What stands beside the name of somebody in it. */
export const memberInWords = ({ word }: Pick<Person, 'word'>): string => (word === 'in charge' ? 'in charge' : 'in this group')
export const inChargeOf = ({ people }: Pick<Rights, 'people'>): readonly Person[] => people.filter(({ word }) => word === 'in charge')
const inTime = (time: string): string => new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
/** A link by which people join, as a sentence. */
export const inviteInWords = ({ until, many, came = 0, closed }: Pick<Line, 'until' | 'many' | 'came' | 'closed'>, now: number): string => {
  if (until !== undefined && Date.parse(until) <= now) return `Whoever joined by this link was in the group until ${inTime(until)}. That is over.`
  const joined = many === undefined ? came === 0 ? 'Nobody has joined by it yet' : `${peopleInWords(came)} joined by it` : `${came} of ${many} joined by it`
  if (closed) return `This link is shut: nobody new joins by it. ${came === 0 ? '' : `${peopleInWords(came)} joined by it, and ${came === 1 ? 'stays' : 'stay'}.`}`.trim()
  return `Whoever has this link can join. ${joined}.${until === undefined ? '' : ` They are in the group until ${inTime(until)}.`}`
}
/** What is said of a thing that is open to the group, beside its name. */
export const openToGroup = ({ from, until }: Pick<ListedOwn, 'from' | 'until'>): readonly string[] => [...(from === undefined ? [] : [`opens ${inTime(from)}`]), ...(until === undefined ? [] : [`until ${inTime(until)}`])]
export const whoDecides = (rights: Pick<Rights, 'people'>): string => { const names = inChargeOf(rights).map(({ called }) => called); return names.length === 0 ? 'Nobody is in charge now.' : `${names.join(', ')} ${names.length === 1 ? 'decides' : 'decide'} who is in it.` }
