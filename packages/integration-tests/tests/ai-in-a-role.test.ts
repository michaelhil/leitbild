// Two persons and an AI on the ferry, with the real server of the sessions, the real assistant and a model that follows a script: the
// AI is asked into the bridge, sleeps until it is spoken to, answers on the net, steers when it is told to, and is sent out.
import { join } from 'node:path'
import { expect, test } from 'bun:test'
import { type Answer, type Proven, checkingKey, makeProof, whoIs } from '../../scenario/src/index.ts'
import { type LetIn, createAIs } from '../../../apps/agents/src/in-a-role/all.ts'
import { createAsking, lettingInAt } from '../../../apps/agents/src/in-a-role/asking.ts'
import { LIMITS } from '../../../apps/agents/src/in-a-role/limits.ts'
import { assistantMind } from '../../../apps/agents/src/in-a-role/mind.ts'
import { wayTo } from '../../../apps/agents/src/in-a-role/way.ts'
import { writtenIn } from '../../../apps/agents/src/in-a-role/written-down.ts'
import type { ChatRequest, LLMProvider } from '../../../apps/agents/src/core/types/llm.ts'
import { createLettingIn } from '../../../apps/leitbild/src/letting-in/letting-in.ts'
import { createWhoComes } from '../../../apps/leitbild/src/letting-in/visitor.ts'
import { spoken } from '../../../apps/world/src/engines/net/spoken.ts'
import { checkingText, one, proofOf, REAL, start, temporary, two } from '../../../apps/world/src/session-server/test/room.ts'

const until = async (is: () => boolean | Promise<boolean>): Promise<void> => { while (!(await is())) await Bun.sleep(2) }

test('an AI in the bridge sleeps until it is spoken to, answers, steers when told, and is sent out', async () => {
  const place = await temporary(), running = await start(place.folder, {}, REAL), messages = `http://${running.at}`
  try {
    const { session } = await running.send(one, { do: 'start', scenario: 'horten-moss-ferry' }) as unknown as { readonly session: string }
    const request = (who: Proven, component: string, action: string, more: object = {}): Promise<Answer> => running.send(who, { do: 'request', session, component, action, ...more })
    const done = async (answer: Promise<Answer>): Promise<void> => { expect(await answer).toMatchObject({ done: true }) }
    await done(request(one, '/desk', 'take'))
    await done(request(one, '/', 'take in', { from: '/desk', with: { name: 'shore', of: 'people/desk', parameters: { label: 'Shore' }, role: { sees: ['ferry'], requests: ['ferry/radio'], changes: [] } } }))
    await done(request(one, '/ferry', 'take in', { from: '/desk', with: { name: 'radio', of: 'talk/net', parameters: { label: 'Radio' }, connected: ['bridge', '../shore'] } }))
    await done(request(two, '/shore', 'take'))
    // Four minutes on: the ferry is out on open water.
    await done(request(one, '/', 'set', { from: '/desk', with: { session: { speed: 60 } } }))
    await running.pass(8)
    await done(request(one, '/', 'set', { from: '/desk', with: { session: { speed: 1 } } }))

    // The script: what it does goes by what it was last given.
    let calls = 0
    const llm: LLMProvider = {
      models: async () => ['scripted'],
      chat: async ({ messages: all }: ChatRequest) => {
        calls += 1
        const last = all.at(-1)!, given = String(last.content), took = { generationMs: 1, tokensUsed: { prompt: 1, completion: 1 } }
        /** Real seconds pass until it is so, and at most a minute of them. */
    const passUntil = async (is: () => Promise<boolean>): Promise<void> => { for (let i = 0; i < 60 && !(await is()); i += 1) await pass(1); await pass(1) }
    const says = (words: string) => ({ content: '', ...took, toolCalls: [{ id: `c${calls}`, function: { name: 'request', arguments: { session, from: '/ferry/bridge', component: '/ferry/radio', action: 'say', with: { words } } } }] })
        if (last.role === 'tool') {
          const answer = JSON.parse(given) as Answer & { readonly told?: string }
          return answer.done && !answer.told?.startsWith('Said on') ? says('Steering 90') : { content: answer.done ? 'I answered.' : `It was refused: ${answer.why}`, ...took }
        }
        if (given.includes('Who has the bridge?')) return says('Ada has the bridge')
        if (given.includes('Steer 90')) return { content: '', ...took, toolCalls: [{ id: `c${calls}`, function: { name: 'request', arguments: { session, from: '/ferry/bridge', component: '/ferry', action: 'steer', with: { course: 90, speed: 6 } } } }] }
        return { content: 'Nothing for me.', ...took }
      },
    }
    // Real time is a number the test moves, for the session and for whoever runs the AI.
    let now = 0, waits: { readonly at: number; readonly does: () => void }[] = []
    const ais = createAIs({
      clock: { now: () => now, after: (seconds, does) => { const wait = { at: now + seconds, does }; waits.push(wait); return () => { waits = waits.filter(other => other !== wait) } } },
      limits: LIMITS, makeMind: assistantMind(llm, 'scripted'), written: await writtenIn(join(place.folder, 'ais.json')), tell: () => undefined,
    })
    const pass = async (seconds: number): Promise<void> => {
      for (let passed = 0; passed < seconds; passed += 1) {
        now += 1
        await running.pass(1)
        for (const wait of waits.filter(({ at }) => at <= now)) { waits = waits.filter(other => other !== wait); wait.does() }
        await ais.tick()
        // Until every AI here has done its turn, and its looks have told what they had to tell.
        await until(async () => (await ais.of({ name: 'one', way: wayTo(messages, '') })).every(({ is }) => is !== 'thinking'))
        await Bun.sleep(5)
      }
    }
    const key = await checkingKey(await checkingText), raw = async (who: Proven): Promise<string> => (await proofOf(who, Date.now() + 3_600_000)).replace('Bearer ', '')
    const letIn = async (name: string): Promise<LetIn> => { const who = { name: `${name} for one`, sort: 'ai', for: 'one' } as const; return { who, way: wayTo(messages, await raw(who)), until: 86_400 } }
    const asking = createAsking({ ais, whoIs: come => whoIs(come, key, Date.now()), letIn, wayOf: proof => wayTo(messages, proof) })
    const asks = async (method: string, sent: object): Promise<unknown> => (await asking(new Request('http://here/ais', { method, headers: { authorization: `Bearer ${await raw(one)}` }, body: JSON.stringify(sent) })))!.json()
    const takenBy = async (): Promise<unknown> => ((await running.send(one, { do: 'look', session, from: '/desk', component: '/ferry/bridge' })) as any).seen.role['taken by'] ?? []
    const heard = async (): Promise<readonly string[]> => { const answer = await running.send(two, { do: 'look', session, from: '/shore', component: '/ferry/radio' }); return spoken((answer as any).written ?? [], '/ferry/radio').map(({ by, words }) => `${by}: ${words}`) }
    /** Real seconds pass until it is so, and at most a minute of them. */
    const passUntil = async (is: () => Promise<boolean>): Promise<void> => { for (let i = 0; i < 60 && !(await is()); i += 1) await pass(1); await pass(1) }
    const says = (words: string): Promise<void> => done(request(two, '/ferry/radio', 'say', { from: '/shore', with: { words } }))

    expect(await asks('POST', { session, role: '/ferry/bridge', name: 'ada' })).toMatchObject({ done: true, ai: { name: 'ada for one', role: '/ferry/bridge', is: 'listening' } })
    expect(await takenBy()).toEqual(['ai ada for one'])
    // A minute at rest, and the ferry moves all the while: its model is asked nothing, and its role is not let go.
    await pass(60)
    expect([calls, await takenBy()]).toEqual([0, ['ai ada for one']])

    await says('Who has the bridge?')
    await passUntil(async () => (await heard()).at(-1)!.endsWith('Ada has the bridge'))
    expect((await heard()).slice(-2)).toEqual(['Shore: Who has the bridge?', expect.stringMatching(/: Ada has the bridge$/)])
    const answered = calls
    expect(answered).toBe(2)

    await says('Steer 90 please')
    await passUntil(async () => (await heard()).at(-1)!.endsWith('Steering 90'))
    expect((await heard()).at(-1)).toEndWith(': Steering 90')
    const desk = await running.send(one, { do: 'look', session, from: '/desk', since: 0 }) as { readonly written?: readonly any[] }
    expect(desk.written?.findLast(line => line.action === 'steer')).toMatchObject({ component: '/ferry', by: 'ai ada for one', from: '/ferry/bridge', with: { course: 90, speed: 6 }, answer: { done: true } })
    expect(calls).toBe(answered + 3)

    expect(await asks('DELETE', { session, name: 'ada for one' })).toMatchObject({ done: true, ai: { is: 'out', turns: 2 } })
    expect(await takenBy()).toEqual([])
    await says('Who has the bridge?')
    await pass(3)
    expect(calls).toBe(answered + 3)
    await done(request(two, '/ferry/bridge', 'take'))
    await ais.stop()
  } finally { await running.close(); await place.clean() }
}, 60_000)

test('the Host lets the AI in for the person who asks, and nobody else', async () => {
  const pair = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']) as CryptoKeyPair, letsIn = createLettingIn({ signing: pair.privateKey, who: createWhoComes({ checking: pair.publicKey }) })
  const host = Bun.serve({ port: 0, hostname: '127.0.0.1', fetch: async come => await letsIn(come) ?? new Response(null, { status: 404 }) })
  try {
    const letIn = lettingInAt(`http://127.0.0.1:${host.port}/letting-in/ai`, 'http://127.0.0.1:1/messages', () => 0)
    const come = await letIn('ada', await makeProof(one, Date.now() + 60_000, pair.privateKey)) as LetIn
    expect(come.who).toEqual({ name: 'ada for one', sort: 'ai', for: 'one' })
    expect(come.until).toBeGreaterThan(3600)
    expect(await letIn('ada', 'made up')).toMatchObject({ done: false, because: 'agent' })
  } finally { await host.stop(true) }
})
