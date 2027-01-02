// The ways by which somebody signs in: a passkey, which a device keeps and uses with finger, face or PIN, and the list of all ways of one account.
//
//   POST /letting-in/passkey        {"for": "new"}: a question for the device of somebody who begins an account; with "not mine": true what was made in this
//                                   browser is somebody else's. {"for": "sign in"}: of somebody who has one. {"for": "confirm"}: whoever is signed in shows once more who they are.
//                                   {"for": "add"}: one more passkey for their account. The answer says what the device is asked with
//   POST /letting-in/passkey/made   what a device answers that made a passkey: to "new" and "add"
//   POST /letting-in/passkey/used   what a device answers that used one: to "sign in" and "confirm"
//   GET  /letting-in/ways           the ways of whoever is signed in, and for how long they count as signed in again (signed-in-again.ts)
//   POST /letting-in/ways           {"take off": "<its id>"}: one goes. Every sign-in of the account ends, and this browser gets a new one
//
// Somebody new and somebody who was here before ask for two different things, so a passkey that is not known never begins an account. All of it is for a page
// of this site in its own window, by its cookie. What is checked of an answer stands in passkey.ts.

import { createHash } from 'node:crypto'
import type { Proven } from '@leitbild/scenario'
import type { Arriving } from './arriving.ts'
import { answer } from './letting-in.ts'
import { readNamed } from './me.ts'
import { type Address, type Purpose, PURPOSES, bytesIn, challengeIn, createQuestions, madeIn, mustBeSigned } from './passkey.ts'
import { PASSKEY as IS_PASSKEY, type People, type WayIn, isSameWay } from './people.ts'
import { HOLDS_AGAIN, type SignedInAgain } from './signed-in-again.ts'
import { fromAnotherSite, fromElsewhere, refused, visitorName } from './visitor.ts'

export const PASSKEY = '/letting-in/passkey', MADE = `${PASSKEY}/made`, USED = `${PASSKEY}/used`, WAYS = '/letting-in/ways'

/** Where passkeys are offered: this site's address, and how many accounts there may be that only a passkey opens. */
export type Passkeys = Address & { readonly most: number | 'off' }
export type WaysGiven = {
  readonly people: People; readonly services: readonly { readonly name: string; readonly called: string }[]; readonly arriving: Arriving; readonly again: SignedInAgain
  /** Left out: no passkeys are offered, and only the list is there. */
  readonly passkeys?: Passkeys | undefined; readonly now?: () => number; readonly tell: (words: string) => void
}
type Sent = { readonly [name: string]: unknown }

/** A way is named to the page by a fingerprint: the number that a service has for somebody stays here. */
const idOf = ({ service, number }: WayIn): string => createHash('sha256').update(`${service} ${number}`).digest('base64url').slice(0, 22)
const BEGIN_AGAIN = 'Begin again from the page.'
const notSignedIn = (): Response => answer(refused('You are not signed in here any more, so nothing was changed.', 'Sign in, then begin again.'), 401)
const notAgain = (): Response => answer(refused('For that you first sign in again. Nothing was changed.', `Sign in again on the page of your account: it holds for ${HOLDS_AGAIN / 60_000} minutes, in this browser alone.`), 403)
const isStopped = (): Response => answer(refused('This account was stopped by whoever looks after this site.', 'Write to whoever is responsible for this site.'), 403)

export const createWays = ({ people, services, arriving, again, passkeys, now = Date.now, tell }: WaysGiven) => {
  const questions = createQuestions(now)
  /** What a device answered is good, or the refusal that says why not. */
  const good = <Its>(reads: () => Its): { readonly its: Its } | { readonly not: Response } => {
    try { return { its: reads() } } catch (failure) { return { not: answer(refused(`${(failure as Error).message} Nothing was changed.`, BEGIN_AGAIN), 403) } }
  }
  const isFull = (most: number | 'off'): Response => answer(refused(most === 0 ? 'This site takes no new accounts with a passkey.' : `This site takes no more new accounts with a passkey: there may be ${most}.`, 'Sign in in another way if you can, or go on without signing in. Whoever is responsible for this site can raise that number.', 'limit'), 409)

  const asks = async (request: Request, { address, site, most }: Passkeys, { for: purpose, 'not mine': isNotMine, ...more }: Sent): Promise<Response> => {
    if (!PURPOSES.some(each => each === purpose) || Object.keys(more).length > 0 || (isNotMine !== undefined && (isNotMine !== true || purpose !== 'new'))) return answer(refused('What was sent with it is not understood.', `Send {"for": ${PURPOSES.map(each => `"${each}"`).join(' or ')}}.`, 'message'), 400)
    // The browser would refuse it too, in words that help nobody.
    if (request.headers.get('origin') !== address) return answer(refused(`The passkeys of this site belong to ${address}.`, `Open ${address}/scenarios/?account and sign in there.`), 403)
    const told = (about: { readonly person?: string; readonly had?: boolean }, more: object): Response => {
      const { challenge, cookie } = questions.asks(request, { ...about, for: purpose as Purpose })
      return answer({ done: true, challenge, site, ...more }, 200, [cookie])
    }
    if (purpose === 'sign in') return told({}, {})
    if (purpose === 'new') {
      if (most !== 'off' && people.withPasskeysAlone() >= most) return isFull(most)
      // The device holds the name of the account with the passkey, so somebody new has their name before they have the account.
      const visitor = isNotMine === true ? undefined : await arriving.visitorIn(request)
      // What is in this browser was to be theirs, and it is nobody's any more: an account may have been made of it already, whose answer was lost.
      if (visitor === undefined && isNotMine !== true) return answer(refused('This browser is no visitor of this site now, so there is nothing here to begin an account with.', 'Load this page again. If you have just made a passkey, press “I have been here before”.', 'agent'), 409)
      const person = visitor?.name ?? visitorName()
      return told({ person, had: visitor !== undefined }, { person, called: visitor?.called ?? '', 'there already': [] })
    }
    const its = await arriving.signedInHere(request)
    if (its === undefined) return notSignedIn()
    const numbers = people.waysOf(its.name).filter(({ service }) => service === IS_PASSKEY).map(({ number }) => number)
    if (purpose === 'confirm') return numbers.length === 0 ? answer(refused('None of your ways of signing in is a passkey.', 'Sign in again with the way you have.', 'message'), 409) : told({ person: its.name }, { among: numbers })
    return again.holds(request, its) === undefined ? notAgain() : told({ person: its.name }, { person: its.name, called: its.called ?? '', 'there already': numbers })
  }

  const made = async (request: Request, { address, site, most }: Passkeys, { clientDataJSON, authenticatorData, publicKey }: Sent): Promise<Response> => {
    const read = good(() => {
      const challenge = challengeIn(bytesIn(clientDataJSON, 'text of the browser'), 'webauthn.create', address), question = questions.answered(request, challenge, ['new', 'add'])
      return { question, ...madeIn(bytesIn(authenticatorData, 'data'), bytesIn(publicKey, 'public key'), site) }
    })
    if ('not' in read) return read.not
    // Nothing waits between the look whether it was used and this, so of two at once one is refused.
    const { question: { for: purpose, person = '', had }, number, key } = read.its, gone = questions.isUsed(request, read.its.question), way = { service: IS_PASSKEY, number }
    const isKnown = (): Response => answer(refused('This passkey is known here already. Nothing was changed.', 'Sign in with it: you have been here before.', 'name'), 409, [gone])
    if (purpose === 'new') {
      const came = await arriving.arrives(request, (visitor, until) => (had && visitor?.name !== person ? 'name taken' : people.beginsWithPasskey({ name: person, called: had ? visitor?.called ?? '' : '', number, key, until, most })))
      if (came === 'known') return isKnown()
      if (came === 'full') return isFull(most)
      if (came === 'name taken') return answer(refused('Meanwhile somebody signed in or out in another page of this browser, so no account was made.', BEGIN_AGAIN, 'message'), 409, [gone])
      return answer({ done: true, 'signed in': 'new' }, 200, [...came.cookies, gone])
    }
    const its = await arriving.signedInHere(request)
    if (its === undefined || its.name !== person) return notSignedIn()
    const by = again.holds(request, its)?.by, is = by === undefined ? 'not again' : people.adds(its.name, its.signed, by, way, key)
    if (is === 'not again') return notAgain()
    if (is === 'of another') return answer(refused('This passkey opens another account on this site already. Nothing was changed: two accounts are never joined.', 'To use it here, sign in with it and take it off there, or delete that account.', 'message'), 409, [gone])
    return is === 'there already' ? isKnown() : answer({ done: true, added: idOf(way) }, 200, [gone])
  }

  const used = async (request: Request, { address, site }: Passkeys, { id, clientDataJSON, authenticatorData, signature, userHandle }: Sent): Promise<Response> => {
    const read = good(() => {
      const clientData = bytesIn(clientDataJSON, 'text of the browser'), question = questions.answered(request, challengeIn(clientData, 'webauthn.get', address), ['sign in', 'confirm'])
      return { question, clientData, number: bytesIn(id, 'number').toString('base64url'), data: bytesIn(authenticatorData, 'data'), signature: bytesIn(signature, 'signature') }
    })
    if ('not' in read) return read.not
    const { question, number, ...signed } = read.its, its = people.passkey(number)
    if (its === undefined) return answer(refused('This site does not know this passkey: it was taken off, or its account was deleted. Nothing was changed.', 'Sign in in another way, or begin as somebody new. You can remove this passkey from your device.', 'name'), 403)
    const checked = good(() => {
      mustBeSigned({ ...signed, key: its.key, site })
      // The device says whose passkey it is. Asked for one of a list it may leave that out, and then the list was of one person.
      if (userHandle === undefined || userHandle === null ? question.for === 'sign in' : bytesIn(userHandle, 'name').toString() !== its.person) throw new Error('The passkey does not name the account it opens.')
    })
    if ('not' in checked) return checked.not
    const gone = questions.isUsed(request, question), way = { service: IS_PASSKEY, number }
    if (question.for === 'sign in') {
      const came = await arriving.arrives(request, (_visitor, until) => people.signInWithPasskey(number, until))
      if (came === 'stopped') return isStopped()
      return came === 'unknown' ? answer(refused('This passkey was taken off just now. Nothing was changed.', 'Sign in in another way.', 'name'), 403, [gone]) : answer({ done: true, 'signed in': 'known' }, 200, [...came.cookies, gone])
    }
    const here = await arriving.signedInHere(request)
    if (here === undefined || here.name !== question.person) return notSignedIn()
    if (its.person !== here.name) return answer(refused('That passkey opens another account than yours. Nothing was changed, and you are signed in as before.', 'Begin again, and choose one of your own.'), 403, [gone])
    return answer({ done: true, 'signed in again': true }, 200, [again.begins(request, here.signed, way), gone])
  }

  const lists = (request: Request, its: Proven): Response => {
    const held = again.holds(request, its)
    return answer({
      done: true, ...(held === undefined ? {} : { 'signed in again for': Math.ceil((held.until - now()) / 1000) }),
      ways: people.waysOf(its.name).map(({ made, ...way }) => ({
        id: idOf(way), with: way.service, called: way.service === IS_PASSKEY ? 'Passkey' : services.find(({ name }) => name === way.service)?.called ?? way.service, ...(made === null ? {} : { made: new Date(made).toISOString() }),
        'works now': way.service === IS_PASSKEY ? passkeys !== undefined : services.some(({ name }) => name === way.service), ...(held !== undefined && isSameWay(way, held.by) ? { 'just used': true } : {}),
      })),
    })
  }
  const takesOff = async (request: Request, its: Proven & { readonly signed: string }, { 'take off': id, ...more }: Sent): Promise<Response> => {
    if (typeof id !== 'string' || Object.keys(more).length > 0) return answer(refused('What was sent with it is not understood.', 'Send {"take off": "<the id of one of your ways>"}.', 'message'), 400)
    const all = people.waysOf(its.name), by = again.holds(request, its)?.by, way = all.find(each => idOf(each) === id)
    // Said first: to sign in again would not help.
    if (way !== undefined && all.length === 1) return answer(refused('This is the only way into your account, so it stays. Without it the account would be lost for good: nobody can give it back to you.', 'Add another way first, sign in again with that one, and then take this one off. Or delete the account.', 'message'), 409)
    if (by === undefined) return notAgain()
    const is = way === undefined ? 'not there' : people.takesOff(its.name, its.signed, by, way, arriving.until())
    if (is === 'not again') return notAgain()
    if (is === 'not there') return answer(refused('That way of signing in is not one of yours any more.', 'Look at the list again.', 'name'), 404)
    if (is === 'just used') return answer(refused('You signed in again with this way just now, so it stays: one way is always left, and one that works.', 'To take it off, first sign in again with another.', 'message'), 409)
    again.goesOn(its.signed, is.signed)
    return answer({ done: true }, 200, [await arriving.signedCookie(request, is)])
  }

  /** Undefined: the address is none of these. */
  return async (request: Request): Promise<Response | undefined> => {
    const { pathname } = new URL(request.url), { method } = request
    if (![PASSKEY, MADE, USED, WAYS].includes(pathname)) return undefined
    if (method !== 'POST' && (pathname !== WAYS || method !== 'GET')) return answer(refused(`${pathname} is not asked with ${method}.`, 'Send POST.', 'message'), 405)
    if (fromAnotherSite(request)) return answer(fromElsewhere(), 403)
    if (request.headers.has('authorization')) return answer(refused('Only the browser itself is asked here, by its cookie.', 'Send no "authorization".'), 401)
    const sent = method === 'GET' ? {} : readNamed(await request.text())
    if (sent === undefined) return answer(refused('What was sent with it is not understood.', 'Send an object as JSON.', 'message'), 400)
    try {
      if (pathname === WAYS) {
        const its = await arriving.signedInHere(request)
        return its === undefined ? notSignedIn() : method === 'GET' ? lists(request, its) : await takesOff(request, its, sent)
      }
      if (passkeys === undefined) return answer(refused('This site offers no passkeys.', 'Sign in in another way, or go on without.', 'message'), 404)
      return await (pathname === PASSKEY ? asks(request, passkeys, sent) : pathname === MADE ? made(request, passkeys, sent) : used(request, passkeys, sent))
    } catch (failure) { tell(`a way of signing in could not be read or written: ${String(failure)}`); return answer(refused('This site cannot read or write that now. Nothing was changed.', 'Try again later.', 'server'), 503) }
  }
}
