// Who may use what somebody kept. Its rights lie under its name with no number, as those of a session under the name of the session, and hold for every
// number of it. With none written only whoever keeps it has it. What a thing holds goes with it: a right is asked of the name that somebody says, and of nothing
// that lies inside. So whoever opens a thing has to be in charge of what is closed in it.

import { type Answer, type Definition, type Given, type May, type Now, type Proven, type Refused, type Right, groupIn, hasNow, inText, mayWith, namesIn, no, notForThem, onlyFor, opensAt, othersIn, readAgent, readDefinitionName, whyNotIn } from '@leitbild/scenario'
import type { DefinitionsHeld } from '../scenarios/store.ts'
import type { Groups } from './groups.ts'
import { type Thing, inQuotes } from './rights.ts'
import type { RightsHeld } from './rights-on-disk.ts'

export const plain = (name: string): string => readDefinitionName(name)?.name ?? name
const keptBy = (name: string): string => name.split('/')[1]!

export type KeptRights = {
  /** What a person may with a definition of any name: those of people are for everybody. No person: anybody. */
  mayUse(name: string, person: string | undefined): May | undefined
  readonly others: NonNullable<Given['may with']>
  rightsOf(name: string): readonly Right[]
  /** What is in these definitions, and is not for them, each once by its name with no number. */
  notFor(names: readonly string[], person: string | undefined): Promise<readonly string[]>
  /** The names of others' things that this person may use, or was let in to by name or by a link (`isNamed`). What is open to a group they are in stands with the group. */
  openTo(person: string, isNamed?: true): readonly string[]
  /** Whether a list or a search names it to this person: what is their own, what they or a group they are in were let in to, and what somebody who had signed in opened to everybody. */
  isListed(name: string, person: string): boolean
  /** What whoever kept it calls themselves, of what somebody else kept: it is never taken for one that is for everybody from the beginning. */
  by(name: string, person: string): string | undefined
  /** Whether this definition, by its name and number, lies in something of their own, or in something of somebody else that the person may use. */
  liesInOpen(full: string, person: string): Promise<boolean>
  /** Why a person has not what they name, where they have a right that begins later or is over. */
  whyNone(name: string, person: string): Refused | undefined
  mayKeep(definition: Definition, agent: string, keeper: string): Promise<Refused | string | undefined>
  /** What goes to those who have a name when these numbers of it are there again. Refused: it is not for `by` to give. */
  comesBack(name: string, fulls: readonly string[], by: string): Promise<Refused | readonly string[]>
  /** Whether a link of this name has this secret. */
  hasLink(name: string, secret: string): boolean
  /** A person says what they are called, or that they are called nothing any more: it is told so wherever they are named. */
  callsAnew(person: string, called: string): void
  thing(name: string): Thing
  /** One after the other, for each name: what is kept under it, and who may. */
  inTurn<T>(name: string, does: () => Promise<T>): Promise<T>
  /** Something is kept under the name. Where nothing is there but what lies in the bin, it is a new thing, and nobody else has it: once it is kept, and not where it is refused. */
  keeps(name: string, isTried: boolean, does: () => Promise<Answer>): Promise<Answer>
  /** Rights of what is gone. */
  clear(): Promise<void>
}
export const keptRights = ({ definitions, rights, groups, today, tell }: { readonly definitions: DefinitionsHeld; readonly rights: RightsHeld; readonly groups: Groups; readonly today: () => number; readonly tell: (words: string) => void }): KeptRights => {
  const turns = new Map<string, Promise<unknown>>(), visitors = new Map<string, string | undefined>(), anew = new Set<string>()
  /** What lies in each of what was kept, by name and number: what is written under a number is never written again. */
  const inside = new Map<string, ReadonlySet<string>>()
  const now = (): Now => ({ time: today(), of: '' })
  const rightsOf: KeptRights['rightsOf'] = name => { const its = anew.has(plain(name)) ? undefined : rights.of(plain(name)); return its === undefined || its === 'unread' ? onlyFor(keptBy(name), inText(0)) : groups.into(its) }
  /** With no number, or with one that does not lie in the bin. */
  const isThere = (name: string): boolean => !name.includes('#') || definitions.names(plain(name), true).includes(name)
  /** What lies in the bin is there for those alone who can bring it back. */
  const others: KeptRights['others'] = (name, person = '') => { const { word } = hasNow(rightsOf(name), person, now()); return word === undefined || word === 'in charge' || isThere(name) ? word : undefined }
  const mayUse: KeptRights['mayUse'] = (name, person) => mayWith(name, person, others)
  const numbersOf = (name: string): readonly string[] => definitions.names(name, true).filter(full => plain(full) === name)
  /** A number that lies in the bin is gone into, though its name is for them: what it has in it need not be. `of`: they have that name, or will have it. */
  const closedIn = async (names: readonly string[], person: string | undefined, of?: string): Promise<readonly string[]> => {
    const has = (name: string): boolean => plain(name) === of || mayUse(plain(name), person) !== undefined
    return [...new Set((await notForThem(definitions, names, name => has(name) && isThere(name))).map(({ name }) => name).filter(name => !has(name)).map(plain))]
  }
  const notFor: KeptRights['notFor'] = (names, person) => closedIn(names, person)
  /** Somebody else's that is closed is opened by nobody but them. */
  const notTheirs = (names: readonly string[], by: string): Refused | undefined => {
    const name = names.find(name => mayUse(name, by) !== 'in charge'), whose = name === undefined ? undefined : calledIn(name, keptBy(name))
    return name === undefined ? undefined : no('role', `It has ${inQuotes(name)} in it, which ${whose ?? 'somebody else'} keeps, and not for all whom this is for.`, 'Whoever keeps that can open it too. Or have this without it, or only for those who may use both.')
  }
  const calledIn = (name: string, person: string): string | undefined => (visitors.get(person) ?? rightsOf(name).find(right => right.who === `person ${person}`)?.called) || undefined
  const inTurn: KeptRights['inTurn'] = (name, does) => {
    const its = (turns.get(name) ?? Promise.resolve()).then(does), after = its.catch(() => undefined).then(() => { if (turns.get(name) === after) turns.delete(name) })
    turns.set(name, after)
    return its
  }
  /** Let in themselves, by name or by a link, and not as everybody is. */
  const wasLetIn = (name: string, person: string): boolean => rightsOf(name).some(right => right.who === `person ${person}` || (groupIn(right.who) === undefined && right.came?.includes(person) === true))
  const openTo: KeptRights['openTo'] = (person, isNamed) => {
    const there = new Set(definitions.names('agent', true).map(plain))
    return rights.names().filter(name => there.has(name) && keptBy(name) !== person && mayUse(name, person) !== undefined && (isNamed === undefined || wasLetIn(name, person)))
  }
  const insideOf = async (full: string): Promise<ReadonlySet<string>> => {
    const known = inside.get(full)
    if (known !== undefined) return known
    const its = new Set((await notForThem(definitions, [full], () => false)).map(({ name }) => name))
    inside.set(full, its)
    return its
  }
  /** What would go to those who have the name, or will have it, with these definitions. Undefined: nobody else has it. */
  const goesAlong = async (name: string, names: readonly string[], keeper: string): Promise<readonly string[] | undefined> => {
    const to = othersIn(rightsOf(name), keeper, now())
    return to.length === 0 ? undefined : [...new Set((await Promise.all((to === 'anybody' ? [undefined] : to).map(person => closedIn(names, person, name)))).flat())]
  }
  const thing = (name: string): Thing => ({
    name, now, rights: () => rightsOf(name), inside: async () => [], needs: async () => undefined, calledIn: person => calledIn(name, person), hasCome: person => visitors.has(person),
    comes: who => { if (who.sort === 'person') visitors.set(who.name, who.called ?? visitors.get(who.name)) },
    inTurn: does => inTurn(name, does),
    write: its => rights.write(name, its.map(right => { const called = right.called ?? (right.who.startsWith('person ') ? calledIn(name, right.who.slice('person '.length)) : undefined); return called === undefined ? right : { ...right, called } })),
    shows: async (person, by) => {
      if (mayUse(name, person) !== undefined) return []
      const all = (await notFor(numbersOf(name), person)).filter(one => one !== name)
      return notTheirs(all, by) ?? all
    },
  })
  return {
    mayUse, others, rightsOf, notFor, openTo, thing, inTurn,
    comesBack: async (name, fulls, by) => { const all = await goesAlong(name, fulls, by) ?? []; return notTheirs(all, by) ?? all },
    hasLink: (name, secret) => rightsOf(name).some(({ who }) => who === `link ${secret}`),
    callsAnew: (person, called) => {
      if (visitors.has(person)) visitors.set(person, called)
      const isOld = (right: Right): boolean => right.who === `person ${person}` && right.called !== undefined && right.called !== called
      for (const name of rights.names()) if (name.startsWith('agent/') && rightsOf(name).some(isOld)) void inTurn(name, async () => {
        const its = rights.of(name)
        if (its !== undefined && its !== 'unread' && its.some(isOld)) await rights.write(name, its.map(right => { if (!isOld(right)) return right; const { called: _old, ...rest } = right; return { ...rest, ...(called === '' ? {} : { called }) } }))
      }).catch((failure: unknown) => tell(`what somebody is called in the rights of ${name} could not be written: ${String(failure)}`))
    },
    isListed: (name, person) => mayUse(name, person) !== undefined && (!name.startsWith('agent/') || keptBy(name) === person || wasLetIn(name, person) || rightsOf(name).some(({ who, signed, came }) => (who === 'everybody' && signed === true) || (groupIn(who) !== undefined && came?.includes(person) === true))),
    by: (name, person) => (!name.startsWith('agent/') || keptBy(name) === person ? undefined : calledIn(name, keptBy(name)) ?? 'somebody who gave no name'),
    liesInOpen: async (full, person) => {
      const open = new Set(openTo(person))
      for (const one of definitions.names('agent', true)) if ((keptBy(one) === person || open.has(plain(one))) && (await insideOf(one)).has(full)) return true
      return false
    },
    whyNone: (name, person) => {
      if (!name.startsWith('agent/') || definitions.find(name) === undefined) return undefined
      const why = whyNotIn(rightsOf(name), person, now())
      return typeof why !== 'object' ? undefined : 'opens' in why ? no('role', opensAt(why.opens), 'Come back then.') : no('role', `It was open to you until ${why.ended}.`, 'Ask whoever sent it to you.')
    },
    mayKeep: async ({ name, ...more }, agent, keeper) => {
      const all = await goesAlong(name, namesIn({ name, ...more }), keeper)
      if (all === undefined) return undefined
      if (readAgent(agent)?.is === 'ai') return no('role', `An AI shows nothing to others, and ${inQuotes(name)} is open to others.`, 'Keep it under another name: the person you come for opens it.')
      return notTheirs(all, keeper) ?? `It is open to others: they have this one now${all.length === 0 ? '' : `, with ${all.map(inQuotes).join(', ')}, which lies in it`}.`
    },
    keeps: (name, isTried, does) => inTurn(name, async () => {
      if (numbersOf(name).length > 0) return does()
      anew.add(name)
      let isOver = false
      try {
        const answer = await does()
        // Should they not go from the disk, the name stays closed while this server runs, and nobody has by them what is new.
        if (answer.done && !isTried) await rights.drop(name)
        isOver = true
        return answer
      } finally { if (isOver || numbersOf(name).length === 0) anew.delete(name) }
    }),
    clear: async () => {
      const there = new Set(definitions.names('agent', true))
      for (const full of inside.keys()) if (!there.has(full)) inside.delete(full)
      const inBin = new Set(definitions.inBin('agent').map(plain))
      for (const name of rights.names()) if (name.startsWith('agent/') && numbersOf(name).length === 0 && !inBin.has(name)) await inTurn(name, async () => { if (numbersOf(name).length === 0) await rights.drop(name) })
    },
  }
}
