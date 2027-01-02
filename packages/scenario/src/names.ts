// A name: of a definition, of a component in a session, of an agent. The rule of names stands here once.

import { type Check, firstPlace, held } from './data.ts'

const PART = /^[a-z0-9](?:[a-z0-9]|[ -](?=[a-z0-9])){0,63}$/
/** One part of a name: 1 to 64 signs, small letters and digits, and inside it single spaces and hyphens. */
export const isPart = (x: string): boolean => PART.test(x)

/** Requests of what lies on the server under a name, and of nothing in a session: whoever holds the sessions carries them out, they come from no role and are no
 *  lines. They name no component, so an action of a component's own may have the same name. Here: into the bin, back from it, and out of it for good. */
export const BIN_ACTIONS = ['take out', 'bring back', 'end'] as const
export type BinAction = (typeof BIN_ACTIONS)[number]
/** And who may come to it. */
export const RIGHTS_ACTIONS = ['let in', 'let out', 'nobody new', 'go in'] as const
export type RightsAction = (typeof RIGHTS_ACTIONS)[number]
/** And what a group is called: of `group` alone it makes a new one, whose name the server gives. */
export const CALL = 'call'
/** Where the names of groups begin. A group is no definition: it is a name to which people are let in, as to a session, and for which a right can be written. */
export const GROUP = 'group'
/** The full name of a group: `group/k7m2-9qxd`. */
export const isGroupName = (x: string): boolean => x.startsWith(`${GROUP}/`) && isPart(x.slice(GROUP.length + 1))
export const isRightsAction = (x: string): x is RightsAction => (RIGHTS_ACTIONS as readonly string[]).includes(x)
/** What an agent looks at of its own beside its sessions as they run: all it has, with what each takes; what lies in its bin; and the limits that hold for it.
 *  `everything`: all that lies on the server, whosever it is, for whoever looks after it, and with nothing of what is in it. */
export const ALL = ['mine', 'bin', 'limits', 'everything'] as const
/** The name under which the limits are set, by whoever looks after the server. It is no definition. */
export const OF_LIMITS = 'limits'
/** The actions every component offers, which the session carries out (96). No action of a component's own has one of these names. */
export const SESSION_ACTIONS = ['set', 'keep', 'take in', 'take out', 'take', 'leave', 'end'] as const
export type SessionAction = (typeof SESSION_ACTIONS)[number]
export const isSessionAction = (x: string): x is SessionAction => (SESSION_ACTIONS as readonly string[]).includes(x)

/** The name of a definition: 1 to 4 parts joined by "/", and after "#" its number, which counts up from 1. With no number: the newest (8). */
export const readDefinitionName = (x: string): { readonly name: string; readonly number?: number } | undefined => {
  const [name = '', number, ...more] = x.split('#'), parts = name.split('/')
  if (more.length > 0 || parts.length > 4 || !parts.every(isPart) || (number !== undefined && !/^[1-9]\d*$/.test(number))) return undefined
  return number === undefined ? { name } : { name, number: Number(number) }
}

/** A session keeps itself under its own name and the time in whole seconds: `session/try-1/time 240`. Which session that is, and which time. */
export const keptTime = (name: string): { readonly session: string; readonly time: number } | undefined => {
  const [, session, time] = /^session\/([^/]+)\/time (\d+)(?:#\d+)?$/.exec(name) ?? []
  return session === undefined ? undefined : { session, time: Number(time) }
}
/** What a session keeps of a component that is taken out, to be taken in again: `session/try-1/taken out 61`. Which session that is. */
export const keptOut = (name: string): string | undefined => /^session\/([^/]+)\/taken out \d+(?: \d+)?(?:#\d+)?$/.exec(name)?.[1]
/** What a session kept by itself: it is let go of in time, so nothing is of it. */
export const isOfItself = (name: string): boolean => keptTime(name) !== undefined || keptOut(name) !== undefined

/** The name of a component as it is written: full with "/" first, or read from the scenario of the component that says it (11).
 *  `up` counts the ".." before the first part; `variable` is what follows the dot in `name.variable`. */
export type ComponentName = { readonly full: boolean; readonly up: number; readonly parts: readonly string[]; readonly variable?: string }
export const readComponentName = (x: string): ComponentName | undefined => {
  if (x === '') return undefined
  if (x === '/') return { full: true, up: 0, parts: [] }
  const full = x.startsWith('/'), written = (full ? x.slice(1) : x).split('/'), parts: string[] = []
  let up = 0, variable: string | undefined
  for (const [i, part] of written.entries()) {
    if (part === '.' || part === '..') {
      if (full || parts.length > 0) return undefined
      if (part === '..') up += 1
    } else if (i === written.length - 1 && part.includes('.')) {
      const [name = '', v = '', ...more] = part.split('.')
      if (more.length > 0 || !isPart(name) || !isPart(v)) return undefined
      parts.push(name), variable = v
    } else if (isPart(part)) parts.push(part)
    else return undefined
  }
  return variable === undefined ? { full, up, parts } : { full, up, parts, variable }
}
/** The full name that `name` means when a component in the scenario `from` says it. Undefined: no name, or ".." above "/". */
export const fullName = (from: string, name: string): string | undefined => {
  const read = readComponentName(name), around = readComponentName(from)
  if (read === undefined || around === undefined || !around.full) return undefined
  if (read.full) return name
  if (read.up > around.parts.length) return undefined
  const parts = [...around.parts.slice(0, around.parts.length - read.up), ...read.parts]
  return `/${parts.join('/')}${read.variable === undefined ? '' : `.${read.variable}`}`
}
/** The scenario a component is in: the full name without its last part. Of "/" there is none. */
export const scenarioOf = (full: string): string | undefined => (full === '/' ? undefined : full.slice(0, full.lastIndexOf('/')) || '/')
/** A full name written as a component in the scenario `from` says it: `unit/rcp-a`, `../yard`, and `.` for that scenario itself. */
export const nameFrom = (from: string, full: string): string => {
  const a = from === '/' ? [] : from.slice(1).split('/'), b = full === '/' ? [] : full.slice(1).split('/')
  let both = 0
  while (both < a.length && both < b.length && a[both] === b[both]) both += 1
  return [...a.slice(both).map(() => '..'), ...b.slice(both)].join('/') || '.'
}
/** The full name of a component in a scenario. */
export const inScenario = (scenario: string, name: string): string => (scenario === '/' ? `/${name}` : `${scenario}/${name}`)
export const lastPart = (full: string): string => (full === '/' ? '/' : full.slice(full.lastIndexOf('/') + 1))
/** The component a name leads to, without the variable after the dot. */
export const withNoVariable = (full: string): string => full.split('.')[0]!
/** The name of a definition with no number. */
export const plainName = (name: string): string => name.split('#')[0]!
/** Whether a full name is the place, or inside it (44). */
export const isIn = (full: string, place: string): boolean => place === '/' || full === place || full.startsWith(`${place}/`)
/** The same of many places: whether a full name is one of them, or inside one. They are laid in order once, without those inside another, and then at most one can
 *  hold a name: the last that comes before it. So the work grows with how many places there are and how many names are asked of, and not with both together. */
export const isInOneOf = (places: readonly string[]): ((full: string) => boolean) => { const holds = outermostOf(places); return full => holds(full) !== undefined }
/** The outermost of the places that holds a name, with "/" at its end. */
export const outermostOf = (places: readonly string[]): ((full: string) => string | undefined) => {
  const ended = (name: string): string => (name.endsWith('/') ? name : `${name}/`), all: string[] = []
  for (const place of places.map(ended).sort()) if (all.length === 0 || !place.startsWith(all.at(-1)!)) all.push(place)
  return full => {
    const name = ended(full), after = firstPlace(all.length, i => all[i]! > name)
    return after > 0 && name.startsWith(all[after - 1]!) ? all[after - 1] : undefined
  }
}

/** Who an agent is, written: its sort, a space, its name: `person one`, `ai ada`; an engine that has taken a role: `engine /plant/unit`. */
export const readAgent = (x: string): { readonly is: 'person' | 'ai' | 'engine'; readonly name: string } | undefined => {
  const at = x.indexOf(' '), is = x.slice(0, Math.max(at, 0)), name = x.slice(at + 1)
  if (is === 'person' || is === 'ai') return isPart(name) ? { is, name } : undefined
  return is === 'engine' && readComponentName(name)?.full === true && !name.includes('.') ? { is, name } : undefined
}

const nameCheck = (ok: (x: string) => boolean, what: string): Check<string> =>
  held(x => typeof x === 'string' && ok(x), x => `${JSON.stringify(x)} is not ${what}`, '')
export const part = nameCheck(isPart, 'a name of one part: small letters, digits, and inside it single spaces and hyphens')
export const definitionName = nameCheck(x => readDefinitionName(x) !== undefined,
  'the name of a definition: 1 to 4 parts joined by "/", and its number after "#"')
export const definitionNameWithNoNumber = nameCheck(x => readDefinitionName(x) !== undefined && !x.includes('#'),
  'the name of a definition with no number')
/** A component by name, full or read from where it is said: also a place in the list `sees` of a role (44). */
export const componentName = nameCheck(x => { const read = readComponentName(x); return read !== undefined && read.variable === undefined },
  'the name of a component')
/** A place in the lists `requests` and `changes` of a role: a component, or one action or one parameter of it (44). */
export const placeOrOne = nameCheck(x => readComponentName(x) !== undefined, 'the name of a component, or of one action or parameter of it as name.action')
export const fullComponentName = nameCheck(x => { const read = readComponentName(x); return read?.full === true
  && read.variable === undefined }, 'a full name, with "/" first')
/** Data of the sort `name`: a component, or one of its variables as `name.variable`. */
export const nameOrVariable = nameCheck(x => readComponentName(x) !== undefined, 'the name of a component, or name.variable')
export const agent = nameCheck(x => readAgent(x) !== undefined,
  'an agent: "person" or "ai", a space and a name of one part, or "engine" and its full name')
