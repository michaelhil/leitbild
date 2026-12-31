// A small service that says who somebody is, for tests and to try signing in on one machine without any service outside. It asks for no password:
// whoever comes is `is`, or on a page chooses who they are.
//
//   bun apps/leitbild/src/letting-in/small-service.ts --port 4590

import { parseArgs } from 'node:util'

type Named = { readonly [name: string]: unknown }
const inText = (bytes: Uint8Array): string => bytes.toBase64({ alphabet: 'base64url', omitPadding: true }), part = (said: Named): string => inText(new TextEncoder().encode(JSON.stringify(said)))
const RS = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }
export const newKey = async (kid: string): Promise<{ readonly kid: string; readonly pair: CryptoKeyPair; readonly told: Named }> => {
  const pair = await crypto.subtle.generateKey(RS, true, ['sign', 'verify']) as CryptoKeyPair, { kty, n, e } = await crypto.subtle.exportKey('jwk', pair.publicKey)
  return { kid, pair, told: { kty, n, e, kid, alg: 'RS256', use: 'sig' } }
}

/** What a test changes: who comes, and what is wrong with the answer. */
export type Changes = { is?: string; says?: Named; head?: Named; signedBy?: Awaited<ReturnType<typeof newKey>>; bare?: boolean; issuer?: string }
export const smallService = async (port = 0, asks = false) => {
  const key = await newKey('first'), keys = [key], codes = new Map<string, { readonly sub: string; readonly sent: URLSearchParams }>(), changes: Changes = {}, read: string[] = []
  const CLIENT = 'a-site', SECRET = 'a-secret'
  const server = Bun.serve({ hostname: '127.0.0.1', port, fetch: async request => {
    const { pathname, searchParams: sent, origin } = new URL(request.url)
    read.push(pathname)
    if (pathname === '/.well-known/openid-configuration') return Response.json({ issuer: changes.issuer ?? origin, authorization_endpoint: `${origin}/go`, token_endpoint: `${origin}/token`, jwks_uri: `${origin}/keys` })
    if (pathname === '/keys') return Response.json({ keys: keys.map(({ told }) => told) }, { headers: { 'cache-control': 'public, max-age=600' } })
    if (pathname === '/go') {
      const as = sent.get('as') ?? changes.is ?? (asks ? null : 'one')
      if (as === null) return new Response(`<!doctype html><meta charset="utf-8"><title>A small service</title><h1>Who are you?</h1>${['kari', 'ola', 'ada'].map(name => `<p><a href="?${new URLSearchParams([...sent, ['as', name]])}">${name}</a></p>`).join('')}`, { headers: { 'content-type': 'text/html' } })
      const back = new URL(sent.get('redirect_uri')!), code = crypto.randomUUID()
      codes.set(code, { sub: as, sent })
      back.searchParams.set('code', code), back.searchParams.set('state', sent.get('state')!)
      return Response.redirect(back.href, 302)
    }
    if (pathname !== '/token') return new Response(null, { status: 404 })
    const form = new URLSearchParams(await request.text()), its = codes.get(form.get('code') ?? '')
    codes.delete(form.get('code') ?? '')
    const challenge = inText(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(form.get('code_verifier') ?? ''))))
    if (its === undefined || form.get('client_id') !== CLIENT || form.get('client_secret') !== SECRET || form.get('redirect_uri') !== its.sent.get('redirect_uri') || challenge !== its.sent.get('code_challenge')) return Response.json({ error: 'invalid_grant' }, { status: 400 })
    const now = Math.floor(Date.now() / 1000), by = changes.signedBy ?? key
    const text = `${part({ alg: 'RS256', kid: by.kid, ...changes.head })}.${part({ iss: origin, aud: CLIENT, exp: now + 600, iat: now, nonce: its.sent.get('nonce'), sub: its.sub, name: 'A Name That Is Not Read', ...changes.says })}`
    return Response.json({ id_token: changes.bare ? `${text}.` : `${text}.${inText(new Uint8Array(await crypto.subtle.sign(RS.name, by.pair.privateKey, new TextEncoder().encode(text))))}` })
  } })
  const site = `http://127.0.0.1:${server.port}`
  return {
    site, changes, keys, read, env: { OPENID_SITE: site, OPENID_CALLED: 'A small service', OPENID_CLIENT_ID: CLIENT, OPENID_CLIENT_SECRET: SECRET },
    stop: (): Promise<void> => server.stop(true),
  }
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { port: { type: 'string' } } }), { env } = await smallService(Number(values.port ?? 4590), true)
  console.log(Object.entries(env).map(([name, is]) => `${name}=${is}`).join('\n'))
}
