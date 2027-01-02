// All that is an agent's own, as one list, and the bin. What is taken away lies in the bin, is brought back from there as it was, and is gone once
// its time there is over.
//
//   {"do": "look", "all": "mine"}      the sessions the agent started, was let in to or has a role in, and what it kept, each with what it takes
//   {"do": "look", "all": "bin"}       what it can bring back
//   {"do": "look", "name": "group/…"}  what is open to a group it is in
//   {"do": "request", "name": …, "action": "take out" | "bring back" | "end"}
//
// Whoever looks after the server (`administers` in the proof of their message) is shown everything that lies on it, whosever it is, with {"do": "look", "all": "everything"}:
// names and sizes, and nothing of what is in it. They lay in the bin what is no longer needed, and bring it back. A session they laid there nobody else brings back.
// They come into no session by that.
//
// A session in the bin is there for nobody: whoever is in charge of it is told where it lies, and everybody else that there is none. What was kept lies
// in the bin where the store holds what was taken away: a session that runs with it, and what others made of it, go on with it for as long as they are.

import { type Answer, type BinAction, type Data, type Has, type HasRole, type Listed, type ListedBin, type ListedOwn, type Whose, type NameMessage, type Named, type Proven, type Refused, type Right, type Session, groupIn, hasNow, inText, isGroupName, mayComeIn, no, othersIn, readDefinitionName } from '@leitbild/scenario'
import { type DefinitionsHeld, ifReadable } from '../scenarios/store.ts'
import { type Groups, groupName, noGroup } from './groups.ts'
import type { ServerLimits } from './limits.ts'
import { inQuotes } from './rights.ts'
import { type KeptRights, plain } from './kept-rights.ts'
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
const byName = (a: { readonly name: string }, b: { readonly name: string }): number => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
/** Who laid a session in the bin that is not theirs: it is not said which of those who look after the server. */
export const ADMINISTRATOR = 'administrator'
const CANNOT = 'It cannot be read by this release of the server.'

type OwnGiven = {
  readonly definitions: DefinitionsHeld
  readonly rights: RightsHeld
  readonly kept: KeptRights
  readonly groups: Groups
  /** The rights of a session, and the scenario it is of, with its number. */
  readonly rightsOf: (one: Known) => readonly Right[]
  readonly scenarioNow: (one: Known) => Promise<string | undefined>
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
  /** Who started it. */
  readonly starterOf: (one: Known) => string
  /** What whoever looks after the server is told of it as a whole. */
  readonly numbers: () => Promise<Named<Data>>
  /** How many sessions there are beside those in the bin, held against the most there may be. */
  readonly isFull: () => Refused | undefined
}

export const ownThings = (given: OwnGiven) => {
  const { definitions, rights, limits, today, known, groups } = given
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

  const binAt = (one: Known, at: number): string | undefined => (one.held !== undefined ? undefined : inTime(restedSince(one, at), limits.restsFor))
  const sizeOf = async (one: Known): Promise<{ readonly bytes: number; readonly at: number }> => { const full = definitions.find(`session/${one.name}`); return full === undefined ? { bytes: 0, at: today() } : definitions.sizeOf([full]) }

  const mine = async (who: Proven, after?: string): Promise<Answer> => {
    const sessions = (await Promise.all([...known.values()].map(async one => { const its = await given.listedFor(one, who); return its === undefined ? [] : [[one, its] as const] }))).flat()
    const ofSession = async (one: Known, its: Listed & { readonly may?: string }): Promise<ListedOwn> => {
      const { bytes, at } = await sizeOf(one), runs = its.is === 'running', goes = runs ? undefined : binAt(one, at)
      const others = new Set((await given.insideNow(one)).map(({ person }) => person).filter(person => person !== personOf(who))).size
      return { ...its, bytes, last: inText(runs ? today() : at), others, ...(goes === undefined ? {} : { 'bin at': goes }) }
    }
    const me = personOf(who), all = grouped([...definitions.names(`agent/${me}`, true), ...given.kept.openTo(me, true).flatMap(name => definitions.names(name, true).filter(full => plain(full) === name))])
    /** What others may with it, of one's own; and of somebody else's, whose it is and what one may with it oneself. */
    const shared = (name: string): Partial<ListedOwn> => {
      const keeper = name.split('/')[1]!, lines = given.kept.rightsOf(name)
      if (keeper === me) { const to = othersIn(lines, me, { time: today(), of: '' }); return to.length === 0 ? {} : { 'open to': given.kept.mayUse(name, undefined) !== undefined ? 'everybody' : 'some' } }
      const called = lines.find(({ who }) => who === `person ${keeper}`)?.called, may = given.kept.mayUse(name, me)
      return { whose: { person: keeper, ...(called === undefined ? {} : { called }) }, ...(may === undefined ? {} : { may }) }
    }
    return cut([
      ...groups.of(me).map(name => ({ name: groupName(name), tells: async () => ofGroups(name, me) })),
      ...sessions.map(([one, its]) => ({ name: one.name, tells: () => ofSession(one, its) })),
      ...[...all].map(([name, its]) => [name, inNumbers(its)] as const).map(([name, fulls]) => ({ name: fulls.at(-1)!, tells: async (): Promise<ListedOwn> => { const { bytes, at } = await definitions.sizeOf(fulls); return { name: fulls.at(-1)!, means: await meansOf(fulls), bytes, last: inText(at), ...shared(name) } } })),
    ], after)
  }

  const ofGroups = (name: string, person: string): ListedOwn => {
    const may = groups.hasIn(name, person).word
    return { name: groupName(name), called: groups.calledOf(name) ?? '', people: groups.many(name), ...(may === undefined ? {} : { may }), bytes: 0, last: groups.lastChange(name) }
  }
  /** What is open to a group, now or later, for somebody who is in it: sessions, and what people kept. What is over is not told, and no session wakes. */
  const ofGroup = async (who: Proven, name: string, after?: string): Promise<Answer> => {
    const me = personOf(who)
    if (groups.hasIn(name, me).word === undefined) return noGroup(name)
    /** What the group has by itself, and from when until when. Nothing: its right is over, or is of another scenario. */
    const has = (its: readonly Right[], of: string): Partial<ListedOwn> | undefined => {
      const open = its.filter(right => groupIn(right.who) === name && (right.of === undefined || right.of === of) && (right.until === undefined || Date.parse(right.until) > today())), one = open.find(({ may }) => !may.startsWith('/')) ?? open[0]
      return one === undefined ? undefined : { may: one.may, ...(one.from !== undefined && Date.parse(one.from) > today() ? { from: one.from } : {}), ...(one.until === undefined ? {} : { until: one.until }) }
    }
    const sessions = [...known.values()].filter(one => one.scenario !== '' && rights.binOf(nameOfSession(one)) === undefined).flatMap(one => { const its = has(given.rightsOf(one), one.scenario); return its === undefined ? [] : [[one, its] as const] })
    const ofKeeper = (lines: readonly Right[], person: string): Whose => { const called = lines.find(({ who }) => who === `person ${person}`)?.called; return { person, ...(called === undefined ? {} : { called }) } }
    const things = rights.names().filter(full => full.startsWith('agent/')).flatMap(full => { const lines = given.kept.rightsOf(full), its = has(lines, ''), fulls = definitions.names(full, true).filter(each => plain(each) === full); return its === undefined || fulls.length === 0 ? [] : [[full, lines, its, inNumbers(fulls)] as const] })
    const answer = await cut([
      ...sessions.map(([one, its]) => ({ name: one.name, tells: async (): Promise<ListedOwn> => {
        const { at } = await sizeOf(one), runs = one.held !== undefined, starter = given.starterOf(one), called = given.calledIn(one, starter)
        return { name: one.name, scenario: await given.scenarioNow(one) ?? one.scenario, is: runs ? 'running' : 'resting', roles: [], bytes: 0, last: inText(runs ? today() : at), whose: { person: starter, ...(called === undefined ? {} : { called }) }, ...its }
      } })),
      ...things.map(([full, lines, its, fulls]) => ({ name: fulls.at(-1)!, tells: async (): Promise<ListedOwn> => ({ name: fulls.at(-1)!, means: await meansOf(fulls), bytes: 0, last: inText((await definitions.sizeOf(fulls)).at), whose: ofKeeper(lines, full.split('/')[1]!), ...its }) })),
    ], after)
    return answer.done ? { ...answer, tells: { ...ofGroups(name, me) } as Named<Data> } : answer
  }

  /** Whose it is to take away and to bring back: a person who is in charge of it, and an AI that started it for them, as long as they are. */
  const isTheirs = (one: Known, who: Proven): boolean => given.hasIn(one, personOf(who)).word === 'in charge' && (who.sort !== 'ai' || one.starter === written(who))
  /** What the agent kept and took away, and what it takes. Where its time is over it may be held still, for a session or for something made of it: it does not lie in the bin any more. */
  const keptInBin = async (under: string, isFor: (full: string) => boolean = () => true): Promise<readonly { readonly full: string; readonly bytes: number; readonly at: number }[]> =>
    (await Promise.all(definitions.inBin(under).filter(isFor).map(async full => ({ full, ...await definitions.sizeOf([full]) })))).filter(({ at }) => today() - at < limits.binsFor * 1000)
  const sessionInBin = async (one: Known, its: InBin): Promise<ListedBin> => {
    const goes = inTime(Date.parse(its.at), limits.binsFor)
    return { name: `session/${one.name}`, scenario: one.scenario, bytes: (await sizeOf(one)).bytes, since: its.at, ...(its.by === undefined ? {} : { by: its.by }), ...(goes === undefined ? {} : { 'gone at': goes }) }
  }
  /** Of what was kept and lies in the bin, each name once, with no word of what it means. */
  const listedInBin = (kept: Awaited<ReturnType<typeof keptInBin>>): readonly { readonly name: string; readonly all: readonly string[]; readonly its: () => ListedBin }[] =>
    [...grouped(kept.map(({ full }) => full))].map(([name, all]) => ({ name, all, its: () => {
      // Its numbers may have come there one after the other: it is said when the first of them goes.
      const its = kept.filter(({ full }) => all.includes(full)), times = its.map(({ at }) => at), goes = inTime(Math.min(...times), limits.binsFor)
      return { name, bytes: its.reduce((sum, { bytes }) => sum + bytes, 0), since: inText(Math.max(...times)), ...(goes === undefined ? {} : { 'gone at': goes }) }
    } }))
  const groupInBin = (name: string): ListedBin => {
    const its = groups.binOf(name)!, goes = inTime(Date.parse(its.at), limits.binsFor)
    return { name: groupName(name), called: groups.calledOf(name) ?? '', bytes: 0, since: its.at, ...(its.by === undefined ? {} : { by: its.by }), ...(goes === undefined ? {} : { 'gone at': goes }) }
  }
  /** Of one in the bin nobody is in, so its rights are read as they are written. */
  const wasInCharge = (name: string, who: Proven): boolean => { const its = rights.of(groupName(name)); return who.sort === 'person' && Array.isArray(its) && hasNow(its as readonly Right[], who.name, { time: today(), of: '' }).word === 'in charge' }
  const bin = async (who: Proven, after?: string): Promise<Answer> => {
    const sessions = [...known.values()].flatMap(one => { const its = rights.binOf(nameOfSession(one)); return its !== undefined && isTheirs(one, who) ? [[one, its] as const] : [] })
    return cut([
      ...groups.inBin().filter(name => wasInCharge(name, who)).map(name => ({ name: groupName(name), tells: async () => groupInBin(name) })),
      ...sessions.map(([one, its]) => ({ name: `session/${one.name}`, tells: () => sessionInBin(one, its) })),
      ...listedInBin(await keptInBin('agent', full => given.kept.mayUse(full, personOf(who)) === 'in charge')).map(({ name, all, its }) => ({ name, tells: async (): Promise<ListedBin> => ({ ...its(), means: await meansOf(inNumbers(all)) }) })),
    ], after)
  }
  /** All that lies on the server, for whoever looks after it. What a thing means, who has which role and what was said in it is not told. */
  const everything = async (who: Proven, after?: string): Promise<Answer> => {
    if (who.administers === undefined) return no('role', 'You do not look after this server.', 'Look with "all": "mine" at what is yours.')
    const isOf = (person: string, called?: string): Whose => ({ person, ...(called === undefined ? {} : { called }) }), whoseIs = (full: string): Whose => isOf(full.split('/')[1]!)
    const ofSession = async (one: Known): Promise<ListedOwn | ListedBin> => {
      const starter = given.starterOf(one), whose = isOf(starter, given.calledIn(one, starter)), lies = rights.binOf(nameOfSession(one))
      if (lies !== undefined) return { ...await sessionInBin(one, lies), whose }
      const { bytes, at } = await sizeOf(one), runs = one.held !== undefined, goes = binAt(one, at)
      return { name: one.name, scenario: one.scenario, is: runs ? 'running' : 'resting', roles: [], bytes, last: inText(runs ? today() : at), others: new Set((await given.insideNow(one)).map(({ person }) => person)).size, ...(goes === undefined ? {} : { 'bin at': goes }), whose }
    }
    const whoseGroup = (name: string): Whose => { const its = groups.inCharge(name); return isOf(its?.person ?? '', its?.called) }
    const ofGroupNow = async (name: string): Promise<ListedOwn> => { const { may: _may, ...its } = ofGroups(name, ''), whose = groups.inCharge(name); return { ...its, ...(whose === undefined ? {} : { whose }) } }
    const answer = await cut([
      ...groups.names().map(name => ({ name: groupName(name), tells: () => ofGroupNow(name) })),
      ...groups.inBin().map(name => ({ name: groupName(name), tells: async (): Promise<ListedBin> => ({ ...groupInBin(name), whose: whoseGroup(name) }) })),
      // One that is still being started has no scenario yet.
      ...[...known.values()].filter(({ scenario }) => scenario !== '').map(one => ({ name: rights.binOf(nameOfSession(one)) === undefined ? one.name : nameOfSession(one), tells: () => ofSession(one) })),
      ...[...grouped(definitions.names('agent', true)).values()].map(inNumbers).map(fulls => ({ name: fulls.at(-1)!, tells: async (): Promise<ListedOwn> => { const { bytes, at } = await definitions.sizeOf(fulls); return { name: fulls.at(-1)!, bytes, last: inText(at), numbers: fulls.length, whose: whoseIs(fulls[0]!) } } })),
      // What goes by the same name as something that is there still is told beside it, under the name with no number.
      ...listedInBin(await keptInBin('agent')).map(({ name, all, its }) => ({ name, tells: async (): Promise<ListedBin> => ({ ...its(), numbers: all.length, whose: whoseIs(name) }) })),
    ], after)
    return answer.done && after === undefined ? { ...answer, tells: await given.numbers() } : answer
  }

  const noneThere = (name: string): Refused => no('name', `There is nothing called ${name} in your bin.`, 'Look at what lies there: {"do": "look", "all": "bin"}.')
  /** Whether a definition is what was asked for: with a number that one, and with none every number of the name. */
  const isAsked = (asked: string) => (full: string): boolean => (asked.includes('#') ? full === asked : plain(full) === asked)

  const ofKept = async (who: Proven, { name, action, tried }: NameMessage<BinAction>): Promise<Answer> => {
    const isMine = given.kept.mayUse(name, personOf(who)) === 'in charge', may = isMine || who.administers !== undefined
    if (action === 'bring back') return given.kept.inTurn(plain(name), async () => {
      const all = may ? inNumbers((await keptInBin(name.split('/').slice(0, 2).join('/'), isAsked(name))).map(({ full }) => full)) : []
      if (all.length === 0) return noneThere(name)
      // Others have the name: what comes back goes to them too, and what lies in it. Where whoever looks after the server brings it back, it is for whoever keeps it to give.
      const shows = await given.kept.comesBack(plain(name), all, isMine ? personOf(who) : name.split('/')[1]!)
      const closes = 'done' in shows, stood = definitions.names(plain(name), true).some(full => plain(full) === plain(name))
      // While a number of it stands, whoever is in charge can take it back from the others first. With none there, it comes back closed.
      if (closes && stood) return shows
      if (tried !== true) { if (closes) await rights.drop(plain(name)); await definitions.bringBack(all) }
      const newest = [...definitions.names(plain(name), true), ...all].filter(full => plain(full) === plain(name)), stands = inNumbers(newest).at(-1)!
      return { done: true, told: `${plain(name)} is back.${all.includes(stands) ? '' : ` ${stands} was kept under this name since, and stays the newest. What came back is ${all.at(-1)!}.`}${closes ? ` It is open to nobody else now: ${shows.why}` : shows.length === 0 ? '' : ` Those who can use it see ${shows.map(inQuotes).join(', ')} in it too.`}` }
    })
    const all = may ? definitions.names(plain(name), true).filter(isAsked(name)) : []
    if (all.length === 0) return no('name', `There is no definition ${name} that is yours to take away.`, 'Look with "all": "mine" to see what you kept.')
    if (tried !== true) for (const full of all) await definitions.takeAway(full)
    if (!isMine && tried !== true) given.tell(`${written(who)}, who looks after this server, laid ${name} in the bin`)
    return { done: true, told: `${name} lies in the bin ${forSoLong(limits.binsFor)}: "bring back" brings it back${isMine ? '' : ', and whoever keeps it can do that too'}. What runs with it, or was made of it, goes on.` }
  }

  const ofSession = (who: Proven, { name: full, action, tried }: NameMessage<BinAction>): Promise<Answer> => {
    const name = full.slice('session/'.length), one = known.get(name), none = no('name', `There is no session ${name}.`, 'Look with "all": "mine" to find your sessions, and with "all": "bin" for those you took away.')
    if (one === undefined) return Promise.resolve(none)
    return given.inTurn(one, async () => {
      const lies = rights.binOf(full), isInBin = lies !== undefined, theirs = isTheirs(one, who), looksAfter = !theirs && who.administers !== undefined
      // Whether there is such a session is told to those alone who come in.
      if (!theirs && !looksAfter) return isInBin || !mayComeIn(given.hasIn(one, personOf(who))) ? none
        : no('role', who.sort === 'ai' ? 'An AI takes away only a session it started itself.' : 'A session is taken away by a person who is in charge of it.', who.sort === 'ai' ? 'Tell the person you come for.' : 'Tell whoever is in charge.')
      if (action === 'take out') return isInBin ? no('name', 'It lies in the bin already.', '"bring back" brings it back.') : lays(one, who, looksAfter, tried)
      if (!isInBin) return noneThere(full)
      // Whoever was in it when it was laid there may have held it for a moment longer.
      if (one.held !== undefined) return no('server', 'It is still coming to rest.', 'Try again in a minute.')
      if (action === 'end') {
        if (looksAfter && who.administers !== 'always') return no('role', 'You look after this server for a time, and end nothing for good.', 'Leave it: it goes by itself once its time in the bin is over.')
        if (who.sort === 'ai') return no('role', 'An AI ends no session.', 'Tell the person you come for. It goes by itself once its time in the bin is over.')
        if (tried !== true) {
          await given.forget(one)
          if (looksAfter) given.tell(`${written(who)}, who looks after this server, ended the session ${one.name} for good`)
        }
        return { done: true, told: 'It is gone for good, with all it kept for itself.' }
      }
      if (lies.by === ADMINISTRATOR && who.administers === undefined) return no('role', 'Whoever looks after this server laid it there, and only they bring it back.', 'Ask them.')
      const not = given.isFull()
      if (not !== undefined) return not
      // It rests from now on, and not from before it was taken away: else it would go back at once.
      if (tried !== true) await definitions.touch(full, today()), await rights.lay(full, undefined)
      return { done: true, told: 'It is back, with everybody who had a role in it.' }
    })
  }
  /** A group goes into the bin, and is brought back from there. While it lies there nobody is in it, and what is open to it is open to none of them by it. */
  const ofGroupItself = (who: Proven, { name: full, action, tried }: NameMessage<BinAction>): Promise<Answer> => {
    const name = full.slice(groupName('').length)
    return groups.inTurn(name, async () => {
      const lies = groups.binOf(name), isTheirs = lies === undefined ? who.sort === 'person' && groups.hasIn(name, who.name).word === 'in charge' : wasInCharge(name, who), looksAfter = !isTheirs && who.administers !== undefined
      if (lies === undefined && !groups.names().includes(name)) return noGroup(name)
      if (!isTheirs && !looksAfter) return lies !== undefined || groups.hasIn(name, personOf(who)).word === undefined ? noGroup(name) : no('role', 'A group is taken away by a person who is in charge of it.', who.sort === 'ai' ? 'Tell the person you come for.' : 'Tell whoever is in charge.')
      if (action === 'take out' && lies !== undefined) return no('name', 'It lies in the bin already.', '"bring back" brings it back.')
      if (action === 'bring back' && lies === undefined) return noneThere(full)
      if (lies?.by === ADMINISTRATOR && who.administers === undefined) return no('role', 'Whoever looks after this server laid it there, and only they bring it back.', 'Ask them.')
      const people = groups.many(name)
      if (tried !== true) try { await groups.lay(name, action === 'take out' ? { at: inText(today()), by: looksAfter ? ADMINISTRATOR : written(who) } : undefined) } catch (failure) {
        given.tell(`the group ${name} could not be laid in the bin or brought back: ${String(failure)}`)
        return no('server', 'It could not be written, and nothing was changed.', 'Try again in a while.')
      }
      if (looksAfter && tried !== true) given.tell(`${written(who)}, who looks after this server, ${action === 'take out' ? 'laid' : 'brought back'} the group ${name}${action === 'take out' ? ' in the bin' : ''}`)
      return { done: true, told: action === 'take out' ? `The group lies in the bin ${forSoLong(limits.binsFor)}: "bring back" brings it back as it was. ${people === 1 ? 'Nobody else was in it.' : `${people} people were in it, and have nothing by it now.`}` : 'The group is back, with everybody who was in it, and with what is open to it.' }
    })
  }
  const lays = async (one: Known, who: Proven, looksAfter: boolean, tried?: true): Promise<Answer> => {
    const others = (await given.agentsNow(one)).filter(agent => agent !== written(who)), persons = [...new Set((await given.insideNow(one)).map(({ person }) => person))].filter(person => person !== personOf(who))
    if (who.sort === 'ai' && others.length > 0) return no('role', 'An AI takes away no session in which somebody else has a role.', 'Tell the person you come for.')
    const names = persons.map(person => given.calledIn(one, person) ?? person), puts = names.length === 0 ? '' : ` ${names.join(', ')} ${names.length === 1 ? 'has' : 'have'} a role in it, and cannot go on.`
    if (rights.of(nameOfSession(one)) === 'unread') return no('server', 'The file that says who may come into it cannot be read by this release, and is left as it is.', 'Say anew who may come in, under "Who is in". Then take it out.')
    if (tried !== true) {
      // The door first: whoever is put out by its rest does not come in again and wake it.
      try { await rights.lay(nameOfSession(one), { at: inText(today()), by: looksAfter ? ADMINISTRATOR : written(who) }) }
      catch (failure) { given.tell(`the session ${one.name} could not be laid in the bin: ${String(failure)}`); return no('server', 'It could not be written, and nothing was changed.', 'Try again in a while.') }
      const session = await one.held?.catch(() => undefined)
      if (session !== undefined) try { await session.rest(); await given.settle(one, session) } catch (failure) {
        await rights.lay(nameOfSession(one), undefined)
        given.tell(`the session ${one.name} was to lie in the bin, and could not be written to rest: ${String(failure)}`)
        return no('server', 'What it is now could not be written, and it stays where it is.', 'Try again in a while, or end it.')
      }
      if (looksAfter) given.tell(`${written(who)}, who looks after this server, laid the session ${one.name} in the bin`)
    }
    return { done: true, told: `It lies in the bin ${forSoLong(limits.binsFor)}: "bring back" brings it back as it was.${puts}` }
  }

  return {
    restedSince,
    /** Whether whoever comes is to be told where a session lies. */
    whereItLies: (one: Known, who: Proven): Refused =>
      (isTheirs(one, who) ? no('name', 'This session lies in the bin.', `Bring it back first: {"do": "request", "name": "session/${one.name}", "action": "bring back"}.`)
        : no('name', `There is no session ${one.name}.`, 'Look with no "session" to find your sessions.')),
    ofGroup,
    look: (who: Proven, which: 'mine' | 'bin' | 'everything', after?: string): Promise<Answer> => ({ mine, bin, everything })[which](who, after),
    request: (who: Proven, sent: NameMessage<BinAction>): Promise<Answer> => (isGroupName(sent.name) ? ofGroupItself(who, sent) : sent.name.startsWith('session/') ? ofSession(who, sent) : ofKept(who, sent)),
  }
}
