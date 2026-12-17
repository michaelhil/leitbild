// One way to read components, in every program: what the library says of each, and what the plugins add, as the answers
// a scene is checked with (scene.ts, faults) and brought to today (today.ts). A library is read([roots]) (reader.ts). A
// plugin adds its words to a component's settings and to a scene's conditions (one word has one owner: joined, offers.ts),
// judges a thing whole, and says what a thing, or the plugin itself, can be told. Which scenes there are is the program's
// own: it adds `scene` beside these answers.
import { has, lineage, resolve, type Comp, type Finding, type Library } from './model.ts'
import { names, successor } from './names.ts'
import { joined, offers, type Offered } from './offers.ts'
import { offer } from './place.ts'
import { misfit, type Answers, type Settings, type Value, type Values } from './scene.ts'
import { body, type Body } from './sections.ts'

/** What a plugin says of the components it plays and of a scene. Each question it leaves out it has nothing to say to. */
export interface Plugin {
  /** Its name, as an order's "by" names it. */
  readonly id: string
  /** The words it adds to the settings of a component (a side, a lamp, what a screen shows); none when undefined. `roles`
   *  are the component's roles and its bases', here and below. */
  readonly words?: (is: string, roles: readonly string[]) => Readonly<Record<string, Offered>> | undefined
  /** The conditions of a scene it owns (weather, light), each written as a setting is. */
  readonly conditions?: Readonly<Record<string, Offered>>
  /** What is wrong with all the settings of a thing of a component taken together, once each is right by itself. `set`
   *  holds every setting in force (inForce, scene.ts): its own and its kept settings' over its component's values. */
  readonly whole?: (is: string, set: Settings, roles: readonly string[]) => string | undefined
  /** What a thing of a component can be told. */
  readonly tells?: (is: string, roles: readonly string[]) => readonly string[] | undefined
  /** What the plugin itself can be told: an event's "tell" that names it by "by". */
  readonly pluginTells?: readonly string[]
  /** The roles of the components whose things a person may play, as a scene's role plays another: a crew that commands
   *  units, say. */
  readonly roles?: readonly string[]
  /** The roles it plays, and what it calls a thing of each: one word for "this role is mine", for plugins and engines
   *  alike. */
  readonly plays?: Readonly<Record<string, { readonly as: string }>>
}

/** Who plays a thing of a component: the one of the given (plugins or engines) whose `plays` names one of the component's
 *  roles, its base's included, with that role and its word for the thing. Undefined when none does; a finding naming
 *  them all when more than one role or player would. */
export function player<P extends Pick<Plugin, 'id' | 'plays'>>(library: Library, is: string, given: readonly P[]):
  { readonly player: P; readonly role: string; readonly as: string } | { readonly finding: Finding } | undefined {
  const c = library.comps.get(is), roles = c ? [...new Set(lineage(library, c).flatMap(x => x.roles))] : []
  const claims = given.flatMap(p => roles.flatMap(role => p.plays && has(p.plays, role) ? [{ player: p, role, as: p.plays[role]!.as }] : []))
  if (claims.length <= 1) return claims[0]
  const text = `${is}: ${claims.map(x => `${x.player.id} plays ${x.role}`).join(', ')}; a thing has one player`
  return { finding: { level: 'error', code: 'two-players', where: is, text } }
}

/** A value the library cannot give, as said. */
const UNUSABLE: Readonly<Record<string, string>> = { contested: 'contested', 'out-of-limits': 'out of its limits', 'wrong-unit': 'in a unit it is not declared in' }

/** The answers of a library and its plugins. "findings": a word that two say, a plugin named twice (the first is heard). The
 *  library's own faults stay in its findings. */
export function answers(library: Library, given: readonly Plugin[] = []): Answers & { readonly findings: readonly Finding[] } {
  const findings: Finding[] = [], ids = new Set<string>(), bodies = new Map<Comp, Body>(), settings = new Map<string, Record<string, Offered>>()
  // a plugin named twice is a fault, and only the first is heard
  const plugins = given.filter(p => {
    const first = !ids.has(p.id)
    if (!first) findings.push({ level: 'error', code: 'same-name', where: p.id, text: `${p.id}: two plugins have this name` })
    ids.add(p.id)
    return first
  })
  const of = (c: Comp) => bodies.get(c) ?? bodies.set(c, body(library, c)).get(c)!
  const comp = (is: string) => library.comps.get(is)
  /** The component of a name it has, or of an earlier one (names.ts, successor). */
  const types = Object.fromEntries([...library.comps].map(([id, c]) => [id, c.was ?? []])), named = (is: string) => comp(successor(types, is) ?? is)
  const plugin = (p: Plugin) => `the plugin ${p.id}`
  /** The roles of a component and its bases. */
  const roles = (is: string): string[] => { const c = comp(is); return c ? [...new Set(lineage(library, c).flatMap(x => x.roles))] : [] }
  /** Whether a component, or a base of it, says views = "open": a pointer may name any view of it. */
  const open = (c: Comp) => lineage(library, c).some(x => x.more.some(m => m.views === 'open'))
  for (const [id, c] of library.comps) {
    const j = joined({ [id]: offers(library, c, of(c).frames).settings, ...Object.fromEntries(plugins.map(p => [plugin(p), p.words?.(id, roles(id)) ?? {}])) })
    settings.set(id, j.settings); findings.push(...j.findings)
  }
  const known = new Map<string, Values>()
  const values = (is: string): Values => {
    const found = known.get(is)
    if (found !== undefined) return found
    const c = comp(is), set: Record<string, Value> = {}, faults: string[] = []
    if (c !== undefined) for (const [word, o] of Object.entries(settings.get(is) ?? {})) {
      if (o.property === undefined) continue
      const a = resolve(library, c, o.property)
      if (a.status === 'value') set[word] = a.value as Value
      else if (a.status !== 'unset') faults.push(`${word}: the library's value is ${UNUSABLE[a.status] ?? a.status} (${a.trail.join('; ')})`)
    }
    return known.set(is, { set, faults }).get(is)!
  }
  const conditions = joined(Object.fromEntries(plugins.map(p => [plugin(p), p.conditions ?? {}])))
  findings.push(...conditions.findings)
  return {
    findings,
    offer: is => { const c = comp(is); return c && offer(of(c)) },
    views: is => { const c = comp(is); return c && !open(c) ? Object.keys(of(c).frames) : undefined },
    names: is => { const c = named(is); return c && names(library, c) },
    settings: is => settings.get(is),
    values,
    whole: (is, set) => plugins.map(p => p.whole?.(is, set, roles(is))).find(why => !!why),
    tells: is => [...new Set(plugins.flatMap(p => p.tells?.(is, roles(is)) ?? []))],
    pluginTells: id => plugins.find(p => p.id === id)?.pluginTells ?? [],
    condition: (name, value) => has(conditions.settings, name) ? misfit(conditions.settings[name]!, value) : 'no plugin here owns this condition',
    role: is => roles(is).some(r => plugins.some(p => p.roles?.includes(r))),
  }
}
