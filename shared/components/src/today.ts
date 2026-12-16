// A scene as the library of today names it. A scene names components, what they offer and where to look at them, and holds no
// copy of any of it. So when a component has new names for these, the scene gets them here, and a number beyond a new limit is
// set to the limit. What a component no longer has goes out of the scene, that one thing and nothing beside it, and is said.
import { has, isObj, num } from './model.ts'
import type { Names } from './names.ts'
import type { Offered } from './offers.ts'
import { socket } from './place.ts'
import { behind, isRef, misfit, things, type Act, type Answers, type Scene, type Settings, type Thing, type Things, type Value } from './scene.ts'

/** "renamed", "limited", "lost": a line for each, "desk-a: S_left is S_screen_L now", "desk-a: lift 0.9 is 0.62 now",
 *  "desk-a: wheels 4 has gone". */
export interface Today { readonly scene: Scene; readonly renamed: readonly string[]; readonly limited: readonly string[]; readonly lost: readonly string[] }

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
/** Each entry made anew; one that comes to nothing goes. */
const each = <T, U>(t: Readonly<Record<string, T>>, f: (x: T, id: string) => U | undefined) => Object.fromEntries(Object.entries(t).flatMap(([id, x]) => { const y = f(x, id); return y === undefined ? [] : [[id, y] as [string, U]] }))

/** The same scene when nothing of it has changed. A second time changes nothing. */
export function today(scene: Scene, app: Answers): Today {
  const renamed: string[] = [], limited: string[] = [], lost: string[] = [], component = (is: string) => behind(scene, { is }).is
  const said = (where: string, was: string, is: string) => { if (is !== was) renamed.push(`${where}: ${was} is ${is} now`); return is }
  // what each thing is, by address, the things events bring among them
  const kind = new Map([...things(scene, app).parts].map(([id, p]) => [id, p.is]))
  for (const e of Object.values(scene.events ?? {})) for (const a of e.do) if ('add' in a) for (const [id, p] of things({ parts: a.add, ...(scene.types && { types: scene.types }) }, app).parts) kind.set(id, p.is)
  const of = (is: string | undefined) => is === undefined ? undefined : app.names?.(component(is))
  const gone = (what: string) => void lost.push(what + ' has gone')
  /** The component of today behind a name, and whether there is none. */
  const real = (is: string) => now(of(is)?.type, component(is)), none = (is: string, address = '') => !!app.offer && !app.offer(real(is)) && !app.scene?.(real(is), address)
  const unseen = (is: string | undefined, view: string) => { const views = is === undefined ? undefined : app.views?.(real(is)); return !!views && !views.includes(view) }
  // the things whose component is no more, with all that stands in them
  const away = new Set<string>(), leave = (parts: Things, all = false): void => { for (const [id, t] of Object.entries(parts)) { const a = all || none(t.is, id); if (a) away.add(id); if (t.parts) leave(t.parts, a) } }
  leave(scene.parts); for (const e of Object.values(scene.events ?? {})) for (const a of e.do) if ('add' in a) leave(a.add)

  const pointer = (v: { readonly to: string; readonly view?: string }, where: string): Value | undefined => {
    if (away.has(v.to)) return void gone(`${where}: what points at ${v.to}`)
    if (v.view === undefined) return v as Value
    const view = now(of(kind.get(v.to))?.frame, v.view)
    return unseen(kind.get(v.to), view) ? void gone(`${where}: what points at ${v.view} of ${v.to}`) : { ...v, view: said(where, v.view, view) } as Value
  }
  /** A value with its pointers as they are today; nothing when nothing of it is left. */
  const value = (v: Value, where: string): Value | undefined => {
    if (isRef(v)) return pointer(v, where)
    if (Array.isArray(v)) { const l = v.flatMap(x => { const y = value(x, where); return y === undefined ? [] : [y] }); return v.length && !l.length ? undefined : l }
    if (!isObj(v)) return v
    const t = each(v as Settings, x => value(x, where)); return Object.keys(v).length && !Object.keys(t).length ? undefined : t
  }
  const type = (is: string, where: string) => has(scene.types ?? {}, is) ? is : said(where, is, now(of(is)?.type, is))
  const settings = (is: string | undefined, set: Settings, where: string): Settings => {
    const n = of(is), offered = is === undefined ? undefined : app.settings?.(real(is))
    return Object.fromEntries(Object.entries(set).flatMap(([was, v]): [string, Value][] => {
      const next = [now(n?.frame, was), now(n?.property, was)].find(k => offered && has(offered, k)), k = offered && has(offered, was) ? was : said(where, was, next ?? was)
      const o = offered && has(offered, k) ? offered[k] : undefined, text = `${where}: ${k}${isObj(v) ? '' : ' ' + JSON.stringify(v)}`
      if (offered && !o) return gone(text), []
      const all = value(v, where)
      if (all === undefined) return []
      if (o?.holds === 'component' && typeof all === 'string' && none(all)) return gone(text), []
      const x = o?.holds === 'component' && typeof all === 'string' ? type(all, where) : o?.by === 'view' && isObj(all) ? Object.fromEntries(Object.entries(all).flatMap(([s, y]) => { const t = now(n?.frame, s); return unseen(is, t) ? (gone(`${where}: ${k} on ${s}`), []) : [[said(where, s, t), y]] })) : all, fit = o ? within(o, x) : x
      if (o && fit !== null && misfit(o, fit)) return gone(text), []
      if (o?.by === 'view' && !Object.keys(x as object).length) return []
      if (JSON.stringify(fit) !== JSON.stringify(x)) limited.push(`${where}: ${k} ${JSON.stringify(x)} is ${JSON.stringify(fit)} now`)
      return [[k, fit]]
    }))
  }
  const own = <T extends { readonly is: string; readonly set?: Settings }>(t: T, where: string): T =>
    ({ ...t, is: type(t.is, where), ...(t.set && { set: settings(t.is, t.set, where) }) })
  /** Where it stands, by a frame of its own: by its origin when that frame is no more. */
  const place = (t: Thing, id: string): Pick<Thing, 'at'> => {
    const was = (t.at as { frame?: string } | undefined)?.frame, frames = app.offer?.(real(t.is))?.frames
    if (was === undefined || !frames || has(frames, was)) return {}
    const is = now(of(t.is)?.frame, was), { frame: _, ...at } = t.at as { frame?: string }
    return { at: (has(frames, is) ? { ...at, frame: said(id, was, is) } : (gone(`${id}: its frame ${was}`), at)) as NonNullable<Thing['at']> }
  }
  const table = (parts: Things): Things => each(parts, (t, id): Thing | undefined => none(t.is, id) ? void gone(`${id}: ${t.is}`)
    : { ...own(t, id), ...place(t, id), ...(t.parts && { parts: table(t.parts) }) })
  const act = (a: Act, where: string): Act => 'add' in a ? { ...a, add: table(a.add) }
    : 'alter' in a ? { alter: each(a.alter, (x, id) => away.has(id) ? undefined : x.set ? { ...x, set: settings(kind.get(id), x.set, id) } : x) }
    : 'tell' in a && a.with ? { ...a, with: (value(a.with, where) ?? {}) as Settings } : 'remove' in a ? { ...a, remove: a.remove.filter(id => !away.has(id)) } : a
  const end = (e: { part: string; port: string }, where: string) => { const [p, ...k] = e.port.split('#'); return { ...e, port: [said(where, p!, now(of(kind.get(e.part))?.port, p!)), ...k].join('#') } }
  const held = (e: { part: string; port: string }) => { const is = kind.get(e.part), o = is === undefined ? undefined : app.offer?.(real(is)), [p, ...k] = e.port.split('#'); return !away.has(e.part) && !(o && 'fault' in socket([now(of(is)?.port, p!), ...k].join('#'), o.ports)) }

  const next: Scene = {
    ...scene, parts: table(scene.parts), conditions: (value(scene.conditions as Settings, 'conditions') ?? {}) as Scene['conditions'],
    ...(scene.types && { types: each(scene.types, (t, id) => none(t.is) ? void gone(`${id}: ${t.is}`) : own(t, id)) }),
    ...(scene.connections && { connections: each(scene.connections, (k, id) => held(k.a) && held(k.b) ? { ...k, a: end(k.a, id), b: end(k.b, id), ...(k.via && { via: k.via.filter(v => !away.has(v)) }) } : void gone(`connection ${id}`)) }),
    ...(scene.events && { events: each(scene.events, (e, id) => ({ ...e, do: e.do.map(a => act(a, id)) })) }),
    ...(scene.rules && { rules: each(scene.rules, (r, id) => value(r as Settings, id)) as unknown as NonNullable<Scene['rules']> }),
  }
  return { scene: renamed.length + limited.length + lost.length ? next : scene, renamed, limited, lost }
}
