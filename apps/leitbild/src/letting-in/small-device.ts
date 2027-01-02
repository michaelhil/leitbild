// A small device that makes and uses passkeys, for tests: what a phone or a PC does with its chip, done by a program that asks nobody. Each thing in an
// answer can be changed, as somebody would who tries to get in.

import { type KeyObject, createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto'

const inText = (bytes: Uint8Array): string => Buffer.from(bytes).toString('base64url')
const hash = (of: string | Uint8Array): Buffer => createHash('sha256').update(of).digest()
/** There, asked, and may be copied; and a passkey was made. */
const ASKED = 1 + 4 + 8, MADE = 64

/** What the site asks, as far as the device reads it. */
export type Asked = { readonly challenge: string; readonly site: string; readonly person?: string; readonly among?: readonly string[]; readonly 'there already'?: readonly string[] }
type Passkey = { readonly number: string; readonly person: string; readonly key: KeyObject; readonly publicKey: string }
/** `origin`: where the page is; `site`: for which the device answers; `number`: with which of its passkeys; `by`: whose key signs. */
export type Changes = { readonly origin?: string; readonly site?: string; readonly kind?: string; readonly flags?: number; readonly said?: object; readonly number?: string; readonly by?: Passkey; readonly person?: string | null; readonly publicKey?: string }

const KEYS = { ES256: () => generateKeyPairSync('ec', { namedCurve: 'P-256' }), RS256: () => generateKeyPairSync('rsa', { modulusLength: 2048 }), EdDSA: () => generateKeyPairSync('ed25519') } as const
export const smallDevice = (origin: string, kind: keyof typeof KEYS = 'ES256') => {
  const passkeys: Passkey[] = []
  const clientDataOf = (type: string, { challenge }: Asked, changes: Changes): Buffer =>
    Buffer.from(JSON.stringify({ type: changes.kind ?? type, challenge: inText(Buffer.from(challenge)), origin: changes.origin ?? origin, crossOrigin: false, ...changes.said }))
  const dataOf = (asked: Asked, flags: number, changes: Changes, more: Uint8Array = new Uint8Array()): Buffer => Buffer.concat([hash(changes.site ?? asked.site), Buffer.from([changes.flags ?? flags, 0, 0, 0, 0]), more])
  return {
    passkeys,
    makes: (asked: Asked, changes: Changes = {}) => {
      const { privateKey: key, publicKey } = KEYS[kind](), number = changes.number === undefined ? randomBytes(32) : Buffer.from(changes.number, 'base64url'), long = Buffer.alloc(2)
      long.writeUInt16BE(number.length)
      const its: Passkey = { number: inText(number), person: asked.person ?? '', key, publicKey: inText(publicKey.export({ format: 'der', type: 'spki' })) }
      passkeys.push(its)
      // Behind the number stands the key in another form. Of that the site only looks whether these numbers of it are there.
      const { x, y, n } = publicKey.export({ format: 'jwk' }), behind = [x, y, n].flatMap(part => (part === undefined ? [] : [Buffer.from(part, 'base64url')]))
      return { clientDataJSON: inText(clientDataOf('webauthn.create', asked, changes)), authenticatorData: inText(dataOf(asked, ASKED + MADE, changes, Buffer.concat([new Uint8Array(16), long, number, ...behind]))), publicKey: changes.publicKey ?? its.publicKey }
    },
    uses: (asked: Asked, changes: Changes = {}) => {
      const its = passkeys.find(({ number }) => (changes.number === undefined ? asked.among === undefined || asked.among.includes(number) : number === changes.number))
      if (its === undefined) throw new Error('the device has no such passkey')
      const clientData = clientDataOf('webauthn.get', asked, changes), data = dataOf(asked, ASKED, changes), person = changes.person === undefined ? its.person : changes.person
      return { id: its.number, clientDataJSON: inText(clientData), authenticatorData: inText(data), signature: inText(sign(kind === 'EdDSA' ? null : 'sha256', Buffer.concat([data, hash(clientData)]), (changes.by ?? its).key)), ...(person === null ? {} : { userHandle: inText(Buffer.from(person)) }) }
    },
  }
}
