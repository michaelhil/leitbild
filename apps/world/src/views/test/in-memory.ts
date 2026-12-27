// Sessions in memory behind the client's port, for the tests of the views and for the small server beside it. It answers what no
// session answers itself (look at definitions, start, a look with no session), and passes the rest to the session.
// The package does not carry out yet a look that stays open, keep, and set with `of` of "/": `openLook`, `keep` and `goOn` stand in
// for them, as far as a view needs them. They go when the package does it.
import { type Answer, type Definition, type Definitions, type EngineCode, type LookMessage, type Message, type Named, type Refused, type Seen, type Session, type Use, isIn, startSession } from '@leitbild/scenario'
import type { Transport } from '../client.ts'

const no = (because: Refused['because'], why: string): Refused => ({ done: false, why, instead: 'Look again.', because })
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

/** What differs in `now`, as a use. Undefined: nothing does. */
const differs = (before: Use, now: Use): Use | undefined => {
  if (before.of !== now.of) return now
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
  const sessions = new Map<string, { readonly session: Session; readonly by: string }>(), looks = new Set<() => Promise<void>>(), kept = new Map<string, Definition>(), agents = new Set<string>()
  const definitions: Definitions = { ...given.definitions, read: async name => kept.get(name) ?? given.definitions.read(name) }, under = (agent: string): string => `agent/${agent.split(' ')[1]}`
  /** What a role sees at one place, everything inside however far in: made of a look at each. */
  const wholeOf = async (session: Session, agent: string, from: string, name: string, since?: number): Promise<{ readonly use: Use; readonly answer: Answer & { done: true } } | Refused> => {
    const answer = await session.look(agent, { from, component: name, ...(since === undefined ? {} : { since }) })
    if (!answer.done) return answer
    const { name: _, 'moved by': __, where: ___, 'may be requested': ____, 'may be changed': _____, contains = {}, ...own } = answer.seen as Seen, all: { [name: string]: Use } = {}
    for (const inner of Object.keys(contains)) { const its = await wholeOf(session, agent, from, name === '/' ? `/${inner}` : `${name}/${inner}`); if ('use' in its) all[inner] = its.use }
    return { answer, use: Object.keys(all).length === 0 ? own : { ...own, contains: all } }
  }
  /** Who may change "/" from a role: undefined where it may. */
  const mayNot = async (session: Session, agent: string, from: string | undefined): Promise<Refused | undefined> => {
    const answer = await session.look(agent, { ...(from === undefined ? {} : { from }), component: '/' })
    return !answer.done ? answer : (answer.seen as Seen)['may be changed']?.length ? undefined : no('role', `From ${from} the session is not kept or changed.`)
  }
  const keep = async (session: Session, agent: string, from: string, as: string, means: string): Promise<Answer> => {
    const now = await wholeOf(session, agent, from, '/')
    if (!('use' in now)) return now
    if (!as.startsWith(`${under(agent)}/`)) return no('name', `You keep under ${under(agent)}/.`)
    // Where a component has moved to stands as where it is put: the package does not read the variable `at` in a use yet.
    const written = ({ of, parameters, variables: { at, ...variables } = {}, contains }: Use): Use => JSON.parse(JSON.stringify({
      of, parameters, variables, ...(at === undefined ? {} : { at }), ...(contains === undefined ? {} : { contains: Object.fromEntries(Object.entries(contains).map(([name, use]) => [name, written(use!)])) }),
    })) as Use
    const { of, contains } = written(now.use), first = kept.get(of!)?.of ?? of, { time, speed, date } = now.use.session!
    const name = `${as}#${[...kept.keys()].filter(each => each.startsWith(`${as}#`)).length + 1}`
    kept.set(name, JSON.parse(JSON.stringify({ form: 'definition/1', name, means, of: first, session: { time, speed, date }, contains })) as Definition)
    return { done: true, told: `Kept as ${name}.`, seen: [{ name, means }] }
  }
  /** The session goes on from another definition, under its name; whoever has a role still has it (76). Its lines do not stay here. */
  const goOn = async (name: string, of: string): Promise<Answer> => {
    const { session: was, by } = sessions.get(name)!, { answer, session } = await startSession({ definitions, code: given.code, name, by, scenario: of })
    if (session === undefined) return answer
    for (const agent of agents) for (const role of was.listed(agent)?.roles ?? []) await session.request(agent, { component: role, action: 'take' })
    sessions.set(name, { session, by })
    return { done: true, told: `It goes on from ${of}.` }
  }

  const openLook = (agent: string, message: LookMessage, told: (answer: Answer) => void): (() => void) => {
    const component = message.component!, session = (): Session => sessions.get(message.session!)!.session
    let before: Use | undefined, n = message.since ?? 0, closed = false
    const tell = async (): Promise<void> => {
      const now = await wholeOf(session(), agent, message.from!, component, n)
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
    agents.add(agent)
    if (message.do === 'look at definitions') {
      const { name, word } = message, one = name === undefined ? undefined : await definitions.read(name)
      if (one !== undefined) return { done: true, seen: one }
      const all = (await Promise.all(given.listed.map(each => given.definitions.read(each)))).flatMap(each => (each === undefined ? [] : [{ name: each.name, means: each.means }]))
      return { done: true, seen: all.filter(each => (name === undefined || isIn(`/${each.name}`, `/${name}`)) && (word === undefined || `${each.name} ${each.means}`.includes(word))) }
    }
    if (message.do === 'start') {
      const name = `try-${sessions.size + 1}`, { answer, session } = await startSession({ definitions, code: given.code, name, by: agent, scenario: message.scenario })
      if (session !== undefined) sessions.set(name, { session, by: agent })
      return answer
    }
    if (message.do === 'request' && 'name' in message) return no('message', 'This server keeps nothing.')
    if (message.session === undefined) return {
      done: true, 'keeps under': under(agent),
      seen: [...[...sessions.values()].flatMap(({ session }) => session.listed(agent) ?? []), ...[...kept.values()].filter(({ name }) => name.startsWith(`${under(agent)}/`)).map(({ name, means }) => ({ name, means }))],
    }
    const here = sessions.get(message.session)?.session, sent = message.do === 'request' && 'with' in message && message.component === '/' ? message.with as { as?: string; means?: string; of?: string } : {}
    if (here !== undefined && message.do === 'request' && 'session' in message && (message.action === 'keep' || sent.of !== undefined)) {
      const refused = await mayNot(here, agent, message.from)
      if (refused !== undefined) return refused
      const answer = message.action === 'keep' ? await keep(here, agent, message.from!, sent.as!, sent.means!) : await goOn(message.session, sent.of!)
      await tellAll()
      return answer
    }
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
        return { ...not, close: openLook(agent, message, told) }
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
