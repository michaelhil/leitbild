// Groups of persons. A group is a name with rights of its own, in the same form as those of a session: who is in it stands there, and what is open to it
// says so itself, in a right "group" and its name. No list stands with a person, and none of what a group has.
//
//   {"do": "request", "name": "group", "action": "call", "with": {"called": "Class 2B"}}     a new one; the answer tells its name, made by chance
//   {"do": "request", "name": "group/…", "action": "let in" | "let out" | "nobody new" | "go in" | "call" | "take out" | "bring back"}
//   {"do": "look", "name": "group/…", "rights": true}      who is in it
//   {"do": "look", "name": "group/…"}                      what is open to it
//
// Every other part asks here who is in a group, and no other rule is needed: a right of a group is read as one by which these persons came (`into`).
// A name that somebody can read, as `group/harbour-study`, is given by whoever looks after the server alone: else any visitor could take it first.

import { type Answer, type Has, type NameMessage, type Now, type Proven, type Refused, type Right, CALL, GROUP, groupIn, hasNow, inText, nextChange, no, onlyFor, peopleIn } from '@leitbild/scenario'
import type { ServerLimits } from './limits.ts'
import type { Thing } from './rights.ts'
import type { Called, RightsHeld } from './rights-on-disk.ts'

export const groupName = (name: string): string => `${GROUP}/${name}`
const inOne = (full: string): string => full.slice(GROUP.length + 1)

export type Groups = {
  /** The rights as they are read: beside each of a group, who is in that group now. */
  into(rights: readonly Right[]): readonly Right[]
  /** When one of them begins or ends next, or one of a group that they name: after this time, or after now. */
  nextIn(rights: readonly Right[], from?: number): number
  /** What a person has in a group, by its name of one part: nothing, also where it lies in the bin or there is none. */
  hasIn(name: string, person: string): Has
  /** How many are in it now. */
  many(name: string): number
  calledOf(name: string): string | undefined
  /** Who is in charge, and what they call themselves: also of one in the bin. */
  inCharge(name: string): { readonly person: string; readonly called?: string } | undefined
  /** All that are not in the bin, by their names of one part; and those a person is in. */
  names(): readonly string[]
  of(person: string): readonly string[]
  /** Since when it lies in the bin, and who laid it there. */
  binOf(name: string): ReturnType<RightsHeld['binOf']>
  inBin(): readonly string[]
  lastChange(name: string): string
  thing(name: string): Thing
  call(who: Proven, sent: NameMessage<typeof CALL>): Promise<Answer>
  lay(name: string, bin: { readonly at: string; readonly by: string } | undefined): Promise<void>
  /** A person says what they are called, or that they are called nothing any more. */
  callsAnew(person: string, called: string): void
  /** What lay in the bin for so many real seconds is gone. */
  clear(seconds: number): Promise<void>
  inTurn<T>(name: string, does: () => Promise<T>): Promise<T>
}
/** Said of every group somebody is not in, whether there is one or not. */
export const noGroup = (name: string): Refused => no('name', `There is no group ${name} that you are in.`, 'Look with "all": "mine" for the groups you are in, or open the link somebody sent you.')

export const holdGroups = (given: { readonly rights: RightsHeld; readonly limits: ServerLimits; readonly today: () => number; readonly newName: () => string; readonly tell: (words: string) => void
  /** Called once it is written that somebody came or went: what runs and is open to the group is told. It never fails. */
  readonly changed: (name: string) => Promise<void> }): Groups => {
  const { rights, today } = given, turns = new Map<string, Promise<unknown>>(), visitors = new Map<string, string>()
  const now = (): Now => ({ time: today(), of: '' })
  /** As it is written, also of one in the bin. */
  const written = (name: string): readonly Right[] => { const its = rights.of(groupName(name)); return its === undefined || its === 'unread' ? [] : its }
  /** Of one in the bin, and of one whose file cannot be read: nobody is in it. */
  const linesOf = (name: string): readonly Right[] => (rights.binOf(groupName(name)) !== undefined ? [] : written(name))
  const isThere = (name: string): boolean => linesOf(name).length > 0
  /** Whether a right of anything is for a group of this name, also where the group itself is gone. */
  const isNamed = (name: string): boolean => rights.names().some(full => { const its = rights.of(full); return Array.isArray(its) && (its as readonly Right[]).some(({ who }) => groupIn(who) === name) })
  const all = (): readonly string[] => rights.names().filter(full => full.startsWith(`${GROUP}/`)).map(inOne)
  const names = (): readonly string[] => all().filter(isThere)
  const hasIn: Groups['hasIn'] = (name, person) => hasNow(linesOf(name), person, now())
  const into: Groups['into'] = its => (its.some(({ who }) => groupIn(who) !== undefined) ? its.map(right => { const name = groupIn(right.who); return name === undefined ? right : { ...right, came: peopleIn(linesOf(name), now()) } }) : its)
  const calledOf = (name: string): string | undefined => rights.calledOf(groupName(name))?.called
  const calledIn = (name: string, person: string): string | undefined =>
    (visitors.get(person) ?? rights.calledOf(groupName(name))?.names?.[person] ?? written(name).find(({ who }) => who === `person ${person}`)?.called) || undefined
  const inTurn: Groups['inTurn'] = (name, does) => {
    const its = (turns.get(name) ?? Promise.resolve()).then(does), after = its.catch(() => undefined).then(() => { if (turns.get(name) === after) turns.delete(name) })
    turns.set(name, after)
    return its
  }
  /** What those call themselves who came by a link stands beside the rights: a group is there for months, and the server starts anew in between. */
  const withNames = (name: string, its: readonly Right[], called: string): { readonly rights: readonly Right[]; readonly called: Called } => {
    const came = [...new Set(its.flatMap(right => right.came ?? []))], named = Object.fromEntries(came.flatMap(person => { const is = calledIn(name, person); return is === undefined ? [] : [[person, is]] }))
    return {
      rights: its.map(right => { const person = right.who.startsWith('person ') ? right.who.slice('person '.length) : undefined, { called: _old, ...rest } = right, is = person === undefined ? undefined : calledIn(name, person); return is === undefined ? rest : { ...rest, called: is } }),
      called: { called, names: named },
    }
  }
  const write = async (name: string, its: readonly Right[], called = calledOf(name)!): Promise<void> => {
    const before = peopleIn(linesOf(name), now()), written = withNames(name, its, called)
    await rights.write(groupName(name), written.rights, written.called)
    // Whoever goes has lost all by it before this is answered. Where somebody only comes, nobody waits for the sessions: a whole class joins at once.
    const after = peopleIn(linesOf(name), now()), told = given.changed(name)
    if (before.some(person => !after.includes(person))) await told
  }
  const thing = (name: string): Thing => ({
    name: groupName(name), rights: () => linesOf(name), now, inside: async () => [], needs: async () => undefined, calledIn: person => calledIn(name, person), hasCome: () => false,
    comes: who => { if (who.sort === 'person' && who.called !== undefined) visitors.set(who.name, who.called) },
    shows: async () => [], write: its => write(name, its), inTurn: does => inTurn(name, does), people: () => peopleIn(linesOf(name), now()).length, called: () => calledOf(name),
  })
  return {
    into, hasIn, calledOf, names, thing, inTurn,
    nextIn: (its, from = today()) => Math.min(nextChange(its, from), ...its.flatMap(({ who }) => { const name = groupIn(who); return name === undefined ? [] : [nextChange(linesOf(name), from)] })),
    many: name => peopleIn(linesOf(name), now()).length,
    inCharge: name => { const person = written(name).find(({ may }) => may === 'in charge')?.who.slice('person '.length); if (person === undefined) return undefined; const called = calledIn(name, person); return { person, ...(called === undefined ? {} : { called }) } },
    of: person => names().filter(name => hasIn(name, person).word !== undefined),
    binOf: name => rights.binOf(groupName(name)),
    inBin: () => all().filter(name => rights.binOf(groupName(name)) !== undefined),
    lastChange: name => written(name).map(({ at }) => at).sort().at(-1) ?? inText(0),
    call: async (who, { name: full, with: sent, tried }) => {
      if (who.sort === 'ai') return no('role', 'An AI makes no group, and gives none a name.', 'Tell the person you come for: they do it on their page, under "Yours".')
      const called = sent!.called as string, name = full === GROUP ? given.newName() : inOne(full)
      return inTurn(name, async () => {
        const isNew = !all().includes(name)
        if (!isNew && hasIn(name, who.name).word !== 'in charge') return isThere(name) && hasIn(name, who.name).word !== undefined ? no('role', 'What a group is called is said by whoever is in charge of it.', 'Tell them.') : noGroup(name)
        if (isNew && full !== GROUP && who.administers !== 'always') return noGroup(name)
        // What was open to a group of that name once, and never was closed, would be open to whoever takes the name.
        if (isNew && full !== GROUP && isNamed(name)) return no('name', `There was a group ${name}, and something is open to it still.`, 'Take another name.')
        if (isNew && all().length >= given.limits.groups) return no('limit', `This server holds no more groups: ${given.limits.groups}, with those in the bin. Whoever runs the server can change that.`, 'Use one you have.')
        if (tried !== true) try {
          if (who.called !== undefined) visitors.set(who.name, who.called)
          await write(name, isNew ? onlyFor(who.name, inText(today())) : linesOf(name), called)
        } catch (failure) {
          given.tell(`the group ${name} could not be written: ${String(failure)}`)
          return no('server', 'It could not be written, and nothing was changed.', 'Try again in a while.')
        }
        return { done: true, told: tried === true ? 'It can be done. Nothing was changed.' : isNew ? `The group "${called}" is there, and you are in charge of it. Nobody else is in it yet.` : `It is called "${called}" now.`, ...(tried === true ? {} : { tells: { name: groupName(name) } }) }
      })
    },
    lay: async (name, bin) => { await rights.lay(groupName(name), bin); await given.changed(name) },
    callsAnew: (person, called) => {
      visitors.set(person, called)
      const isOld = (name: string): boolean => written(name).some(right => (right.who === `person ${person}` && (right.called ?? '') !== called) || (right.came?.includes(person) === true && (rights.calledOf(groupName(name))?.names?.[person] ?? '') !== called))
      for (const name of all()) if (isOld(name)) void inTurn(name, async () => {
        const is = calledOf(name)
        if (!isOld(name) || is === undefined) return
        const now = withNames(name, written(name), is)
        await rights.write(groupName(name), now.rights, now.called)
      }).catch((failure: unknown) => given.tell(`what somebody is called in the group ${name} could not be written: ${String(failure)}`))
    },
    clear: async seconds => {
      for (const name of all()) await inTurn(name, async () => { const lies = rights.binOf(groupName(name)); if (lies !== undefined && today() - Date.parse(lies.at) > seconds * 1000) await rights.drop(groupName(name)) })
    },
  }
}
