// Sessions in memory behind the client's port, for the tests of the views and for the small server beside it. It answers what no
// session answers itself (look at definitions, start, a look with no session), and passes the rest to the session.
// The package does not carry out a look that stays open yet: `openLook` stands in for it, made of plain looks. It goes when the package does.
import { type Answer, type Definitions, type EngineCode, type LookMessage, type Message, type Named, type Refused, type Seen, type Session, type Use, isIn, startSession } from '@leitbild/scenario'
import type { Transport } from '../client.ts'

const no = (because: Refused['because'], why: string): Refused => ({ done: false, why, instead: 'Look again.', because })
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

/** What differs in `now`, as a use. Undefined: nothing does. */
const differs = (before: Use, now: Use): Use | undefined => {
  const out: { [name: string]: unknown } = {}
  for (const [name, x] of Object.entries(now)) {
    const was = before[name as keyof Use]
    if (same(was, x)) continue
    if (name === 'contains') out.contains = Object.fromEntries(Object.entries(x as Named<Use>).flatMap(([inner, use]) => { const had = before.contains?.[inner], more = had == null ? use : differs(had, use); return more === undefined ? [] : [[inner, more]] }))
    else out[name] = name === 'variables' || name === 'parameters' ? Object.fromEntries(Object.entries(x as object).filter(([data, is]) => !same((was as Named<unknown> | undefined)?.[data], is))) : x
  }
  const went = Object.keys(before.contains ?? {}).filter(name => !(name in (now.contains ?? {})))
  if (went.length > 0) out.contains = { ...(out.contains as object | undefined), ...Object.fromEntries(went.map(name => [name, null])) }
  return Object.keys(out).length === 0 ? undefined : out
}

export const sessionsInMemory = (given: { readonly definitions: Definitions; readonly listed: readonly string[]; readonly code: Named<EngineCode> }) => {
  const sessions = new Map<string, { readonly session: Session; readonly by: string; readonly scenario: string; time: string }>(), looks = new Set<() => Promise<void>>()

  const openLook = (agent: string, session: Session, message: LookMessage, told: (answer: Answer) => void): (() => void) => {
    const { do: _, session: __, open: ___, ...look } = message, component = look.component!
    let before: Use | undefined, n = look.since ?? 0, closed = false
    const wholeOf = async (name: string): Promise<{ readonly use: Use; readonly answer: Answer & { done: true } } | Refused> => {
      const answer = await session.look(agent, { from: look.from!, component: name, ...(name === component ? { since: n } : {}) })
      if (!answer.done) return answer
      const { name: _, 'moved by': __, where: ___, 'may be requested': ____, 'may be changed': _____, contains = {}, ...own } = answer.seen as Seen, all: { [name: string]: Use } = {}
      for (const inner of Object.keys(contains)) { const its = await wholeOf(name === '/' ? `/${inner}` : `${name}/${inner}`); if ('use' in its) all[inner] = its.use }
      return { answer, use: Object.keys(all).length === 0 ? own : { ...own, contains: all } }
    }
    const tell = async (): Promise<void> => {
      const now = await wholeOf(component)
      if (closed) return
      if (!('use' in now)) return close(), told(now)
      const { faults, written = [], time } = now.answer, seen = before === undefined ? now.use : (differs(before, now.use) ?? {})
      before = now.use, n = now.answer.n ?? n
      told(JSON.parse(JSON.stringify({ done: true, seen: { name: component, ...seen }, ...(written.length > 0 ? { written } : {}), ...(faults ? { faults } : {}), n, time })) as Answer)
    }
    const close = (): void => { closed = true, looks.delete(tell) }
    looks.add(tell), void tell()
    return close
  }

  const tellAll = async (): Promise<void> => { for (const tell of [...looks]) await tell() }
  const send = async (agent: string, message: Message): Promise<Answer> => {
    if (message.do === 'look at definitions') {
      const { name, word } = message, one = name === undefined ? undefined : await given.definitions.read(name)
      if (one !== undefined) return { done: true, seen: one }
      const all = (await Promise.all(given.listed.map(each => given.definitions.read(each)))).flatMap(each => (each === undefined ? [] : [{ name: each.name, means: each.means }]))
      return { done: true, seen: all.filter(each => (name === undefined || isIn(`/${each.name}`, `/${name}`)) && (word === undefined || `${each.name} ${each.means}`.includes(word))) }
    }
    if (message.do === 'start') {
      const name = `try-${sessions.size + 1}`, { answer, session } = await startSession({ definitions: given.definitions, code: given.code, name, by: agent, scenario: message.scenario })
      if (session !== undefined) sessions.set(name, { session, by: agent, scenario: message.scenario, time: '' })
      return answer
    }
    if (message.do === 'request' && 'name' in message) return no('message', 'This server keeps nothing.')
    if (message.session === undefined) return { done: true, seen: [...sessions].filter(([, { by }]) => by === agent).map(([name, { session, scenario }]) => ({ name, scenario, is: session.is, roles: [] })) }
    const answer = await sessions.get(message.session)?.session.send(agent, message) ?? no('name', `There is no session ${message.session}.`)
    if (message.do === 'request') await tellAll()
    return answer
  }
  return {
    /** The way one agent reaches the sessions. */
    of: (agent: string): Transport => ({
      send: message => send(agent, message),
      open: (message, told) => {
        const session = sessions.get(message.session ?? '')?.session, not = { send: () => undefined, close: () => undefined }
        if (session === undefined) return told(no('name', `There is no session ${message.session}.`)), not
        // The package does not carry out a request that stays open yet either, and says so.
        if (message.do === 'request') return void session.send(agent, message).then(told), not
        return { ...not, close: openLook(agent, session, message, told) }
      },
    }),
    /** Real seconds pass in every session, and every open look is told. */
    pass: async (seconds: number): Promise<void> => {
      // An open look is a look for as long as it is open: told in short steps, no session with one rests and no agent is let go.
      for (let left = seconds; left > 0; left -= 5) {
        for (const { session } of sessions.values()) await session.pass(Math.min(left, 5))
        await tellAll()
      }
    },
  }
}
export type InMemory = ReturnType<typeof sessionsInMemory>
