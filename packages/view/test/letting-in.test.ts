// How a page is let in, at the server's own address and in a frame of another site, with an answer as the Host gives it.
import { expect, test } from 'bun:test'
import { type PageLetIn, type WindowLetIn, askingWith, letIn, pageIn } from '../src/index.ts'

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
    return Response.json({ done: true, name: `visitor ${has ?? (names += 1)}`, sort: 'person', until: 1, proof: `${has ?? names} ${proofs += 1}` })
  }
  return { ask, asked }
}
const page = (isFramedElsewhere: boolean, held: { proof?: string } = {}): PageLetIn => {
  let last: Promise<unknown> = Promise.resolve()
  return { isFramedElsewhere, kept: () => held.proof, keep: proof => { held.proof = proof }, inTurn: does => { const next = last.then(does); last = next; return next } }
}

test('at the address of the server the cookie does it, and the page holds nothing', async () => {
  const { ask, asked } = host(), held = {}
  expect(await letIn('/letting-in', page(false, held), ask)).toEqual({ done: true, name: 'visitor cookie' })
  expect([asked, held]).toEqual([[{ body: undefined, proof: null }], {}])
})
test('in a frame of another site the page holds the proof, and comes again under the same name', async () => {
  const { ask, asked } = host(), held: { proof?: string } = {}
  const first = await letIn('/letting-in', page(true, held), ask), again = await letIn('/letting-in', page(true, held), ask)
  expect([first, again]).toMatchObject([{ name: 'visitor 1' }, { name: 'visitor 1' }])
  expect(asked.map(({ proof }) => proof)).toEqual([null, 'Bearer 1 1'])
  expect([held.proof, again.done && again.proof?.()]).toEqual(['1 2', '1 2'])
})
test('forty frames that open together are one visitor', async () => {
  const { ask } = host(), one = page(true)
  const all = await Promise.all(Array.from({ length: 40 }, () => letIn('/letting-in', one, ask)))
  expect(new Set(all.map(each => each.done && each.name))).toEqual(new Set(['visitor 1']))
})
test('a page whose cookie is refused for where it stands holds the proof too; one that nobody lets in is told so', async () => {
  expect(await letIn('/letting-in', page(false), host({ cookie: 'refused' }).ask)).toMatchObject({ done: true, name: 'visitor 1', proof: expect.any(Function) })
  const held = { proof: '7 1' }
  for (const ask of [async () => { throw new Error('away') }, async () => new Response('<html>', { status: 502 }), async () => Response.json({ done: true, name: 'visitor 9' })]) expect(await letIn('/letting-in', page(true, held), ask)).toMatchObject({ done: false, because: 'server' })
  // What was kept is not lost by that.
  expect(held.proof).toBe('7 1')
})
test('where a page stands is read from its window, and a browser that keeps nothing does not stop it', async () => {
  const kept = new Map<string, string>(), storage = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, text: string) => { kept.set(key, text) } }
  const window = (parent?: object): WindowLetIn => { const its = { location: { origin: 'https://here.test' }, localStorage: storage, navigator: {}, parent: undefined as unknown }; its.parent = parent ?? its; return its }
  const other = { get location(): never { throw new Error('of another site') } }, between = { location: { origin: 'https://here.test' }, parent: other }
  expect([window(), window(window()), window(other), window(between)].map(each => pageIn(each).isFramedElsewhere)).toEqual([false, false, true, true])
  const its = pageIn(window(other))
  its.keep('a proof')
  expect([its.kept(), await its.inTurn(async () => 3)]).toEqual(['a proof', 3])
  const none = pageIn({ ...window(other), get localStorage(): never { throw new Error('nothing is kept') } } as WindowLetIn)
  none.keep('a proof')
  expect(none.kept()).toBeUndefined()
})
test('what is asked beside the messages goes with the proof the page holds, and as it is with none', async () => {
  const seen: (string | null)[] = [], ask = async (_address: string, how: RequestInit = {}) => { seen.push(new Headers(how.headers).get('authorization'), new Headers(how.headers).get('content-type')); return new Response('') }
  await askingWith(() => 'mine', ask)('/ais', { method: 'POST', headers: { 'content-type': 'application/json' } })
  await askingWith(undefined, ask)('/ais')
  expect(seen).toEqual(['Bearer mine', 'application/json', null, null])
})
