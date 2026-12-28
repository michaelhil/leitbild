// How a page is let in, at the server's own address and in frames, with answers as the Host gives them; and how its proof is renewed.
import { expect, test } from 'bun:test'
import type { Answer } from '@leitbild/scenario'
import { type GivenProof, type PageLetIn, type Transport, type WindowLetIn, askingWith, letIn, pageIn, renewing } from '../src/index.ts'

const HERE = 'https://here.test', DAY = 86_400_000
type Asked = { readonly body: string | undefined; readonly proof: string | null }
/** The Host, as far as letting in goes: a name for whoever has none, a new proof each time, no proof for who sent no body. */
const host = (more: { readonly cookie?: 'refused' } = {}) => {
  const asked: Asked[] = []
  let names = 0, proofs = 0
  const ask = async (_address: string, how: RequestInit = {}): Promise<Response> => {
    const proof = new Headers(how.headers).get('authorization'), body = how.body as string | undefined
    asked.push({ body, proof })
    await Bun.sleep(1)
    if (body === undefined) return more.cookie === 'refused' ? Response.json({ done: false, because: 'agent', why: 'The page is of another site.', instead: 'Hold the proof.' }, { status: 403 }) : Response.json({ done: true, name: 'visitor cookie', sort: 'person', until: 1 })
    expect(JSON.parse(body)).toEqual({ proof: 'in the answer' })
    const has = /^Bearer (\d+) /.exec(proof ?? '')?.[1]
    return Response.json({ done: true, name: `visitor ${has ?? (names += 1)}`, sort: 'person', until: Date.now() + DAY, proof: `${has ?? names} ${proofs += 1}` })
  }
  return { ask, asked }
}
type Kept = { proof?: string; later: { readonly seconds: number; readonly does: () => void }[]; anew: number }
const page = (more: Partial<PageLetIn> = {}): PageLetIn & { readonly held: Kept } => {
  const held: Kept = { later: [], anew: 0 }
  let last: Promise<unknown> = Promise.resolve()
  return {
    held, isFramedElsewhere: true, address: `${HERE}/views/map/`, around: 'https://other.test', askAround: async () => undefined, kept: () => held.proof, keep: proof => { held.proof = proof },
    inTurn: does => { const next = last.then(does); last = next; return next }, later: (seconds, does) => { held.later.push({ seconds, does }) }, beginAnew: () => { held.anew += 1 }, ...more,
  }
}
const settle = () => Bun.sleep(5)

test('at the address of the server the cookie does it, and the page holds nothing', async () => {
  const { ask, asked } = host(), one = page({ isFramedElsewhere: false, around: undefined })
  expect(await letIn('/letting-in', one, ask)).toEqual({ done: true, name: 'visitor cookie' })
  expect([asked, one.held]).toEqual([[{ body: undefined, proof: null }], { later: [], anew: 0 }])
})
test('in a frame of another site the page holds the proof, and comes again under the same name', async () => {
  const { ask, asked } = host(), one = page(), first = await letIn('/letting-in', one, ask), again = await letIn('/letting-in', one, ask)
  expect([first, again]).toMatchObject([{ name: 'visitor 1' }, { name: 'visitor 1' }])
  expect(asked.map(({ proof }) => proof)).toEqual([null, 'Bearer 1 1'])
  expect([one.held.proof, again.done && again.held?.proof()]).toEqual(['1 2', '1 2'])
})
test('forty frames that open together are one visitor', async () => {
  const { ask } = host(), one = page(), all = await Promise.all(Array.from({ length: 40 }, () => letIn('/letting-in', one, ask)))
  expect(new Set(all.map(each => each.done && each.name))).toEqual(new Set(['visitor 1']))
})
test('a page whose cookie is refused for where it stands holds the proof too, as one of another site does; one that nobody lets in is told so', async () => {
  expect(await letIn('/letting-in', page({ isFramedElsewhere: false }), host({ cookie: 'refused' }).ask)).toMatchObject({ done: true, name: 'visitor 1', held: {} })
  const { ask, asked } = host()
  expect(await letIn(`${HERE}/letting-in`, page({ isFramedElsewhere: false, address: 'https://other.test/a', around: undefined }), ask)).toMatchObject({ name: 'visitor 1' })
  expect(asked).toHaveLength(1)
  const one = page()
  one.held.proof = '7 1'
  for (const ask of [async () => { throw new Error('away') }, async () => new Response('<html>', { status: 502 }), async () => Response.json({ done: true, name: 'visitor 9' })]) expect(await letIn('/letting-in', one, ask)).toMatchObject({ done: false, because: 'server' })
  // What was kept is not lost by that.
  expect(one.held.proof).toBe('7 1')
})
test('a proof is renewed before it ends, again later where nobody answers, and under another name the page begins anew', async () => {
  const { ask } = host(), one = page()
  let away = false, sent: RequestInit | undefined
  const its = await letIn('/letting-in', one, async (address, how) => { if (away) throw new Error('away'); return ask(address, sent ?? how) })
  if (!its.done || its.held === undefined) throw new Error('it holds none')
  expect(one.held.later[0]!.seconds).toBeWithin(17 * 3600, 18 * 3600 + 1)
  one.held.later[0]!.does(); await settle()
  expect([its.held.proof(), one.held.proof, one.held.later.length, one.held.anew]).toEqual(['1 2', '1 2', 2, 0])
  away = true, one.held.later[1]!.does(); await settle()
  expect([its.held.proof(), one.held.later[2]!.seconds]).toEqual(['1 2', 300])
  // The old one is too old: the server lets in whoever sends it as somebody new.
  away = false, sent = { method: 'POST', body: JSON.stringify({ proof: 'in the answer' }) }, one.held.later[2]!.does(); await settle()
  expect([its.held.proof(), one.held.anew]).toEqual(['2 3', 1])
})
test('in a frame of a page of the server that page gives the proof of its own person, which is not kept; where it gives none, the page comes by itself', async () => {
  const { ask, asked } = host(), sites: string[] = []
  let n = 0
  const one = page({ address: 'https://other.test/a', around: HERE, askAround: async site => { sites.push(site); return { proof: `of ada ${n += 1}`, name: 'ada', until: Date.now() + DAY } } })
  const its = await letIn(`${HERE}/letting-in`, one, ask)
  expect([its, its.done && its.held?.proof(), its.done && await its.held?.renew(), its.done && its.held?.proof()]).toMatchObject([{ name: 'ada' }, 'of ada 1', true, 'of ada 2'])
  expect([sites, asked, one.held.proof]).toEqual([[HERE, HERE], [], undefined])
  expect(await letIn(`${HERE}/letting-in`, page({ address: 'https://other.test/a', around: HERE }), ask)).toMatchObject({ name: 'visitor 1' })
})
test('a message refused because of the proof is sent once more with a new one, and a look is opened once more', async () => {
  const refused: Answer = { done: false, because: 'agent', why: 'The proof has run out.', instead: 'Be let in.' }, done: Answer = { done: true, told: 'Done.' }
  let proof = 'old', can = true, opens = 0, closed = 0
  const held = { proof: () => proof, renew: async () => { if (can) proof = 'new'; return can } }
  const answer = (): Answer => (proof === 'new' ? done : refused)
  const over: Transport = { send: async () => answer(), open: (_message, told) => { opens += 1; queueMicrotask(() => told(answer())); return { send: () => undefined, close: () => { closed += 1 } } } }
  const way = renewing(over, held), look = { do: 'look', session: 's', from: '/desk', component: '/', open: true } as const, told: Answer[] = []
  expect(await way.send({ do: 'look' })).toEqual(done)
  proof = 'old', way.open(look, each => told.push(each), () => undefined); await settle()
  expect([told, opens, closed]).toEqual([[done], 2, 1])
  proof = 'old', can = false
  expect(await way.send({ do: 'look' })).toEqual(refused)
  way.open(look, each => told.push(each), () => undefined); await settle()
  expect(told).toEqual([done, refused])
  expect(renewing(over, undefined)).toBe(over)
})
test('where a page stands is read from its window, and a browser that keeps nothing does not stop it', async () => {
  const kept = new Map<string, string>(), storage = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, text: string) => { kept.set(key, text) } }
  type Hears = Parameters<WindowLetIn['addEventListener']>[1]
  const posted: unknown[][] = [], hears = new Set<Hears>()
  const window = (parent?: object, referrer = ''): WindowLetIn => {
    const its = { location: { origin: HERE, href: `${HERE}/a`, reload: () => undefined }, document: { referrer }, localStorage: storage, navigator: {}, parent: undefined as unknown,
      addEventListener: (_: string, hear: Hears) => { hears.add(hear) }, removeEventListener: (_: string, hear: Hears) => { hears.delete(hear) }, setTimeout: () => undefined }
    its.parent = parent ?? its
    return its
  }
  const other = { get location(): never { throw new Error('of another site') }, postMessage: (...said: unknown[]) => { posted.push(said) } }, between = { location: { origin: HERE }, parent: other }
  expect([window(), window(window()), window(other), window(between)].map(each => pageIn(each).isFramedElsewhere)).toEqual([false, false, true, true])
  expect([window(), window(other), window(other, 'https://other.test/room?a=1')].map(each => pageIn(each).around)).toEqual([undefined, undefined, 'https://other.test'])
  const its = pageIn(window(other)), given: GivenProof = { proof: 'p', name: 'ada', until: 5 }
  its.keep('a proof')
  expect([its.kept(), await its.inTurn(async () => 3)]).toEqual(['a proof', 3])
  // Only the page around it, and only while that is of the site it was asked at.
  const asks = its.askAround('https://other.test'), hear = [...hears][0]!
  hear({ source: {}, origin: 'https://other.test', data: { ...given, name: 'eve' } }), hear({ source: other, origin: 'https://evil.test', data: { ...given, name: 'eve' } }), hear({ source: other, origin: 'https://other.test', data: 'no' })
  hear({ source: other, origin: 'https://other.test', data: given })
  expect([await asks, posted, hears.size]).toEqual([given, [[{ asks: 'proof' }, 'https://other.test']], 0])
  const none = pageIn(Object.defineProperty(window(other), 'localStorage', { get: () => { throw new Error('nothing is kept') } }))
  none.keep('a proof')
  expect(none.kept()).toBeUndefined()
})
test('what is asked beside the messages goes with the proof the page holds, renewed where it is refused, and as it is with none', async () => {
  const seen: (string | null)[] = []
  let proof = 'old'
  const ask = async (_address: string, how: RequestInit = {}) => { const said = new Headers(how.headers).get('authorization'); seen.push(said, new Headers(how.headers).get('content-type')); return new Response('', { status: said === 'Bearer old' ? 401 : 200 }) }
  const back = await askingWith({ proof: () => proof, renew: async () => { proof = 'new'; return true } }, ask)('/ais', { method: 'POST', headers: { 'content-type': 'application/json' } })
  await askingWith(undefined, ask)('/ais')
  expect([back.status, seen]).toEqual([200, ['Bearer old', 'application/json', 'Bearer new', 'application/json', null, null]])
})
