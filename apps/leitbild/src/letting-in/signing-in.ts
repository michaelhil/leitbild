// Whether people can sign in here, as the environment of the Host says:
//
//   GOOGLE_CLIENT_ID, …      the services (service.ts)
//   SITE_ADDRESS             where this site is, as https://a.test: with it people can sign in with a passkey (passkey.ts). Left out: no passkeys are offered.
//                            Every passkey belongs to the name in it for good, and opens nothing at another
//                            With neither of the two nobody can sign in, and the site is as it was
//   PASSKEY_ACCOUNTS         left out: off. How many accounts there may be that only a passkey opens. It can be filled by a program that makes accounts, and
//                            then keeps people out: so it is there for a day on which that is the smaller harm
//   SIGNED_IN_DAYS           left out: 90. How long a sign-in stands after the last visit; a browser holds its cookie for a year at most
//   SIGNING_IN_MINUTES       left out: 10. How long somebody may be at the service
//   COPIES_OF_PEOPLE         left out: 7. How many copies of the file of people are held, one for each day
//   WORKSPACE_HOST_HOME      the folder of the Host: people.sqlite lies in it, and copies/ beside it
//
// "off" in place of a number: there is no such limit; of the copies: none are made.
//
// Where SITE_ADDRESS is wrong the log says so, no passkeys are offered, and the services go on.
//
// Nothing that is wrong here stops the Host. Then nobody can sign in, it is told in the log and on the page, and visitors come as ever. The file of
// people is opened wherever it lies, also with no service: without it nobody would know which names are those of people who signed in.

import { existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { ListedLimit } from '@leitbild/scenario'
import { TAKES, addressIn } from './passkey.ts'
import { type People, openPeople } from './people.ts'
import { type Service, servicesBy } from './service.ts'
import { HOLDS_AGAIN } from './signed-in-again.ts'
import type { Passkeys } from './ways.ts'

const MINUTE = 60 * 1000, HOUR = 60 * MINUTE, DAY = 24 * HOUR
/** What stands for "no end" where a time is needed. */
const FOREVER = 100 * 365 * DAY

type Env = Readonly<Record<string, string | undefined>>
const numberIn = (env: Env, name: string, otherwise: number | 'off', least = 1): number | 'off' => {
  const said = env[name]
  if (said === undefined || said === '') return otherwise
  if (said !== 'off' && (!/^(0|[1-9]\d{0,5})$/.test(said) || Number(said) < least)) throw new Error(`${name} is neither a whole number of ${least} or more nor "off": ${said}`)
  return said === 'off' ? said : Number(said)
}
type Limits = { readonly days: number | 'off'; readonly minutes: number | 'off'; readonly copies: number | 'off'; readonly passkeyAccounts: number | 'off' }
const limitsIn = (env: Env): Limits => ({ days: numberIn(env, 'SIGNED_IN_DAYS', 90), minutes: numberIn(env, 'SIGNING_IN_MINUTES', 10), copies: numberIn(env, 'COPIES_OF_PEOPLE', 7), passkeyAccounts: numberIn(env, 'PASSKEY_ACCOUNTS', 'off', 0) })
const listed = ({ days, minutes, copies, passkeyAccounts }: Limits, hasPasskeys: boolean): readonly ListedLimit[] => {
  const one = (name: string, is: number | 'off', unit: ListedLimit['in'], means: string, by: ListedLimit['changed by'] = 'whoever runs the server'): ListedLimit => ({ name, is, in: unit, means, 'changed by': by })
  return [
    one('signedIn', days === 'off' ? days : days * DAY / 1000, 'seconds', 'How long you stay signed in after your last visit.'),
    one('signingIn', minutes === 'off' ? minutes : minutes * MINUTE / 1000, 'seconds', 'How long signing in at the other service may take.'),
    one('copiesOfPeople', copies, 'each', 'How many copies are held of the file of those who signed in, one for each day. An account that was deleted is in them until then.'),
    one('signedInAgain', HOLDS_AGAIN / 1000, 'seconds', 'How long it holds that you signed in again, before you add a way of signing in, take one off or delete your account.', 'the program'),
    ...(hasPasskeys ? [
      one('passkeyAccounts', passkeyAccounts, 'each', 'How many accounts there may be that only a passkey opens. Past it nobody begins a new one with a passkey. All others go on, and whoever signs in with another service is not counted.'),
      one('passkeyTakes', TAKES / 1000, 'seconds', 'How long your device may take to make or use a passkey.', 'the program'),
    ] : []),
  ]
}

export type SigningIn = {
  readonly people?: People | undefined; readonly services: readonly Service[]
  /** Left out: no passkeys are offered. */
  readonly passkeys?: Passkeys | undefined
  /** What is told where nobody can sign in though somebody should. */
  readonly broken?: string | undefined
  readonly limits: readonly ListedLimit[]
  /** In milliseconds: how long a sign-in stands after a visit, and how long somebody may be at the service. */
  readonly holds: number; readonly takes: number
  readonly stop: () => void
}

const COPY = /^people-\d{4}-\d\d-\d\d\.sqlite$/
/** The copy of this day, if there is none yet, and as many of those before as are held. */
export const copyOfToday = (people: People, folder: string, held: number, now: number): void => {
  mkdirSync(folder, { recursive: true })
  const name = `people-${new Date(now).toISOString().slice(0, 10)}.sqlite`
  // It has its name only when it is whole.
  if (!existsSync(join(folder, name))) { const begun = join(folder, 'begun.sqlite'); rmSync(begun, { force: true }); people.copyTo(begun); renameSync(begun, join(folder, name)) }
  for (const old of readdirSync(folder).filter(each => COPY.test(each)).sort().slice(0, -held)) rmSync(join(folder, old))
}

/** Undefined: no service is named, and nobody ever signed in here. It never fails. */
export const signingInBy = (env: Env, tell: (words: string) => void, now: () => number = Date.now): SigningIn | undefined => {
  const home = resolve(env.WORKSPACE_HOST_HOME ?? './data/workspace-host'), file = join(home, 'people.sqlite')
  let limits: Limits = { days: 90, minutes: 10, copies: 7, passkeyAccounts: 'off' }, services: readonly Service[] = [], passkeys: Passkeys | undefined, people: People | undefined, broken: string | undefined
  const breaks = (what: string, failure: unknown): void => { tell(`nobody can sign in: ${what}: ${failure instanceof Error ? failure.message : String(failure)}`); services = [], passkeys = undefined, broken = 'Signing in does not work now. Everything else goes on.' }
  try { limits = limitsIn(env), services = servicesBy(env) } catch (failure) { breaks('the environment', failure) }
  if (broken === undefined && (env.SITE_ADDRESS ?? '') !== '') try { passkeys = { ...addressIn(env.SITE_ADDRESS!), most: limits.passkeyAccounts } }
  catch (failure) { if (services.length === 0) breaks('the environment', failure); else tell(`no passkeys are offered: ${(failure as Error).message}`) }
  if (services.length > 0 || passkeys !== undefined || existsSync(file)) try { people = openPeople(file, now, tell) } catch (failure) { breaks(`the file ${file}`, failure) }
  if (people === undefined && broken === undefined) return undefined
  const cares = (): void => {
    try { people?.sweep(); if (limits.copies !== 'off' && people !== undefined) copyOfToday(people, join(home, 'copies'), limits.copies, now()) }
    catch (failure) { tell(`the copy of the file of people for today was not made: ${String(failure)}`) }
  }
  cares()
  const again = setInterval(cares, HOUR)
  again.unref()
  return {
    people, services, passkeys, broken, limits: listed(limits, passkeys !== undefined), holds: limits.days === 'off' ? FOREVER : limits.days * DAY, takes: limits.minutes === 'off' ? FOREVER : limits.minutes * MINUTE,
    stop: () => { clearInterval(again); people?.close() },
  }
}
