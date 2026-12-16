// A scene as the library of today names it. A scene names components, what they offer and where to look at them, and holds no
// copy of any of it. So when a component has new names for these, the scene gets them here, and a number beyond a new limit is
// set to the limit. What a component no longer has is left as it stands, and the check of the scene (faults) says so.
import { has, isObj, num } from './model.ts'
import type { Names } from './names.ts'
import type { Offered } from './offers.ts'
import { behind, isRef, things, type Act, type Answers, type Scene, type Settings, type Thing, type Things, type Value } from './scene.ts'

/** "renamed", "limited": a line for each, "desk-a: S_left is S_screen_L now", "desk-a: lift 0.9 is 0.62 now". */
export interface Today { readonly scene: Scene; readonly renamed: readonly string[]; readonly limited: readonly string[] }

/** The name of today for an earlier one; itself when there is none, or when two names claim it. */
const now = (table: Names[keyof Names] | undefined, n: string): string => {
  if (!table || has(table, n)) return n
  const next = Object.keys(table).filter(m => table[m]!.includes(n))
  return next.length === 1 ? next[0]! : n
}
/** A number within its limits; a list of them, each within its own. */
const within = (o: Offered, v: Value): Value => {
  const fit = (x: Value, lim?: readonly [number, number]) => lim && num(x) ? Math.min(lim[1], Math.max(lim[0], x)) : x
  return o.each && Array.isArray(v) ? v.map((x, i) => fit(x, o.each![i])) : o.list && Array.isArray(v) ? v.map(x => fit(x, o.allowed)) : fit(v, o.allowed)
}
const each = <T, U>(t: Readonly<Record<string, T>>, f: (x: T, id: string) => U) => Object.fromEntries(Object.entries(t).map(([id, x]) => [id, f(x, id)]))

/** The same scene when nothing of it has changed. A second time changes nothing. */
export function today(scene: Scene, app: Answers): Today {
  const renamed: string[] = [], limited: string[] = [], component = (is: string) => behind(scene, { is }).is
  const said = (where: string, was: string, is: string) => { if (is !== was) renamed.push(`${where}: ${was} is ${is} now`); return is }
  // what each thing is, by address, the things events bring among them
  const kind = new Map([...things(scene, app).parts].map(([id, p]) => [id, p.is]))
  for (const e of Object.values(scene.events ?? {})) for (const a of e.do) if ('add' in a) for (const [id, p] of things({ parts: a.add, ...(scene.types && { types: scene.types }) }, app).parts) kind.set(id, p.is)
  const of = (is: string | undefined) => is === undefined ? undefined : app.names?.(component(is))

  const value = (v: Value, where: string): Value => isRef(v) ? v.view === undefined ? v : { ...v, view: said(where, v.view, now(of(kind.get(v.to))?.frame, v.view)) }
    : Array.isArray(v) ? v.map(x => value(x, where)) : isObj(v) ? each(v as Settings, x => value(x, where)) : v
  const type = (is: string, where: string) => has(scene.types ?? {}, is) ? is : said(where, is, now(of(is)?.type, is))
  const settings = (is: string | undefined, set: Settings, where: string): Settings => {
    const n = of(is), offered = is === undefined ? undefined : app.settings?.(now(n?.type, component(is)))
    return Object.fromEntries(Object.entries(set).map(([was, v]) => {
      const next = [now(n?.frame, was), now(n?.property, was)].find(k => offered && has(offered, k)), k = offered && has(offered, was) ? was : said(where, was, next ?? was)
      const o = offered && has(offered, k) ? offered[k] : undefined, all = value(v, where)
      const x = o?.holds === 'component' && typeof all === 'string' ? type(all, where) : o?.by === 'view' && isObj(all) ? Object.fromEntries(Object.entries(all).map(([s, y]) => [said(where, s, now(n?.frame, s)), y])) : all, fit = o ? within(o, x) : x
      if (JSON.stringify(fit) !== JSON.stringify(x)) limited.push(`${where}: ${k} ${JSON.stringify(x)} is ${JSON.stringify(fit)} now`)
      return [k, fit]
    }))
  }
  const own = <T extends { readonly is: string; readonly set?: Settings }>(t: T, where: string): T =>
    ({ ...t, is: type(t.is, where), ...(t.set && { set: settings(t.is, t.set, where) }) })
  const table = (parts: Things): Things => each(parts, (t, id): Thing => ({ ...own(t, id), ...(t.parts && { parts: table(t.parts) }) }))
  const act = (a: Act, where: string): Act => 'add' in a ? { ...a, add: table(a.add) }
    : 'alter' in a ? { alter: each(a.alter, (x, id) => x.set ? { ...x, set: settings(kind.get(id), x.set, id) } : x) }
    : 'tell' in a && a.with ? { ...a, with: value(a.with, where) as Settings } : a
  const end = (e: { part: string; port: string }, where: string) => { const [p, ...k] = e.port.split('#'); return { ...e, port: [said(where, p!, now(of(kind.get(e.part))?.port, p!)), ...k].join('#') } }

  const next: Scene = {
    ...scene, parts: table(scene.parts), conditions: value(scene.conditions as Settings, 'conditions') as Scene['conditions'],
    ...(scene.types && { types: each(scene.types, own) }),
    ...(scene.connections && { connections: each(scene.connections, (k, id) => ({ ...k, a: end(k.a, id), b: end(k.b, id) })) }),
    ...(scene.events && { events: each(scene.events, (e, id) => ({ ...e, do: e.do.map(a => act(a, id)) })) }),
    ...(scene.rules && { rules: each(scene.rules, (r, id) => value(r as Settings, id)) as NonNullable<Scene['rules']> }),
  }
  return renamed.length + limited.length ? { scene: next, renamed, limited } : { scene, renamed, limited }
}
