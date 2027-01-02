// A passkey from the press of a button to what the site says: what the browser is asked, what goes back, and what is said where nothing comes of it.
import { expect, test } from 'bun:test'
import { saidBy } from './messages.ts'
import { type Device, type For, deviceIn, inText, looksAtWays, withPasskey } from './passkey.ts'

const signs = (text: string): ArrayBuffer => new Uint8Array(Buffer.from(text)).buffer
const QUESTION = { done: true, challenge: 'a.question', site: 'a.test', person: 'visitor 1', called: 'Kari', 'there already': ['-_8'], among: ['-_8'] }
/** The site and a device beside each other. `says`: what the site answers at the end. */
const both = (device: Partial<Device>, says: object | null = { done: true }) => {
  const sent: [string, unknown][] = []
  const ask = async (address: string, how: RequestInit = {}): Promise<Response> => { sent.push([address, JSON.parse(String(how.body))]); if (address.endsWith('/passkey')) return Response.json(QUESTION); if (says === null) throw new Error('away'); return Response.json(says) }
  return { sent, does: (what: For, before?: () => Promise<unknown>) => withPasskey({ ask, lettingIn: '/letting-in', device: device as Device, today: '2 Jan 2027', ...(before === undefined ? {} : { before }) }, what) }
}
const MADE = { response: { clientDataJSON: signs('said'), getAuthenticatorData: () => signs('data'), getPublicKey: () => signs('key') } }
const USED = { rawId: signs('id'), response: { clientDataJSON: signs('said'), authenticatorData: signs('data'), signature: signs('signature'), userHandle: signs('visitor 1') } }
const fails = (name: string) => async (): Promise<never> => { throw new DOMException('no', name) }

test('bytes go as base64url, which a server and a browser write alike', () => {
  for (const bytes of [[], [0], [251, 255], [255, 254, 253, 252]]) expect(inText(new Uint8Array(bytes).buffer)).toBe(Buffer.from(bytes).toString('base64url'))
})
test('a new one: the device is told what the site said, always asks who is there, and is not asked where it has one', async () => {
  const asked: CredentialCreationOptions[] = [], { sent, does } = both({ create: async options => { asked.push(options!); return MADE as unknown as Credential } })
  expect(await does('new, not mine')).toEqual({ done: true })
  const { rp, user, challenge, attestation, pubKeyCredParams, excludeCredentials, authenticatorSelection } = asked[0]!.publicKey!
  expect([rp.id, user.name, Buffer.from(user.id as Uint8Array).toString(), Buffer.from(challenge as Uint8Array).toString(), attestation]).toEqual(['a.test', 'Kari, since 2 Jan 2027', 'visitor 1', 'a.question', 'none'])
  expect([pubKeyCredParams.map(({ alg }) => alg), authenticatorSelection]).toEqual([[-7, -257, -8], { residentKey: 'required', requireResidentKey: true, userVerification: 'required' }])
  expect([...excludeCredentials![0]!.id as Uint8Array]).toEqual([251, 255])
  expect(sent).toEqual([['/letting-in/passkey', { for: 'new', 'not mine': true }], ['/letting-in/passkey/made', { clientDataJSON: 'c2FpZA', authenticatorData: 'ZGF0YQ', publicKey: 'a2V5' }]])
})
test('one that is there: what the device says goes to the site, after the page has let go of what it must', async () => {
  const order: string[] = [], { sent, does } = both({ get: async options => { order.push(`device ${options!.publicKey!.userVerification}`); return USED as unknown as Credential } })
  expect(await does('sign in', async () => order.push(`before, with ${sent.length} sent`))).toEqual({ done: true })
  expect(order).toEqual(['device required', 'before, with 1 sent'])
  expect(sent[1]).toEqual(['/letting-in/passkey/used', { id: 'aWQ', clientDataJSON: 'c2FpZA', authenticatorData: 'ZGF0YQ', signature: 'c2lnbmF0dXJl', userHandle: 'dmlzaXRvciAx' }])
})
test('where nothing comes of it the page says why and what to do, and the site is told nothing', async () => {
  const words: Record<string, string> = {}
  for (const name of ['NotAllowedError', 'InvalidStateError', 'SecurityError', 'NotSupportedError', 'UnknownError']) {
    const { sent, does } = both({ create: fails(name), get: fails(name) })
    for (const what of ['add', 'sign in'] as const) words[`${name}, ${what}`] = saidBy(await does(what))
    expect(sent.map(([address]) => address)).toEqual(['/letting-in/passkey', '/letting-in/passkey'])
  }
  expect(words['NotAllowedError, sign in']).toContain('I am new here')
  expect(words['InvalidStateError, add']).toContain('has a passkey of this account already')
  expect(new Set(Object.values(words)).size).toBeGreaterThan(5)
  // An old browser that does not hand over the key.
  expect(saidBy(await both({ create: async () => ({ response: { ...MADE.response, getPublicKey: undefined } }) as unknown as Credential }).does('new'))).toContain('remove it there')
})
test('a passkey that the site did not take is said to lie on the device', async () => {
  const no = { done: false, because: 'agent', why: 'No.', instead: 'Begin again.' }, create = async () => MADE as unknown as Credential
  expect(saidBy(await both({ create }, no).does('add'))).toContain('remove it there')
  expect(saidBy(await both({ get: async () => USED as unknown as Credential }, no).does('sign in'))).not.toContain('remove it there')
  expect(saidBy(await both({ create }, { ...no, because: 'name' }).does('add'))).not.toContain('remove it there')
  // Nobody knows then whether it was written down, and it may be the only way into the account.
  for (const what of ['add', 'new'] as const) for (const says of [null, {}]) {
    const answer = await both({ create }, says).does(what)
    expect(answer).toMatchObject({ done: false, because: 'server' }); expect(saidBy(answer)).toContain('Do not remove it'); expect(saidBy(answer)).not.toContain('opens nothing')
  }
})
test('a browser without passkeys is known, and a list that does not come is said', async () => {
  const credentials = {} as Device
  expect([deviceIn({ navigator: { credentials } }), deviceIn({ PublicKeyCredential: class {}, navigator: { credentials } })]).toEqual([undefined, credentials])
  expect(await looksAtWays({ ask: async () => { throw new Error('away') }, lettingIn: '/letting-in' })).toMatchObject({ wrong: { done: false, because: 'server' } })
})
