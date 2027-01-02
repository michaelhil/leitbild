// Signing in with a passkey, as the page has it: the site says what the device is asked, the browser asks it, and what it answers goes back. And the ways of
// signing in that an account has. What the site checks stands in letting-in/passkey.ts and letting-in/ways.ts.

import { type Answer, no } from '@leitbild/scenario'
import { type Asks, sends } from './account.ts'

/** A way of signing in of whoever is signed in. */
export type YourWay = {
  /** A fingerprint of it, by which it is named here. */
  readonly id: string
  /** `passkey`, or the service's name; and what it is called. */
  readonly with: string; readonly called: string
  /** When a passkey was made here. Of a service it is not known. */
  readonly made?: string
  /** Whether one can sign in with it now on this site; and whether whoever looks signed in again with it just now. */
  readonly 'works now': boolean; readonly 'just used'?: true
}
/** `signed in again for`: for how many seconds more one may add a way, take one off and delete the account. Left out: one signs in again first. */
export type YourWays = { readonly ways: readonly YourWay[]; readonly 'signed in again for'?: number }
export const looksAtWays = async ({ ask, lettingIn }: Pick<Asks, 'ask' | 'lettingIn'>): Promise<YourWays | { readonly wrong: Answer }> => {
  const said = await sends(ask, `${lettingIn}/ways`)
  return said?.done === true ? said as unknown as YourWays : { wrong: said ?? no('server', 'The server did not answer.', 'Load this page again in a while.') }
}

/** What the browser has for passkeys. Undefined: it has none. */
export type Device = Pick<CredentialsContainer, 'create' | 'get'>
export const deviceIn = (window: { readonly PublicKeyCredential?: unknown; readonly navigator: { readonly credentials?: Device } }): Device | undefined => (typeof window.PublicKeyCredential === 'function' ? window.navigator.credentials : undefined)

/** Not every browser that has passkeys can write base64url by itself. */
export const inText = (bytes: ArrayBuffer): string => btoa(Array.from(new Uint8Array(bytes), byte => String.fromCharCode(byte)).join('')).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
const inBytes = (text: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), sign => sign.charCodeAt(0))
const signs = (text: string): Uint8Array<ArrayBuffer> => new TextEncoder().encode(text)
const listed = (numbers: readonly string[]): PublicKeyCredentialDescriptor[] => numbers.map(number => ({ type: 'public-key', id: inBytes(number) }))

/** The kinds of keys that the site can check, in the order in which it likes them: ES256, which nearly every device has, RS256 for some of Windows, and EdDSA. */
const KINDS = [-7, -257, -8] as const
/** What the site says that the device is asked. */
type Question = { readonly challenge: string; readonly site: string; readonly person: string; readonly called: string; readonly 'there already': readonly string[]; readonly among?: readonly string[] }
export type For = 'new' | 'new, not mine' | 'sign in' | 'confirm' | 'add'

const makes = async (device: Device, { challenge, site, person, called, 'there already': has }: Question, takes: number, today: string): Promise<object> => {
  // By this name whoever has several finds it again in the list of their device. It goes nowhere else.
  const name = `${called === '' ? 'Account' : called}, since ${today}`
  const made = await device.create({ publicKey: {
    rp: { id: site, name: 'Leitbild.ai' }, user: { id: signs(person), name, displayName: name }, challenge: signs(challenge), timeout: takes, attestation: 'none',
    pubKeyCredParams: KINDS.map(alg => ({ type: 'public-key', alg })), excludeCredentials: listed(has),
    // Kept on the device, so that it is found with no name typed; and the device asks who is there each time.
    authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'required' },
  } }) as PublicKeyCredential | null
  const its = made?.response as AuthenticatorAttestationResponse | undefined, key = its?.getPublicKey?.() ?? null
  if (its === undefined || key === null) throw new Error('no key')
  return { clientDataJSON: inText(its.clientDataJSON), authenticatorData: inText(its.getAuthenticatorData()), publicKey: inText(key) }
}
const uses = async (device: Device, { challenge, site, among = [] }: Question, takes: number): Promise<object> => {
  const used = await device.get({ publicKey: { rpId: site, challenge: signs(challenge), timeout: takes, userVerification: 'required', allowCredentials: listed(among) } }) as PublicKeyCredential | null
  if (used === null) throw new Error('nothing came')
  const its = used.response as AuthenticatorAssertionResponse
  return { id: inText(used.rawId), clientDataJSON: inText(its.clientDataJSON), authenticatorData: inText(its.authenticatorData), signature: inText(its.signature), ...(its.userHandle === null ? {} : { userHandle: inText(its.userHandle) }) }
}

/** Why nothing came of it, as the browser says it by the name of its error, and what to do. The browser does not tell one cause from the other where that would say whether there is a passkey. */
const notDone = (failure: unknown, what: For): Answer => {
  const name = failure instanceof Error ? failure.name : '', isMade = what !== 'sign in' && what !== 'confirm'
  if (name === 'InvalidStateError') return no('message', 'This device has a passkey of this account already, so none was made.', 'Make the second one on another device: choose your phone or another device where your browser asks where to keep it.')
  if (name === 'SecurityError') return no('agent', 'The browser allows no passkey of this site at this address.', 'Open the site at its own address, without anything before it.')
  if (name === 'NotSupportedError' || name === 'ConstraintError') return no('agent', 'This device cannot make a passkey that asks for finger, face or PIN, so none was made.', 'Set up a finger, a face or a PIN on it first, or take your phone: most browsers offer that.')
  if (!['NotAllowedError', 'AbortError', 'TimeoutError'].includes(name)) return no('agent', 'The browser did not hand over what this site needs of the passkey. Nothing was changed.', isMade ? 'Try another browser. If your device lists a new passkey for this site, remove it there: it opens nothing.' : 'Try another browser, or sign in in another way.')
  return isMade ? no('agent', 'No passkey was made: it was stopped, or it took too long.', 'Press the button again. If your browser offered no place to keep it, take another browser or your phone.')
    : no('agent', 'No passkey was used: it was stopped, it took too long, or there is none of this site on this device.', what === 'sign in' ? 'Press the button again. Where your browser asks, you can also take the phone that has it. If you were never here, press “I am new here”.' : 'Press the button again, or sign in again in another way.')
}

export type PasskeyAsks = Pick<Asks, 'ask' | 'lettingIn'> & {
  readonly device: Device
  /** For how many milliseconds the device waits. The site waits a little longer. */
  readonly takes?: number
  /** The day, as the reader writes it. */
  readonly today?: string
  /** Called when the device has answered, before the site is told. */
  readonly before?: () => Promise<unknown>
}
/** One question, from the press of a button to what the site says. */
export const withPasskey = async ({ ask, lettingIn, device, takes = 290_000, today = new Date().toLocaleDateString(undefined, { dateStyle: 'medium' }), before }: PasskeyAsks, what: For): Promise<Answer> => {
  const away = no('server', 'The server did not answer.', 'Try again in a while.'), isMade = what !== 'sign in' && what !== 'confirm'
  const question = await sends(ask, `${lettingIn}/passkey`, what === 'new, not mine' ? { for: 'new', 'not mine': true } : { for: what })
  if (question?.done !== true) return question ?? away
  let answered: object
  try { answered = await (isMade ? makes(device, question as unknown as Question, takes, today) : uses(device, question as unknown as Question, takes)) } catch (failure) { return notDone(failure, what) }
  await before?.()
  const said = await sends(ask, `${lettingIn}/passkey/${isMade ? 'made' : 'used'}`, answered)
  if (!isMade) return said ?? away
  // The site may have written it down before the answer was lost, and then this passkey may be all that opens the account: nobody is told to remove it.
  if (typeof said?.done !== 'boolean') return no('server', 'The server did not answer, so it is not known whether the new passkey counts.', `Do not remove it from your device. Load this page again${what === 'add' ? ' and look whether it stands in the list.' : ', and press “I have been here before”. Only if the site does not know it, begin anew.'}`)
  // Refused, the device has it all the same, and would offer it every time. One that is known here already opens an account (`name`).
  return said.done || said.because === 'name' ? said : { ...said, instead: `${said.instead} Your device has kept the new passkey, and it opens nothing: remove it there.` }
}
