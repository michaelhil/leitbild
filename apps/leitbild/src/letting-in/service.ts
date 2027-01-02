// A service that says who somebody is, as Google does (OpenID Connect, with a code that this program changes for the answer itself). Of the answer
// one thing is used: the number that the service has for the person. A name, an address or a picture that comes with it is not read.
//
// What a service answers and which keys it signs with it says itself, at <site>/.well-known/openid-configuration. Both are held for as long as it says.

export type Service = { readonly name: string; readonly called: string; readonly site: string; readonly client: string; readonly secret: string; readonly says: Readonly<Record<string, string>> }
/** What the browser holds while somebody is at the service. No other site can make it come, so an answer that was not asked for here is refused.
 *  `had`: the name this browser had when it went, if whoever comes back as somebody new is to have it. `for`: a person who is signed in went, to show once
 *  more who they are, or to add this service to their ways; then `person` says who. Left out: to sign in. */
export type Asked = { readonly service: string; readonly state: string; readonly nonce: string; readonly verifier: string; readonly back: string; readonly until: number; readonly had?: string | undefined
  readonly for?: 'confirm' | 'add' | undefined; readonly person?: string | undefined }

const TAKES = 10_000, HOUR = 60 * 60 * 1000, MINUTE = 60 * 1000
const inText = (bytes: Uint8Array): string => bytes.toBase64({ alphabet: 'base64url', omitPadding: true })
const inBytes = (text: string): Uint8Array<ArrayBuffer> => Uint8Array.fromBase64(text, { alphabet: 'base64url' })
const signs = (text: string): Uint8Array<ArrayBuffer> => new TextEncoder().encode(text)
export const newSigns = (): string => inText(crypto.getRandomValues(new Uint8Array(32)))

/** Of the ways to sign that a key can be for, these two. The key says which it is, never the text that came. */
const WAYS = {
  RS256: { is: (key: Key) => key.kty === 'RSA', algorithm: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' } },
  ES256: { is: (key: Key) => key.kty === 'EC' && key.crv === 'P-256', algorithm: { name: 'ECDSA', namedCurve: 'P-256', hash: 'SHA-256' } },
} as const
/** A public key as a service tells it (JWK). Said here, for only some of the programs that read this file have the browser's types. */
type Key = Readonly<Partial<Record<'kid' | 'kty' | 'alg' | 'crv' | 'n' | 'e' | 'x' | 'y', string>>>
type Says = { readonly issuer: string; readonly authorization_endpoint: string; readonly token_endpoint: string; readonly jwks_uri: string }
type Named = { readonly [name: string]: unknown }

/** For how many milliseconds an answer may be held: as it says itself, at most a day. */
const holds = (back: Response): number => {
  const said = /max-age=(\d+)/.exec(back.headers.get('cache-control') ?? '')?.[1]
  return said === undefined ? HOUR : Math.min(Number(said) * 1000, 24 * HOUR)
}

export type Way = ReturnType<typeof wayTo>
export const wayTo = (service: Service, now: () => number = Date.now) => {
  const { site, client, secret } = service
  const read = async (address: string): Promise<{ readonly said: Named; readonly until: number; readonly at: number }> => {
    const back = await fetch(address, { signal: AbortSignal.timeout(TAKES), redirect: 'error' })
    if (!back.ok) throw new Error(`${address} answered ${back.status}`)
    return { said: await back.json() as Named, until: now() + holds(back), at: now() }
  }
  let its: { readonly said: Says; readonly until: number } | undefined, keys: Awaited<ReturnType<typeof read>> | undefined
  const says = async (): Promise<Says> => {
    if (its === undefined || its.until <= now()) {
      const { said, until } = await read(`${site}/.well-known/openid-configuration`)
      if (said.issuer !== site) throw new Error('the service names itself otherwise')
      for (const at of ['authorization_endpoint', 'token_endpoint', 'jwks_uri']) if (typeof said[at] !== 'string') throw new Error(`the service does not say its ${at}`)
      its = { said: said as unknown as Says, until }
    }
    return its.said
  }
  /** Where the key is not among those that are held, they are read anew: the service may have a new one. At most once a minute. */
  const keyOf = async (kid: unknown): Promise<Key> => {
    const { jwks_uri: at } = await says(), find = (): Key | undefined => ((keys?.said.keys ?? []) as readonly Key[]).find(key => key.kid === kid)
    if (keys === undefined || keys.until <= now()) keys = await read(at)
    if (find() === undefined && keys.at < now() - MINUTE) keys = await read(at)
    const key = find()
    if (typeof kid !== 'string' || key === undefined) throw new Error('it is signed with a key that the service does not have')
    return key
  }
  const checked = async (text: string): Promise<Named> => {
    const [head = '', body = '', signature = '', ...more] = text.split('.'), read = (part: string): Named => JSON.parse(new TextDecoder().decode(inBytes(part))) as Named
    if (more.length > 0 || signature === '') throw new Error('it is not signed')
    const { alg, kid } = read(head), key = await keyOf(kid), way = Object.entries(WAYS).find(([, { is }]) => is(key))
    if (way === undefined || way[0] !== alg || (key.alg !== undefined && key.alg !== alg)) throw new Error('it is signed in another way than its key is for')
    const { algorithm } = way[1], { kty = '', n = '', e = '', crv = '', x = '', y = '' } = key
    const isGood = await crypto.subtle.verify(algorithm, await crypto.subtle.importKey('jwk', kty === 'RSA' ? { kty, n, e } : { kty, crv, x, y }, algorithm, false, ['verify']), inBytes(signature), signs(`${head}.${body}`))
    if (!isGood) throw new Error('its signature is not that of the service')
    return read(body)
  }
  const returnTo = (here: string): string => `${here}/letting-in/back/${service.name}`

  return {
    service,
    /** Where the browser goes, and what it holds meanwhile. `here`: this site, as https://a.test. */
    goes: async (here: string, about: Pick<Asked, 'back' | 'until' | 'had' | 'for' | 'person'>): Promise<{ readonly to: string; readonly asked: Asked }> => {
      const [state, nonce, verifier] = [newSigns(), newSigns(), newSigns()] as const, to = new URL((await says()).authorization_endpoint)
      const said = {
        response_type: 'code', client_id: client, redirect_uri: returnTo(here), state, nonce, ...service.says,
        code_challenge_method: 'S256', code_challenge: inText(new Uint8Array(await crypto.subtle.digest('SHA-256', signs(verifier)))),
      }
      for (const [name, is] of Object.entries(said)) to.searchParams.set(name, is)
      return { to: to.href, asked: { service: service.name, state, nonce, verifier, ...about } }
    },
    /** The number that the service has for whoever came back. It fails, with why, where the service does not say it as it must. */
    cameBack: async (here: string, { nonce, verifier }: Pick<Asked, 'nonce' | 'verifier'>, code: string): Promise<string> => {
      const { issuer, token_endpoint: at } = await says(), back = await fetch(at, {
        method: 'POST', signal: AbortSignal.timeout(TAKES), redirect: 'error', headers: { accept: 'application/json' },
        body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: returnTo(here), client_id: client, client_secret: secret, code_verifier: verifier }),
      })
      const { id_token: text, error } = await back.json() as Named
      if (!back.ok || typeof text !== 'string') throw new Error(`it gave no answer to the code: ${back.status} ${typeof error === 'string' ? error.slice(0, 80) : ''}`)
      const { iss, aud, azp, exp, nonce: its, sub } = await checked(text)
      // Google also names itself without "https://".
      if (iss !== issuer && `https://${String(iss)}` !== issuer) throw new Error('the answer is of another service')
      if (Array.isArray(aud) ? !aud.includes(client) || azp !== client : aud !== client) throw new Error('the answer is for another site')
      if (typeof exp !== 'number' || exp * 1000 <= now() - MINUTE) throw new Error('the answer holds no longer')
      if (its !== nonce) throw new Error('the answer is to another question')
      if (typeof sub !== 'string' || sub === '' || sub.length > 255) throw new Error('the answer names nobody')
      return sub
    },
  }
}

/** The services that the environment names. One that is named by half is an error.
 *
 *    GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET                                 as Google gives them
 *    OPENID_SITE, OPENID_CALLED, OPENID_CLIENT_ID, OPENID_CLIENT_SECRET     another service of the same kind, and what it is called on the page */
export const servicesBy = (env: Readonly<Record<string, string | undefined>>): readonly Service[] => {
  const all = (...names: readonly string[]): readonly string[] | undefined => {
    const has = names.map(name => env[name] ?? ''), missing = names.filter((_, at) => has[at] === '')
    if (missing.length === names.length) return undefined
    if (missing.length > 0) throw new Error(`to sign in this is missing in the environment: ${missing.join(', ')}`)
    return has
  }
  const google = all('GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'), other = all('OPENID_SITE', 'OPENID_CALLED', 'OPENID_CLIENT_ID', 'OPENID_CLIENT_SECRET'), says = { scope: 'openid profile' }
  if (other !== undefined && !/^(https:\/\/|http:\/\/(127\.0\.0\.1|localhost)(:|$))/.test(other[0]!)) throw new Error('OPENID_SITE begins with https://')
  return [
    ...(google === undefined ? [] : [{ name: 'google', called: 'Google', site: 'https://accounts.google.com', client: google[0]!, secret: google[1]!, says: { ...says, prompt: 'select_account' } }]),
    ...(other === undefined ? [] : [{ name: 'other', called: other[1]!, site: other[0]!, client: other[2]!, secret: other[3]!, says }]),
  ]
}
