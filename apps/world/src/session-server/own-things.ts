// All that is an agent's own, as one list, and the bin. What is taken away lies in the bin, is brought back from there as it was, and is gone once
// its time there is over.
//
//   {"do": "look", "all": "mine"}      the sessions the agent started, was let in to or has a role in, and what it kept, each with what it takes
//   {"do": "look", "all": "bin"}       what it can bring back
//   {"do": "request", "name": …, "action": "take out" | "bring back" | "end"}
//
// A session in the bin is there for nobody: whoever is in charge of it is told where it lies, and everybody else that there is none. What was kept lies
// in the bin where the store holds what was taken away: a session that runs with it, and what others made of it, go on with it for as long as they are.

import { type Answer, type BinAction, type Data, type Has, type HasRole, type Listed, type ListedBin, type ListedOwn, type NameMessage, type Named, type Proven, type Refused, type Session, inText, mayComeIn, no, readDefinitionName } from '@leitbild/scenario'
import { type DefinitionsHeld, ifReadable } from '../scenarios/store.ts'
import type { ServerLimits } from './limits.ts'
import type { InBin, RightsHeld } from './rights-on-disk.ts'
import type { Known } from './sessions.ts'

const LENGTHS = [[86_400, 'day'], [3_600, 'hour'], [60, 'minute'], [1, 'second']] as const
/** A length of real time in words, as whoever reads it would say it. */
export const howLong = (seconds: number): string => {
  // Never more than it is: 36 hours are no two days.
  const [length, name] = LENGTHS.find(([length]) => seconds === length || seconds >= 2 * length) ?? LENGTHS[3], many = Math.floor(seconds / length)
  return `${many} ${name}${many === 1 ? '' : 's'}`
}
/** The name of a session on the server, among the names of all that lies there. */
export const nameOfSession = ({ name }: { readonly name: string }): string => `session/${name}`
const plain = (full: string): string => readDefinitionName(full)!.name
const byName = (a: { readonly name: string }, b: { readonly name: string }): number => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
const CANNOT = 'It cannot be read by this release of the server.'

type OwnGiven = {
  readonly definitions: DefinitionsHeld
  readonly rights: RightsHeld
  readonly limits: ServerLimits
  readonly today: () => number
  readonly tell: (words: string) => void
  readonly known: ReadonlyMap<string, Known>
  /** How a session is listed for an agent. Undefined: it has nothing to do with it, or the session lies in the bin. */
  readonly listedFor: (one: Known, who: Proven) => Promise<(Listed & { readonly may?: string }) | undefined>
  readonly hasIn: (one: Known, person: string) => Has
  /** Who has a role in it now: the persons, by themselves or by their AI, and every agent as it is written. */
  readonly insideNow: (one: Known) => Promise<readonly HasRole[]>
  readonly agentsNow: (one: Known) => Promise<readonly string[]>
  /** What the person calls themselves there. */
  readonly calledIn: (one: Known, person: string) => string | undefined
  readonly inTurn: <T>(one: Known, does: () => Promise<T>) => Promise<T>
  readonly settle: (one: Known, session: Session) => Promise<void>
  readonly forget: (one: Known) => Promise<void>
  /** How many sessions there are beside those in the bin, held against the most there may be. */
  readonly isFull: () => Refused | undefined
}

export const ownThings = (given: OwnGiven) => {
  const { definitions, rights, limits, today, known } = given
  const written = (who: Proven): string => `${who.sort} ${who.name}`, personOf = (who: Proven): string => who.for ?? who.name
  const forSoLong = (seconds: number): string => (seconds === Infinity ? 'until you bring it back' : `for ${howLong(seconds)}`)
  const inTime = (from: number, seconds: number): string | undefined => (seconds === Infinity ? undefined : inText(from + seconds * 1000))

  /** Since when it has rested: from the day on which somebody may come in first, where that is later. */
  const restedSince = (one: Pick<Known, 'name'>, at: number): number => {
    const its = rights.of(nameOfSession(one))
    return Math.max(at, ...(its === undefined || its === 'unread' ? [] : its.flatMap(({ from }) => (from === undefined ? [] : [Date.parse(from)]))))
  }

  const cut = async (all: readonly { readonly name: string; readonly tells: () => Promise<ListedOwn | ListedBin> }[], after: string | undefined): Promise<Answer> => {
    const left = all.toSorted(byName).filter(({ name }) => after === undefined || name > after), now = left.slice(0, limits.listed)
    return { done: true, seen: await Promise.all(now.map(async ({ tells }) => await tells() as Named<Data>)), ...(left.length > now.length ? { cut: { after: now.at(-1)!.name } } : {}) }
  }
  const grouped = (fulls: readonly string[]): ReadonlyMap<string, readonly string[]> => {
    const all = new Map<string, string[]>()
    for (const full of fulls) all.set(plain(full), [...all.get(plain(full)) ?? [], full])
    return all
  }
  const meansOf = async (fulls: readonly string[]): Promise<string> => (await ifReadable(definitions.read(fulls.at(-1)!)))?.means ?? CANNOT
  /** In the order in which they were kept: `a#10` comes after `a#9`. */
  const inNumbers = (fulls: readonly string[]): readonly string[] => fulls.toSorted((a, b) => readDefinitionName(a)!.number! - readDefinitionName(b)!.number!)

  const mine = async (who: Proven, after?: string): Promise<Answer> => {
    const sessions = (await Promise.all([...known.values()].map(async one => { const its = await given.listedFor(one, who); return its === undefined ? [] : [[one, its] as const] }))).flat()
    const ofSession = async (one: Known, its: Listed & { readonly may?: string }): Promise<ListedOwn> => {
      const full = definitions.find(`session/${one.name}`), { bytes, at } = full === undefined ? { bytes: 0, at: today() } : await definitions.sizeOf([full]), runs = its.is === 'running'
      const others = new Set((await given.insideNow(one)).map(({ person }) => person).filter(person => person !== personOf(who))).size, goes = runs ? undefined : inTime(restedSince(one, at), limits.restsFor)
      return { ...its, bytes, last: inText(runs ? today() : at), others, ...(goes === undefined ? {} : { 'bin at': goes }) }
    }
    const kept = grouped(definitions.names(`agent/${personOf(who)}`, true))
    return cut([
      ...sessions.map(([one, its]) => ({ name: one.name, tells: () => ofSession(one, its) })),
      ...[...kept.values()].map(inNumbers).map(fulls => ({ name: fulls.at(-1)!, tells: async (): Promise<ListedOwn> => { const { bytes, at } = await definitions.sizeOf(fulls); return { name: fulls.at(-1)!, means: await meansOf(fulls), bytes, last: inText(at) } } })),
    ], after)
  }

  /** Whose it is to take away and to bring back: a person who is in charge of it, and an AI that started it for them, as long as they are. */
  const isTheirs = (one: Known, who: Proven): boolean => given.hasIn(one, personOf(who)).word === 'in charge' && (who.sort !== 'ai' || one.starter === written(who))
  /** What the agent kept and took away, and what it takes. Where its time is over it may be held still, for a session or for something made of it: it does not lie in the bin any more. */
  const keptInBin = async (who: Proven): Promise<readonly { readonly full: string; readonly bytes: number; readonly at: number }[]> =>
    (await Promise.all(definitions.inBin(`agent/${personOf(who)}`).map(async full => ({ full, ...await definitions.sizeOf([full]) })))).filter(({ at }) => today() - at < limits.binsFor * 1000)
  const bin = async (who: Proven, after?: string): Promise<Answer> => {
    const sessions = [...known.values()].flatMap(one => { const its = rights.binOf(nameOfSession(one)); return its !== undefined && isTheirs(one, who) ? [[one, its] as const] : [] })
    const ofSession = async (one: Known, its: InBin): Promise<ListedBin> => {
      const full = definitions.find(`session/${one.name}`), goes = inTime(Date.parse(its.at), limits.binsFor)
      return { name: `session/${one.name}`, scenario: one.scenario, bytes: full === undefined ? 0 : (await definitions.sizeOf([full])).bytes, since: its.at, ...(its.by === undefined ? {} : { by: its.by }), ...(goes === undefined ? {} : { 'gone at': goes }) }
    }
    const kept = await keptInBin(who)
    return cut([
      ...sessions.map(([one, its]) => ({ name: `session/${one.name}`, tells: () => ofSession(one, its) })),
      ...[...grouped(kept.map(({ full }) => full))].map(([name, all]) => ({ name, tells: async (): Promise<ListedBin> => {
        // Its numbers may have come there one after the other: it is said when the first of them goes.
        const its = kept.filter(({ full }) => all.includes(full)), times = its.map(({ at }) => at), goes = inTime(Math.min(...times), limits.binsFor)
        return { name, means: await meansOf(inNumbers(all)), bytes: its.reduce((sum, { bytes }) => sum + bytes, 0), since: inText(Math.max(...times)), ...(goes === undefined ? {} : { 'gone at': goes }) }
      } })),
    ], after)
  }

  const noneThere = (name: string): Refused => no('name', `There is nothing called ${name} in your bin.`, 'Look at what lies there: {"do": "look", "all": "bin"}.')
  /** Whether a definition is what was asked for: with a number that one, and with none every number of the name. */
  const isAsked = (asked: string) => (full: string): boolean => (asked.includes('#') ? full === asked : plain(full) === asked)

  const ofKept = async (who: Proven, { name, action, tried }: NameMessage<BinAction>): Promise<Answer> => {
    const mine = `agent/${personOf(who)}`, isMine = name.startsWith(`${mine}/`)
    if (action === 'bring back') {
      const all = isMine ? inNumbers((await keptInBin(who)).map(({ full }) => full).filter(isAsked(name))) : []
      if (all.length === 0) return noneThere(name)
      if (tried !== true) await definitions.bringBack(all)
      const newest = [...definitions.names(plain(name), true), ...all].filter(full => plain(full) === plain(name)), stands = inNumbers(newest).at(-1)!
      return { done: true, told: `${plain(name)} is back.${all.includes(stands) ? '' : ` ${stands} was kept under this name since, and stays the newest. What came back is ${all.at(-1)!}.`}` }
    }
    const all = isMine ? definitions.names(plain(name), true).filter(isAsked(name)) : []
    if (all.length === 0) return no('name', `There is no definition ${name} under your name.`, 'Look with "all": "mine" to see what you kept.')
    if (tried !== true) for (const full of all) await definitions.takeAway(full)
    return { done: true, told: `${name} lies in the bin ${forSoLong(limits.binsFor)}: "bring back" brings it back. What runs with it, or was made of it, goes on.` }
  }

  const ofSession = (who: Proven, { name: full, action, tried }: NameMessage<BinAction>): Promise<Answer> => {
    const name = full.slice('session/'.length), one = known.get(name), none = no('name', `There is no session ${name}.`, 'Look with "all": "mine" to find your sessions, and with "all": "bin" for those you took away.')
    if (one === undefined) return Promise.resolve(none)
    return given.inTurn(one, async () => {
      const lies = rights.binOf(full), isInBin = lies !== undefined
      // Whether there is such a session is told to those alone who come in.
      if (!isTheirs(one, who)) return isInBin || !mayComeIn(given.hasIn(one, personOf(who))) ? none
        : no('role', who.sort === 'ai' ? 'An AI takes away only a session it started itself.' : 'A session is taken away by a person who is in charge of it.', who.sort === 'ai' ? 'Tell the person you come for.' : 'Tell whoever is in charge.')
      if (action === 'take out') return isInBin ? no('name', 'It lies in the bin already.', '"bring back" brings it back.') : lays(one, who, tried)
      if (!isInBin) return noneThere(full)
      // Whoever was in it when it was laid there may have held it for a moment longer.
      if (one.held !== undefined) return no('server', 'It is still coming to rest.', 'Try again in a minute.')
      if (action === 'end') {
        if (who.sort === 'ai') return no('role', 'An AI ends no session.', 'Tell the person you come for. It goes by itself once its time in the bin is over.')
        if (tried !== true) await given.forget(one)
        return { done: true, told: 'It is gone for good, with all it kept for itself.' }
      }
      const not = given.isFull()
      if (not !== undefined) return not
      // It rests from now on, and not from before it was taken away: else it would go back at once.
      if (tried !== true) await definitions.touch(full, today()), await rights.lay(full, undefined)
      return { done: true, told: 'It is back, with everybody who had a role in it.' }
    })
  }
  const lays = async (one: Known, who: Proven, tried?: true): Promise<Answer> => {
    const others = (await given.agentsNow(one)).filter(agent => agent !== written(who)), persons = [...new Set((await given.insideNow(one)).map(({ person }) => person))].filter(person => person !== personOf(who))
    if (who.sort === 'ai' && others.length > 0) return no('role', 'An AI takes away no session in which somebody else has a role.', 'Tell the person you come for.')
    const names = persons.map(person => given.calledIn(one, person) ?? person), puts = names.length === 0 ? '' : ` ${names.join(', ')} ${names.length === 1 ? 'has' : 'have'} a role in it, and cannot go on.`
    if (rights.of(nameOfSession(one)) === 'unread') return no('server', 'The file that says who may come into it cannot be read by this release, and is left as it is.', 'Say anew who may come in, under "Who is in". Then take it out.')
    if (tried !== true) {
      // The door first: whoever is put out by its rest does not come in again and wake it.
      try { await rights.lay(nameOfSession(one), { at: inText(today()), by: written(who) }) }
      catch (failure) { given.tell(`the session ${one.name} could not be laid in the bin: ${String(failure)}`); return no('server', 'It could not be written, and nothing was changed.', 'Try again in a while.') }
      const session = await one.held?.catch(() => undefined)
      if (session !== undefined) try { await session.rest(); await given.settle(one, session) } catch (failure) {
        await rights.lay(nameOfSession(one), undefined)
        given.tell(`the session ${one.name} was to lie in the bin, and could not be written to rest: ${String(failure)}`)
        return no('server', 'What it is now could not be written, and it stays where it is.', 'Try again in a while, or end it.')
      }
    }
    return { done: true, told: `It lies in the bin ${forSoLong(limits.binsFor)}: "bring back" brings it back as it was.${puts}` }
  }

  return {
    restedSince,
    /** Whether whoever comes is to be told where a session lies. */
    whereItLies: (one: Known, who: Proven): Refused =>
      (isTheirs(one, who) ? no('name', 'This session lies in the bin.', `Bring it back first: {"do": "request", "name": "session/${one.name}", "action": "bring back"}.`)
        : no('name', `There is no session ${one.name}.`, 'Look with no "session" to find your sessions.')),
    look: (who: Proven, which: 'mine' | 'bin', after?: string): Promise<Answer> => (which === 'mine' ? mine(who, after) : bin(who, after)),
    request: (who: Proven, sent: NameMessage<BinAction>): Promise<Answer> => (sent.name.startsWith('session/') ? ofSession(who, sent) : ofKept(who, sent)),
  }
}
