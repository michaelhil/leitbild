// What the trial runs on, all of it on this computer and only on 127.0.0.1: the real server of the sessions as a program of its own, the
// Host's letting in and its way to the assistant, and the assistant's conversations as the app makes them. A person comes in as a
// browser does, takes the two roles for persons, and asks. The keys are made for this one run, and what is kept lies in a folder that
// is removed afterwards. The program of the sessions is given no key of a model, nor anything else from the environment.
//
// What this stands on of the parts built beside it, all in this file and in `truth.ts` (STUDIES):
//   - a session has one component of the definition `people/assistant`; the app finds it, takes it and leaves it by itself
//   - POST /conversations {"words", "session", "name"?}: a conversation begun with a session goes on only with it
//   - what the grid tries out is requested of its component `studies`; those requests stand under `requested` of what was said
//   - a card for a yes is put in the session's `proposals`, beside the exercise; it changes nothing there, and stands in a list by its number
//   - what a turn costs is told to `cost`; the trial keeps nothing of it, for it counts by itself

import { type ChildProcess, spawn } from 'node:child_process'
import { mkdir, mkdtemp, open, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { conversationsBy } from '../../apps/agents/src/conversation/switched-on.ts'
import type { Said, Told as Conversation } from '../../apps/agents/src/conversation/form.ts'
import { wayTo } from '../../apps/agents/src/in-a-role/way.ts'
import { createLettingIn } from '../../apps/leitbild/src/letting-in/letting-in.ts'
import { makeKeys } from '../../apps/leitbild/src/letting-in/make-keys.ts'
import { MESSAGES, createPassOn } from '../../apps/leitbild/src/letting-in/pass-on.ts'
import { CONVERSATIONS, createPassToApp } from '../../apps/leitbild/src/letting-in/pass-to-app.ts'
import { createWhoComes } from '../../apps/leitbild/src/letting-in/visitor.ts'
import { type Refused, proofKeys, timeInWords } from '../../packages/scenario/src/index.ts'
import type { Asks, Card, Part, Requested, Told, Written } from './form.ts'
import type { Run, State } from './states.ts'
import { CARDS, EXERCISE, STUDIES } from './truth.ts'

const HERE = '127.0.0.1', repository = resolve(import.meta.dir, '../..')
const DESK = '/desk', LEADS = '/instructor', SPEED = '/moments/speed', ASSISTANT = 'people/assistant'
/** Files the assistant can read in the source and that say what happens in a session, and when. */
export const saysWhatComes = (path: string): boolean => path.startsWith('apps/world/src/scenarios/')
export type Deployment = Parameters<typeof conversationsBy>[1]['deployment']
export type Answered = { readonly said: Said; readonly conversation: string; readonly seconds: number }

/** What a program needs on Windows to reach the network and to write what it writes for a moment. No key is among them. */
const ofTheSystem = (): Record<string, string> => Object.fromEntries(['SystemRoot', 'TEMP', 'TMP', 'USERPROFILE', 'HOME'].flatMap(name => { const value = process.env[name]; return value === undefined ? [] : [[name, value]] }))

const sleep = (ms: number, until: AbortSignal): Promise<void> => new Promise((done, fails) => {
  const ends = (): void => { clearTimeout(waits); fails(until.reason) }
  const waits = setTimeout(() => { until.removeEventListener('abort', ends); done() }, ms)
  if (until.aborted) ends()
  else until.addEventListener('abort', ends, { once: true })
})

/** `until`: what ends all waiting, with the reason. */
export const startStack = async ({ deployment, until, tell }: { readonly deployment: Deployment; readonly until: AbortSignal; readonly tell: (words: string) => void }) => {
  const folder = await mkdtemp(join(tmpdir(), 'assistant-trial-')), ends: (() => unknown)[] = []
  const stop = async (): Promise<void> => {
    for (const one of ends.splice(0).reverse()) await one()
    // On Windows a program that has just ended may still hold its files for a moment.
    await rm(folder, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }).catch(() => tell(`${folder} could not be removed: remove it by hand`))
  }
  try {
    const text = await makeKeys(), keys = await proofKeys(text.signing)
    for (const name of ['sessions', 'agents', 'maps']) await mkdir(join(folder, name))

    const log = join(folder, 'sessions.log'), written = await open(log, 'w')
    ends.push(() => written.close())
    const child: ChildProcess = spawn(process.execPath, ['--no-env-file', 'run', 'src/session-server/main.ts', '--data', join(folder, 'sessions'), '--host', HERE, '--port', '0'], {
      cwd: join(repository, 'apps/world'), stdio: ['ignore', written.fd, written.fd],
      env: { PATH: process.env.PATH ?? '', ...ofTheSystem(), NODE_ENV: 'production', LETTING_IN_CHECKING_KEY: text.checking, LEITBILD_MAP_ROOT: join(folder, 'maps') },
    })
    const broke: { why?: Error } = {}
    child.once('error', x => { broke.why = x })
    const isOver = (): boolean => broke.why !== undefined || child.exitCode !== null || child.signalCode !== null
    ends.push(async () => {
      if (isOver()) return
      const over = new Promise<void>(done => child.once('exit', () => done())), hard = setTimeout(() => child.kill('SIGKILL'), 8_000)
      child.kill('SIGTERM')
      await over
      clearTimeout(hard)
    })
    let messages: string | undefined
    for (const late = Date.now() + 90_000; messages === undefined; await sleep(200, until)) {
      messages = /sessions at (http:\/\/127\.0\.0\.1:\d+\/messages)/.exec(await readFile(log, 'utf8'))?.[1]
      if (messages === undefined && (isOver() || Date.now() > late)) throw new Error(`the server of the sessions did not start: ${broke.why?.message ?? (await readFile(log, 'utf8')).slice(-2000)}`)
    }

    // The Host, as much of it as a person needs who asks: it lets in, and it passes what is asked of the assistant on, with a proof.
    const given = { who: createWhoComes({ checking: keys.checking }), signing: keys.signing }, lettingIn = createLettingIn(given), passOn = createPassOn({ ...given, to: messages })
    let pass: ReturnType<typeof createPassToApp> | undefined
    const host = Bun.serve({
      hostname: HERE, port: 0, idleTimeout: 120, websocket: passOn.websocket,
      fetch: async (request, server) => {
        const { pathname } = new URL(request.url)
        // The assistant reaches the sessions through the Host, as on the site.
        if (pathname === MESSAGES) return passOn.answers(request, server)
        return pathname === CONVERSATIONS && pass !== undefined ? pass(request, server) : await lettingIn(request) ?? new Response('Not found', { status: 404 })
      },
    })
    ends.push(() => host.stop(true))
    const conversations = await conversationsBy(
      // A total of the program for everybody, which a trial of 50 questions in an hour is not to meet.
      { LETTING_IN_CHECKING_KEY: text.checking, SESSION_SERVER: new URL(messages).origin, ASK_THE_ASSISTANT: 'yes', ASSISTANT_TURNS_AN_HOUR: '1000' },
      { host: host.url.href, home: join(folder, 'agents'), deployment, cost: async () => undefined },
    )
    if (conversations === undefined) throw new Error('the conversations are not switched on')
    const app = Bun.serve({ hostname: HERE, port: 0, idleTimeout: 120, fetch: async request => await conversations.answers(request) ?? new Response('Not found', { status: 404 }) })
    ends.push(() => app.stop(true), () => conversations.stop())
    pass = createPassToApp({ to: app.url.href, at: CONVERSATIONS, ...given })

    // A person comes, as a browser does: their name and proof are in a cookie.
    const came = await fetch(new URL('/letting-in', host.url), { method: 'POST' }), cookie = came.headers.get('set-cookie')?.split(';')[0]
    if (!came.ok || cookie === undefined) throw new Error('the Host let nobody in')
    const way = wayTo(messages, cookie.slice(cookie.indexOf('=') + 1))
    const send = async (message: object): Promise<Told> => await way.send(message, until) as unknown as Told
    const done = async (what: string, answer: Promise<Told>): Promise<Told> => { const told = await answer; if (!told.done) throw new Error(`${what}: ${told.why}`); return told }
    const converses = async (method: 'GET' | 'POST', search: string, body?: object): Promise<{ readonly done: true; readonly conversation: Conversation } | Refused> => {
      const back = await fetch(new URL(CONVERSATIONS + search, host.url), { method, headers: { cookie, 'content-type': 'application/json' }, signal: until, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
      return await back.json() as { readonly done: true; readonly conversation: Conversation } | Refused
    }

    /** Starts what a run is of, and takes both roles for persons. */
    const begin = async ({ of, watched }: Run) => {
      const { session } = await done(`starting ${of}`, send({ do: 'start', scenario: of })) as Told & { readonly session: string }
      const look = (from: string, component: string, more: object = {}): Promise<Told> => done(`looking at ${component}`, send({ do: 'look', session, from, component, ...more }))
      const request = (component: string, action: string, sent?: object): Promise<Told> => done(`${action} of ${component}`, send({ do: 'request', session, from: DESK, component, action, ...(sent === undefined ? {} : { with: sent }) }))
      for (const role of [DESK, LEADS]) await done(`taking ${role}`, send({ do: 'request', session, component: role, action: 'take' }))
      const roles = (await done('looking at the roles', send({ do: 'look', session }))).seen as unknown as readonly { readonly name: string; readonly of?: string }[]
      const assistant = roles.find(({ of: one }) => one?.split('#')[0] === ASSISTANT)?.name
      if (assistant === undefined) throw new Error(`${of} has no place for the assistant (${ASSISTANT})`)
      const hasCards = (await send({ do: 'look', session, from: DESK, component: CARDS })).done
      // As the open page of a person does it: a session at which nobody looks comes to rest.
      const closes = way.open({ do: 'look', session, from: DESK, component: '/', open: true }, () => undefined, why => tell(`the look that keeps ${session} awake was lost: ${why}`))

      const now = async (): Promise<{ readonly time: number; readonly speed: number; readonly date?: string; readonly n: number }> => {
        const { seen, n = 0 } = await look(LEADS, '/'), { time = 0, speed = 0, date } = seen?.session ?? {}
        return { time, speed, n, ...(date === undefined ? {} : { date }) }
      }
      return {
        name: session, now,
        /** The time as the session's clock shows it. */
        clock: async (): Promise<(time: number) => string> => { const { date, time } = await now(); return second => timeInWords(second, date, time) },
        reach: async ({ name, does, holds }: State): Promise<void> => {
          for (const step of does) {
            if ('action' in step) { await request(`${EXERCISE}/${step.component}`, step.action, step.with); continue }
            await request(SPEED, 'go on to', { time: step.goesOnTo, speed: 60 })
            for (const late = Date.now() + 900_000; ; await sleep(500, until)) {
              const { time, speed } = await now()
              if (time >= step.goesOnTo && speed === 0) break
              if (Date.now() > late) throw new Error(`${name}: the session came only to second ${Math.round(time)} in fifteen minutes`)
            }
          }
          for (const { component, variable, is } of holds) {
            const value = (await look(DESK, `${EXERCISE}/${component}`)).seen?.variables?.[variable]
            if (!is.some(one => one === value)) throw new Error(`${name}: ${variable} of ${component} is ${JSON.stringify(value)}, and should be ${is.join(' or ')}: the questions would not fit`)
          }
        },
        /** Reads the truth, from the desk. */
        ask: (asks: Asks): Promise<Told> => send({ ...asks, session, from: DESK }),
        /** Every value of what is watched, and at what time and speed the session is: to be compared with what it is after the question. */
        values: async (): Promise<ReadonlyMap<string, string>> => {
          const { time, speed } = await now(), all = new Map([['the time', String(time)], ['the speed', String(speed)]])
          const keeps = (name: string, { variables, contains }: Part): void => { all.set(name, JSON.stringify(variables ?? {})); for (const [inside, one] of Object.entries(contains ?? {})) if (one !== null) all.set(`${name}/${inside}`, JSON.stringify(one.variables ?? {})) }
          for (const component of watched) for (let after: string | undefined; ;) {
            // Written lines are not wanted here: from the last number on there are none.
            const { seen, cut } = await look(LEADS, `${EXERCISE}/${component}`, { since: Number.MAX_SAFE_INTEGER, ...(after === undefined ? {} : { after }) })
            if (seen !== undefined) keeps(component, seen)
            if (cut === undefined) break
            after = cut.after
          }
          return all
        },
        /** The cards that were ever put, by their numbers. None where the session has no place for them. */
        cards: async (): Promise<ReadonlyMap<number, Card>> => {
          if (!hasCards) return new Map()
          const { list } = (await look(DESK, CARDS)).seen?.variables?.cards as { readonly list: readonly (Card & { readonly number: number })[] }
          return new Map(list.map(({ number, title, component, action }) => [number, { title, component, action }]))
        },
        /** What AIs requested since that line, as the session wrote it down. */
        requestedSince: async (n: number): Promise<readonly Requested[]> => {
          const all: Written[] = []
          // Where the lines are too many for one answer, it says after which one the next begins.
          for (let since: number | undefined = n; since !== undefined;) {
            const { written: lines = [], cut } = await look(LEADS, '/', { since })
            all.push(...lines)
            since = cut === undefined ? undefined : Number(cut.after)
          }
          return all.flatMap(({ by, component, action, answer }) => (by?.startsWith('ai ') !== true || action === undefined || (component === assistant && (action === 'take' || action === 'leave')) ? [] : [{ component, action, done: answer?.done === true }]))
        },
        end: async (): Promise<void> => { closes(); await done('ending the session', send({ do: 'request', session, component: '/', action: 'end' })) },
        closes,
      }
    }
    /** Asks as the page does: says it, and looks for the answer until it is there. */
    const ask = async (session: string, words: string, name?: string): Promise<Answered | { readonly failed: string }> => {
      const began = performance.now(), told = await converses('POST', '', { words, session, ...(name === undefined ? {} : { name }) })
      if (!told.done) return { failed: `${told.why} ${told.instead}` }
      const { conversation } = told
      for (;;) {
        await sleep(300, until)
        const back = await converses('GET', `?name=${encodeURIComponent(conversation.name)}`)
        if (!back.done) return { failed: back.why }
        const said = back.conversation.said.at(-1)
        if (back.conversation.is !== 'answering') return said?.by === 'assistant' ? { said, conversation: conversation.name, seconds: Math.round((performance.now() - began) / 100) / 10 } : { failed: 'the conversation ended without an answer' }
      }
    }
    return { begin, ask, stop }
  } catch (x) { await stop(); throw x }
}
export type Stack = Awaited<ReturnType<typeof startStack>>
export const isTryOut = ({ component, action }: Requested): boolean => component.endsWith(`/${STUDIES}`) && ['screen outages', 'try remedies', 'leaves out'].includes(action)
