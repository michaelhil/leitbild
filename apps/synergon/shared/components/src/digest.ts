// The type digest: sha256 over the meaning of a type. It covers the type, its base chain, every local type and its chain,
// the type of every part and its chain, their frames, ports, shape, carried, parts, connections and offers, and the units their
// values, declarations and limits are written in, no others: a unit added to the table moves no digest. Where any of them
// has parts, also which of them the digest is of. Earlier names (was) and open views count where stated.
// File names are left out, so moving a statement to another file does not change it.
import { find, isObj, lineage, type Comp, type Library } from './model.ts'
import { assembly, typeOf } from './parts.ts'
import { body } from './sections.ts'

/** Canonical JSON: sorted keys. */
export function canonical(x: unknown): string {
  if (Array.isArray(x)) return `[${x.map(canonical).join(',')}]`
  if (isObj(x)) return `{${Object.keys(x).sort().map(k => `${JSON.stringify(k)}:${canonical(x[k])}`).join(',')}}`
  if (x instanceof Date) return JSON.stringify(x.toISOString())
  return JSON.stringify(x) ?? 'null'
}
/** Every type a component reaches, itself first: bases, local types and the types of parts, and theirs. */
export function reach(lib: Library, c: Comp): Comp[] {
  const all = new Set<Comp>(), take = (t: Comp) => {
    for (const x of lineage(lib, t)) if (!all.has(x)) {
      all.add(x)
      Object.values(x.types).forEach(take)
      for (const p of Object.values(assembly(lib, x).parts)) { const y = typeOf(lib, x, p); if (y) take(y) }
    }
  }
  take(c)
  return [...all]
}
/** What the digest covers of one type, as a release freezes it: its words, its properties as stated (without the files they
 *  are stated in) and its sections. */
export function meaning(lib: Library, t: Comp) {
  const { findings, ...more } = body(lib, t), { findings: _, ...joined } = assembly(lib, t)
  // Parts and connections join the sections only where they are stated, so a digest taken before they existed holds; so do
  // the settings the type offers ([offers], every file's together).
  if (Object.keys(joined.parts).length || Object.keys(joined.connections).length) Object.assign(more, joined)
  const offered = t.more.filter(m => m.offers !== undefined)
  if (offered.length) Object.assign(more, { offers: Object.assign({}, ...offered.map(m => m.offers)) })
  if (t.more.some(m => m.views === 'open')) Object.assign(more, { views: 'open' })
  return {
    id: t.id, label: t.label, is: t.is, roles: t.roles, ...(t.was ? { was: t.was } : {}),
    props: Object.fromEntries(Object.entries(t.props).map(([n, p]) => [n, { decl: p.decl, stmts: p.stmts.map(({ file, ...s }) => canonical(s)).sort() }])),
    ...(t.more.length ? { more } : {}),
  }
}
/** What the digest covers; empty when there is no such component. */
export function digestInput(lib: Library, ref: string): string {
  const c = find(lib, ref)
  if (!c) return ''
  const all = reach(lib, c), used = new Set(all.flatMap(t => Object.values(t.props).flatMap(p => [p.decl.unit, p.decl.limitUnit, ...p.stmts.map(s => s.unit)])))
  const units = Object.fromEntries(Object.entries(lib.words.units).filter(([u]) => used.has(u)))
  const types = all.map(t => meaning(lib, t)).sort((a, b) => a.id < b.id ? -1 : 1)
  // A component and one of its parts may each hold the other (a cycle check reports): the root then tells their digests apart.
  const parts = all.some(t => Object.keys(assembly(lib, t).parts).length)
  return canonical({ ...(parts ? { root: c.id } : {}), types, units })
}
/** The sha256 of digestInput, or '' when there is no such component. */
export const digest = (lib: Library, ref: string): string => {
  const input = digestInput(lib, ref)
  return input && new Bun.CryptoHasher('sha256').update(input).digest('hex')
}
