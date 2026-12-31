// The actions `take in` and `take out` (77), `take` and `leave` (41 to 53).

import { type Did, type Doing, growing, overIn, refusedFor, wasTold } from './change.ts'
import { type Copy, type InCopy, type RoleInCopy, dropFrom, putIn, takesNot, within } from './copy.ts'
import { same, tidy } from './data.ts'
import { carriesAll } from './engines.ts'
import type { Answer, Refused, Use } from './form.ts'
import { type Grown, grow } from './grow.ts'
import { type Inside, comes } from './inside.ts'
import { takenOut } from './keep.ts'
import { AROUND, mayNot, no } from './limits.ts'
import { type Has, type May, isAtLeast } from './may.ts'
import type { TakeIn } from './messages.ts'
import { fullName, inScenario, isIn, keptOut, lastPart, nameFrom, plainName, readAgent, scenarioOf } from './names.ts'
import { nearIn } from './near.ts'
import { rightsOf, withNames } from './rights.ts'

/** Whether a component can be taken into this one: a scenario is a component that contains components (15), and so is an engine that
 *  moves some, which may be in it (24). */
export const isScenario = (here: InCopy): boolean => here.name === '/' || here.definition.contains !== undefined
  || here.definition.takes !== undefined || here.contains.length > 0 || (here.engine?.moves.length ?? 0) > 0

export const takeIn = async (doing: Doing, here: InCopy, sent: TakeIn): Promise<Refused | Did> => {
  const { on, rights } = doing, { name, component, ...use } = sent, full = inScenario(here.name, name)
  if (!isScenario(here)) return no('data', `${here.name} is no scenario: its definition contains nothing.`, 'Take it in, in the scenario around it.')
  if (on.copy.has(full)) return no('name', `${full} is there already.`, 'Give it another name, or set it.')
  if (component !== undefined) return moveIn(doing, here, full, component, Object.keys(use))
  if (use.of === undefined) return no('data', `${full} is not there, and what was sent says no "of".`, 'Say which definition it is of.')
  if (use.session !== undefined) return no('data', '"session" is said of "/" only.', 'Send it with no "session".')
  const grown = await grownAgain(doing, full, use)
  if ('done' in grown) return grown
  const root = grown.here[0]
  if (grown.refused.length > 0 || root === undefined) return refusedFor(() => true, grown.refused)
  const not = takesNot(here, root.ofs)
  if (not !== undefined) return no('data', `${not}.`, 'Take in one of these.')
  putIn(on.copy, grown.here)
  const over = overIn(on.copy, rights, grown.here.map(one => [one, undefined]), 'Take it in from a role that has as much.')
  if (over !== undefined) return over
  return { now: { ...use, of: root.of }, was: null, ...(grown.told.length > 0
    ? { told: grown.told.map(one => `${one.component}: ${one.why}.`).join(' ') } : {}) }
}

/** A component of this session enters as it is, under another name or elsewhere: with its variables and whoever has a role in it. Every
 *  name that led somewhere leads there still (51), but the places of a role, which stay as they are written (44). */
const moveIn = async ({ on, rights }: Doing, here: InCopy, full: string, component: string, more: readonly string[]): Promise<Refused | Did> => {
  const { copy } = on
  if (more.length > 0) return no('data', `${component} enters as it is: nothing else is sent with "component".`,
    'Take it in, then set what is to differ.')
  if (!rights.sees(component)) return mayNot(rights.role, 'see', component)
  const moved = copy.get(component)
  if (moved === undefined) return no('name', `There is no component ${component}.`, AROUND)
  if (!rights.changes(component)) return mayNot(rights.role, 'change', component)
  if (isIn(here.name, component)) return no('data', `${component} cannot be taken into itself.`, 'Take it into another scenario.')
  const takenNot = takesNot(here, moved.ofs)
  if (takenNot !== undefined) return no('data', `${takenNot}.`, 'Take in one of these.')
  // An engine that gets another name starts anew on all it carried.
  const not = (await carriesAll(on, within(copy, component).filter(one => one.engine).map(one => one.name)))[0]
  if (not !== undefined) return no('engine', `The engine ${not.engine} cannot be moved: ${not.why}`, 'Try again, or take it in from the definitions.')
  const goesTo = (name: string): string => { const [at = '', ...rest] = name.split('.'); return isIn(at, component)
    ? [full + at.slice(component.length), ...rest].join('.') : name }
  const anew = (one: InCopy): InCopy => {
    const old = scenarioOf(one.name) ?? '/', name = goesTo(one.name), scenario = scenarioOf(name) ?? '/'
    const leads = (written: string): string => {
      const to = fullName(old, written)
      return to === undefined || fullName(scenario, written) === goesTo(to) ? written : nameFrom(scenario, goesTo(to))
    }
    const parameters = withNames(one.definition.parameters, one.parameters, leads), connected = one.connected.map(leads), link = one.link
      && { ...one.link, to: leads(one.link.to) }
    if (name === one.name) return same([link, connected, parameters], [one.link, one.connected, one.parameters]) ? one : tidy<InCopy>({ ...one, parameters, connected, link })
    const { runs: _runs, ...rest } = one
    return tidy<InCopy>({ ...rest, name, parameters, connected, link, engine: one.engine && { ...one.engine, left: true } })
  }
  const all = within(copy, component), stay = [...copy.all()].filter(one => !isIn(one.name, component)), now = all.map(anew)
  const led = stay.flatMap(one => { const after = anew(one); return after === one ? [] : [{ one, after }] })
  dropFrom(copy, component)
  putIn(copy, now)
  for (const { one, after } of led) copy.put({ ...after, contains: copy.get(one.name)!.contains })
  const over = overIn(copy, rights, [...now.map(one => [one, undefined] as const), ...led.map(({ one, after }) => [after, one] as const)],
    'Take it in from a role that has as much.')
  return over ?? { now: { of: moved.of }, was: null,
    told: `${component} is ${full} now, as it is. To take that back, take in ${full} as "component" where it was.` }
}
/** What follows once a component has another name for good: the lines of its logs go with it, and who last looked from its roles. */
export const goneTo = (on: Inside, component: string, full: string): void => {
  for (const one of within(on.copy, full)) {
    const old = component + one.name.slice(full.length)
    if (one.engine !== undefined) { const lines = on.logs.read(old); if (lines.length > 0) on.logs.add(one.name, lines); on.logs.drop(old) }
    for (const agent of one.role?.['taken by'] ?? []) on.lastFrom.set(`${one.name}\n${agent}`, on.lastFrom.get(`${old}\n${agent}`) ?? on.real)
  }
}

export const takeOut = async (doing: Doing, here: InCopy): Promise<Refused | Did> => {
  const { on } = doing
  if (here.name === '/') return no('data', '"/" is not taken out.', 'To have nothing left of the session, request "end".')
  const taken = within(on.copy, here.name).find(one => one.role?.['taken by'].length)
  if (taken !== undefined) return no('role', `The role ${taken.name} is taken: a role that is taken is not taken out.`,
    'Let whoever has it leave first.')
  const { was, told } = await keepsOut(doing, here)
  dropFrom(on.copy, here.name)
  return { now: null, was: { name: lastPart(here.name), ...was }, ...(told === '' ? {} : { told }) }
}
/** The session keeps what a component is that goes, with what its engines carry: "was" says the name it is kept under. */
export const keepsOut = async (doing: Doing, here: InCopy): Promise<{ readonly was: Use; readonly told: string }> => {
  const { on } = doing, told = await withCarried(on, here.name), as = `session/${on.name}/taken out ${on.count + 1}${doing.out.length === 0 ? '' : ` ${doing.out.length + 1}`}`
  doing.out.push(await takenOut(on, here.name, as, (one, use) => wasTold(doing, one, use, true)))
  // A definition says no link and no connections of its own: they stand beside the name.
  const beside = wasTold(doing, here, tidy<Use>({ at: here.at, link: here.link, connected: here.connected.length > 0 ? here.connected : undefined }))
  return { was: { ...beside, of: as }, told }
}
/** What was sent, grown. What this session took out is the component it was, and is not of what was kept: that is let go of in time. */
export const grownAgain = async (doing: Doing, full: string, use: Use): Promise<Grown | Refused> => {
  const { of, ...more } = use, isOut = full !== '/' && keptOut(of!) === doing.on.name, out = isOut ? await doing.on.reader.read(of!) : undefined
  if (isOut && out === undefined) return no('name', `there is no definition ${of}: what was taken out is kept for a while, and no longer.`, 'Take it in from its definition.')
  return grow(out === undefined ? growing(doing) : { ...growing(doing), from: out }, full, out === undefined ? use : more)
}

/** What the engines in a component carry goes along in what it was (39). One that cannot give it holds nothing up: that is told. */
const withCarried = async (on: Inside, name: string): Promise<string> => {
  const engines = within(on.copy, name).filter(one => one.engine !== undefined), not = [...engines.flatMap(({ name: engine, engine: own }) =>
    (own!.stands === undefined ? [] : [{ engine, why: `it stands: ${own!.stands.why}` }])), ...await carriesAll(on, engines.map(one => one.name))]
  return not.map(({ engine, why }) => `What ${engine} carried is not in what was: ${why.replace(/\.$/, '')}.`).join(' ')
}

const ROLES = 'Look at the session with no "from" to see its roles.'
/** What a person or an AI may in the session now. */
export const mayOf = (on: Inside, agent: string): Has => on.given.may?.(agent, plainName(on.copy.get('/')!.of)) ?? { word: agent === on.startedBy ? 'in charge' : 'change', roles: [] }
/** Whether an agent says who comes in and ends the session: a person, never an AI. */
export const isInCharge = (on: Inside, agent: string): boolean => readAgent(agent)?.is === 'person' && mayOf(on, agent).word === 'in charge'
/** What one has to be let in for to take a role: `change` where it leads, which is where it may change the scenario it is in, and where it sees such a scenario
 *  whole, with all that whoever leads does; else `use`. */
export const needs = (copy: Copy, role: InCopy): May => {
  const leads = (one: InCopy): boolean => rightsOf(one).changes(scenarioOf(one.name) ?? '/'), { sees } = rightsOf(role)
  return leads(role) || nearIn(copy).roles.some(name => sees(scenarioOf(name) ?? '/') && leads(copy.get(name)!)) ? 'change' : 'use'
}
/** Why the rights of an agent do not let it have a role, whoever the role is for. An engine comes from inside: it needs none. */
export const notByRight = (on: Inside, here: InCopy, by: string): Refused | undefined => {
  const who = readAgent(by)!, forWhom = here.role!.for
  if (who.is === 'engine') return undefined
  const has = mayOf(on, by), isOnlyForStarter = (forWhom.length === 0 || forWhom.includes('whoever started')) && !forWhom.includes(who.is) && !forWhom.includes(by)
  if (isOnlyForStarter && by !== on.startedBy && !isInCharge(on, by)) return no('role', `The role ${here.name} is for whoever is in charge.`, 'Take a role that is for you, or tell whoever is in charge.')
  return has.roles.includes(here.name) || isAtLeast(has, needs(on.copy, here)) ? undefined
    : no('role', `You may not take the role ${here.name}.`, 'Take another, or tell whoever is in charge: they can let you have it.')
}
/** Whether a role is for this agent: for its sort, for it by its written name, or for whoever started, and so for a person in charge: an AI that comes for
 *  that person is not that person (84). An engine takes a role only in the scenario it is in (31). And its rights let it. */
export const notFor = (on: Inside, here: InCopy, by: string): Refused | undefined => {
  const { name, role } = here
  const forWhom = role!.for.length > 0 ? role!.for : ['whoever started'], who = readAgent(by)!
  if (!(forWhom.includes(who.is) || forWhom.includes(by) || (forWhom.includes('whoever started') && (by === on.startedBy || isInCharge(on, by)))))
    return no('role', `The role ${name} is not for you: it is for ${forWhom.join(', ')}.`,
      'Take a role that is for you, or tell whoever gave you the task.')
  return who.is === 'engine' && scenarioOf(who.name) !== scenarioOf(name)
    ? no('role', `The engine ${who.name} takes a role only in the scenario it is in.`, 'Put the role beside the engine.') : notByRight(on, here, by)
}
/** Whoever has a role that their rights do not let them have any more is let go from it, and told so. */
export const letGoByRights = (on: Inside): void => {
  for (const role of nearIn(on.copy).roles) {
    const here = on.copy.get(role)!, has = here.role!['taken by'], stay = has.filter(agent => notByRight(on, here, agent) === undefined)
    for (const agent of has) if (!stay.includes(agent)) on.lost.set(`${role}\n${agent}`, { may: true })
    if (stay.length < has.length) on.copy.put({ ...here, role: { ...here.role!, 'taken by': stay } })
  }
}
/** Whether an agent may have a role beside those who have it, or has it. */
export const hasRoom = (role: RoleInCopy, by: string): boolean =>
  role['taken by'].includes(by) || role['taken by'].length < (role['at most'] ?? Infinity)
export const take = (on: Inside, by: string, name: string, tried: boolean): Answer => {
  const here = on.copy.get(name), role = here?.role
  // The same words whether nothing is there or no role: with no role an agent sees roles, and nothing else (48, 86).
  if (role === undefined) return no('name', `There is no role ${name}.`, ROLES)
  const not = notFor(on, here!, by)
  if (not !== undefined) return not
  const has = role['taken by'].includes(by)
  if (!hasRoom(role, by))
    return no('role', `The role ${name} is taken: at most ${role['at most']} ${role['at most'] === 1 ? 'agent has' : 'agents have'} it at once.`, 'Wait until it is left, or take another role.')
  if (!tried) {
    if (!has) on.copy.put({ ...here!, role: { ...role, 'taken by': [...role['taken by'], by] } })
    comes(on, name, by)
  }
  // What is written down of what is requested from the role, and who may read it (64).
  return { done: true, told: `You ${tried ? 'can take' : 'have taken'} ${name}. Every request from it is written down as a line, with your name and this role. Whoever has a role that sees the component a line is of, and this role, may read it.` }
}
/** An agent leaves a role; or, from a role that may change that role, another agent is let go (53). */
export const leave = (on: Inside, by: string, name: string, tried: boolean, who = by, from?: string, mayChange = false): Answer => {
  const here = on.copy.get(name), role = here?.role
  if (who !== by && !mayChange) return no('role', `Another agent is let go from ${name} only from a role that may change it.`,
    'Send "from" with such a role, or tell whoever gave you the task.')
  if (who !== by && readAgent(by)?.is === 'ai') return no('role', 'An AI lets nobody else go.', 'Tell whoever is in charge of the session.')
  if (role === undefined) return no('name', `There is no role ${name}.`, ROLES)
  if (!role['taken by'].includes(who)) return who === by
    ? no('role', `You have not taken the role ${name}.`, 'Nothing is to be done: you do not have it.')
    : no('role', `${who} has not taken the role ${name}.`, 'Nothing is to be done.')
  if (!tried) {
    on.copy.put({ ...here!, role: { ...role, 'taken by': role['taken by'].filter(agent => agent !== who) } })
    on.lost.set(`${name}\n${who}`, { by, ...(from === undefined ? {} : { from }) })
  }
  return { done: true, told: who === by ? `You ${tried ? 'can leave' : 'have left'} ${name}.`
    : `${who} ${tried ? 'can be' : 'is'} let go from ${name}.` }
}
