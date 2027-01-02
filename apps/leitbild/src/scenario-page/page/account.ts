// Signing in, as the page has it: who this browser is, what the visitor in it has here, where the page goes on afterwards, and how an account is
// emptied before it is deleted. What the Host answers stands in letting-in/me.ts and letting-in/account.ts.

import type { Administers, Answer, ListedOwn } from '@leitbild/scenario'
import { linkIn, readAddress, writeAddress } from './address.ts'
import type { Listed, conversationsAt } from './conversations.ts'
import { numberInWords } from './in-words.ts'
import { type Messages, asksBin, listIn, newName, saidBy } from './messages.ts'
import { leavesIt, looksAtRights, rightsRequest } from './rights.ts'
import { type Own, asOwn, isGroup, isSession, isTheirs } from './yours.ts'

/** Who this browser is. `signed in` left out: nobody can sign in on this site, and the page says nothing of it. */
export type Me = {
  readonly name: string; readonly called?: string; readonly 'signed in'?: boolean
  readonly 'sign in with'?: readonly { readonly name: string; readonly called: string }[]; readonly 'with a passkey'?: true; readonly broken?: string
  /** Left out: the site names nobody. */
  readonly responsible?: { readonly called: string; readonly address: string }
  /** Whether this person looks after the site. Left out: no. */
  readonly administers?: Administers
  /** How many accounts there are that only a passkey opens. Only whoever looks after the site is told. */
  readonly 'accounts with a passkey alone'?: number
}
type Ask = (address: string, how?: RequestInit) => Promise<Response>
export const sends = async (ask: Ask, address: string, sent?: object): Promise<Answer | undefined> =>
  ask(address, sent === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(sent) }).then(back => back.json() as Promise<Answer>).catch(() => undefined)
export const looksAtMe = async (ask: Ask, me: string): Promise<Me | undefined> => {
  const said = await sends(ask, me)
  return said?.done === true ? said as unknown as Me : undefined
}

// ---- Where the page goes on -------------------------------------------------------------------------------------------------------------

/** What this tab holds until it is closed. Where a browser holds nothing, nothing is held. */
export type Holds = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
export const holdsNothing: Holds = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined }
const GOES_ON = 'goes on', linkTo = (session: string): string => `link to ${session}`
/** The link by which somebody came into a session: the page takes it out of its address, and whoever signs in goes in by it again. */
export const holdsLink = (holds: Holds, session: string, link: string): void => holds.setItem(linkTo(session), link)
/** Called where somebody leaves for the page on which they sign in. `search`: what the page shows now. */
export const goesOnLater = (holds: Holds, search: string, hash = ''): void => {
  // The page of a group leaves the link in its address until somebody has joined.
  const { session, group } = readAddress(search), link = session !== undefined ? holds.getItem(linkTo(session)) : group !== undefined ? linkIn(hash) ?? null : null
  holds.setItem(GOES_ON, `${search === '' ? './' : search}${link === null ? '' : `#in=${encodeURIComponent(link)}`}`)
}
export type GoesOn = { readonly address: string; readonly session?: string; readonly byLink: boolean }
export const goesOnAt = (holds: Holds): GoesOn | undefined => {
  const address = holds.getItem(GOES_ON)
  // It was written by this page. All the same nothing leads away from it.
  if (address === null || !/^(\?|\.\/)/.test(address)) return undefined
  const at = address.indexOf('#'), { session } = readAddress(at < 0 ? address : address.slice(0, at))
  return { address, ...(session === undefined ? {} : { session }), byLink: at >= 0 && linkIn(address.slice(at)) !== undefined }
}
/** The roles somebody left in a session before they went to sign in: they are taken again on the way back, and then forgotten. */
export const holdsRoles = (holds: Holds, session: string, roles: readonly string[]): void => holds.setItem(`roles in ${session}`, JSON.stringify(roles))
export const rolesHeld = (holds: Holds, session: string): readonly string[] => {
  const held = holds.getItem(`roles in ${session}`)
  holds.removeItem(`roles in ${session}`)
  try { return held === null ? [] : JSON.parse(held) as readonly string[] } catch { return [] }
}
export const goesOnNoMore = (holds: Holds): void => holds.removeItem(GOES_ON)

/** Where the browser goes to sign in. It comes back to the page of the account, which then goes on. */
export const signInAt = (lettingIn: string, service: string, page: string, isNotMine: boolean): string =>
  `${lettingIn}/with/${service}?back=${encodeURIComponent(`${page}${writeAddress({ account: true })}`)}${isNotMine ? '&not-mine' : ''}`
/** Where somebody who is signed in goes to show once more who they are, or to add that service to their ways. They come back to the page of the account. */
export const showsAt = (lettingIn: string, service: string, page: string, what: 'confirm' | 'add'): string => `${signInAt(lettingIn, service, page, false)}&for=${what}`
/** What the address says to whoever comes back from there. */
export const cameForWay = (hash: string): 'confirmed' | 'added' | undefined => {
  const said = new URLSearchParams(hash.replace(/^#/, '')).get('way')
  return said === 'confirmed' || said === 'added' ? said : undefined
}
/** What the address says to whoever comes back. */
export const cameBackAs = (hash: string): 'new' | 'known' | undefined => {
  const said = new URLSearchParams(hash.replace(/^#/, '')).get('signed-in')
  return said === 'new' || said === 'known' ? said : undefined
}

// ---- What somebody has here -------------------------------------------------------------------------------------------------------------

export type AI = { readonly name: string; readonly session: string; readonly role: string; readonly is: string }
export type Here = { readonly me?: string; readonly own: readonly Own[]; readonly ais: readonly AI[]; readonly talks: readonly Listed[] }
export type Asks = { readonly messages: Messages; readonly conversations: Pick<ReturnType<typeof conversationsAt>, 'all' | 'end'>; readonly ask: Ask
  /** Where AIs are asked in, and where agents are let in. */
  readonly ais: string; readonly lettingIn: string }
/** The answer that was refused, where the server does not say what there is: then nobody signs in without knowing it. */
export const whatIsHere = async ({ messages, conversations, ask, ais, lettingIn }: Asks): Promise<Here | { readonly wrong: Answer }> => {
  // Of the AIs told there some may come for others.
  // No AIs and no conversations: this site has none, or who runs them is away. Then none is told.
  const [own, talks, there, me] = await Promise.all([messages.list({ do: 'look', all: 'mine' }), conversations.all(), sends(ask, ais) as Promise<{ readonly done?: boolean; readonly ais?: readonly AI[] } | undefined>, looksAtMe(ask, `${lettingIn}/me`)])
  if (!own.done) return { wrong: own }
  return { ...(me === undefined ? {} : { me: me.name }), own: listIn<ListedOwn>(own).map(one => asOwn(one, new Map())), talks: talks ?? [], ais: (there?.done === true ? there.ais ?? [] : []).filter(({ name, is }) => is !== 'out' && me !== undefined && name.endsWith(` for ${me.name}`)) }
}
const many = (n: number, one: string, more: string): readonly string[] => (n === 0 ? [] : [`${numberInWords(n)} ${n === 1 ? one : more}`])
/** What there is, each in a few words. Nothing: there is nothing to ask about. */
export const hereInWords = ({ own, talks }: Pick<Here, 'own' | 'talks'>): readonly string[] => {
  const sessions = own.filter(isSession), groups = own.filter(isGroup), kept = own.filter(one => !isSession(one) && !isGroup(one) && one.whose === undefined), theirs = sessions.filter(isTheirs)
  return [
    ...many(theirs.length, 'session you are in charge of', 'sessions you are in charge of'), ...many(sessions.length - theirs.length, 'session of somebody else', 'sessions of others'),
    ...many(kept.length, 'thing you kept', 'things you kept'), ...many(own.length - sessions.length - groups.length - kept.length, 'thing that another person opened to you', 'things that others opened to you'), ...many(groups.length, 'group you are in', 'groups you are in'), ...many(talks.length, 'talk with the assistant', 'talks with the assistant'),
  ]
}

/** Lets go of every role in a session, before somebody comes back into it who may be another person: a role for one would be taken. */
export const leavesRoles = async (messages: Messages, session: string, roles: readonly string[]): Promise<Answer | undefined> => {
  let refused: Answer | undefined
  for (const role of roles) {
    const answer = await messages.send({ do: 'request', session, component: role, action: 'leave', once: newName() })
    if (!answer.done) refused ??= answer
  }
  return refused
}

/** Empties an account and then deletes it, in an order in which whoever is stopped half way can go on: the account goes last. What could not be done is told
 *  in words, and then the account is still there. `tells`: what is under way. */
export const deletesAll = async (asks: Asks, tells: (words: string) => void): Promise<readonly string[]> => {
  const { messages, conversations, ask, ais, lettingIn } = asks, left: string[] = [], here = await whatIsHere(asks)
  const is = (what: string, answer: Answer | undefined): void => { if (answer?.done !== true) left.push(`${what}: ${answer === undefined ? 'The server did not answer.' : saidBy(answer)}`) }
  if ('wrong' in here) return [saidBy(here.wrong)]
  // The account goes last, and only for whoever signed in again. So that is asked before anything is taken away.
  const ways = await sends(ask, `${lettingIn}/ways`) as Answer & { readonly 'signed in again for'?: number } | undefined
  if (ways?.done !== true) return [ways === undefined ? 'The server did not answer.' : saidBy(ways)]
  // With a little time left it could be over before the account itself goes.
  if ((ways['signed in again for'] ?? 0) < 120) return ['It is too long ago that you signed in again. Nothing was taken away. Do that once more under “How you sign in”, then delete the account.']
  // Who is in charge of a group alone, with others in it, hands it on first: asked before anything is taken away, for then it is no use to begin.
  const held = await Promise.all(here.own.filter(one => isGroup(one) && one.people !== 1 && one.may === 'in charge').map(async one => [one, here.me === undefined ? undefined : await rightsRequest(messages, one.under, { action: 'let out', sent: { who: `person ${here.me}` } }, true)] as const))
  const stands = held.flatMap(([one, answer]) => (answer?.done === true ? [] : [`${one.called}: ${answer === undefined ? 'The server did not answer.' : saidBy(answer)}`]))
  if (stands.length > 0) return stands
  tells('Your name is taken away …')
  is('Your name', await sends(ask, `${lettingIn}/me`, { called: '' }))
  for (const { name, session } of here.ais) {
    tells('Your AIs leave their roles …')
    is(name, await ask(ais, { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ session, name }) }).then(back => back.json() as Promise<Answer>).then(said => (said.done && (said as { readonly ai?: { readonly is?: string } }).ai?.is !== 'out' ? undefined : said)).catch(() => undefined))
  }
  for (const [at, one] of here.own.entries()) {
    tells(`${at + 1} of ${here.own.length}: ${one.called} …`)
    if (isSession(one)) {
      const rights = isTheirs(one) ? await looksAtRights(messages, `session/${one.name}`) : { out: 'It is of somebody else.' }
      if (rights === undefined) { is(one.called, undefined); continue }
      // Where somebody else is in charge too, it is theirs as well, and stays: only the roles are let go.
      if ('out' in rights || rights.people.some(({ word, isYou }) => word === 'in charge' && !isYou)) {
        const refused = await leavesRoles(messages, one.name, one.roles)
        if (refused !== undefined) is(one.called, refused)
        continue
      }
    }
    // A group that nobody else is in goes into the bin. Of any other they only go, and where nobody else is in charge the server says what to do first.
    else if (isGroup(one)) { is(one.called, one.people === 1 ? await asksBin(messages, one.under, 'take out') : here.me === undefined ? undefined : await leavesIt(messages, one.under, here.me)); continue }
    // What another person keeps is not theirs to take away: they only leave it, also where they are in charge of it too.
    else if (one.whose !== undefined) { is(one.called, here.me === undefined ? undefined : await leavesIt(messages, one.under, here.me)); continue }
    is(one.called, await asksBin(messages, one.under, 'take out'))
  }
  for (const { name, title } of here.talks) {
    tells('Your talks with the assistant …')
    const back = await conversations.end(name)
    if (!back.done && back.because !== 'name') left.push(`${title}: ${back.why}`)
  }
  if (left.length > 0) return left
  is('The account', await sends(ask, `${lettingIn}/forget`, { account: 'all of it' }))
  return left
}
