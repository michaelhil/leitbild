// What is installed: releases read into a library (reader.ts, read), each a component of its own under its id, as it was
// frozen (release.ts). Pure, like the model: records in, a library out.
import { canonical, meaning } from './digest.ts'
import { find, has, isObj, str, type Comp, type Library } from './model.ts'
import { entries, type Release } from './release.ts'
import type { Carried } from './sections.ts'

const sha = (s: string) => new Bun.CryptoHasher('sha256').update(s).digest('hex')
/** A release's id as a library reads it: its component's name, and an edition after "@" when it has one ("wall-display@3"). */
export const RELEASE_ID = /^[a-z0-9][a-z0-9-]*(@[A-Za-z0-9][A-Za-z0-9._-]*)?$/

/** A frozen type read back as the component it was: its words, its properties as stated, its sections and what it offers,
 *  every statement and section from the release (`file`). Frozen again, it is what was frozen. */
function thawed(t: Record<string, any>, id: string, file: string): Comp {
  const c: Comp = { id, roles: Array.isArray(t.roles) ? t.roles : [], props: Object.create(null), types: Object.create(null), files: [file], more: [] }
  if (str(t.label)) c.label = t.label
  if (str(t.is)) c.is = t.is
  if (Array.isArray(t.was)) c.was = t.was
  for (const [n, p] of Object.entries(isObj(t.props) ? t.props : {}) as [string, any][]) c.props[n] = { decl: p.decl, stmts: p.stmts.map((s: string) => ({ ...JSON.parse(s), file })) }
  if (isObj(t.more)) {
    const { carried = [], ports = {}, ...sections } = t.more, table = (x: Carried) => Object.fromEntries(x.map(({ owner, data }) => [owner, data]))
    const own = Object.fromEntries(Object.entries(ports as Record<string, any>).map(([n, { carried: on = [], ...p }]) => [n, { ...p, ...(on.length ? { carried: table(on) } : {}) }]))
    // the sections it states (a type with a base states none but what it offers); an empty one is stated by none
    const stated = Object.entries({ ...sections, ports: own }).filter(([, x]) => !isObj(x) || Object.keys(x).length)
    c.more.push({ ...Object.fromEntries(stated), file, origin: {} })
    // what owner apps carry, in its order: one section each, as files state them
    for (const x of carried as Carried) c.more.push({ carried: table([x]), file, origin: {} })
  }
  return c
}

/** Releases read into a library: each is a component of its own under its id, as it was frozen, with its local types, and
 *  takes the place of a component of that name the roots hold (what is installed is what was released). Every other type it
 *  reaches (a base, a part's type) is read under its own name, or shared with the library when the library holds it as it
 *  was frozen. The units it uses and the roles it states join the library's. A release is not read, and a finding says why,
 *  when its id is not a release's, when another release has that id, or when it froze a type or a unit otherwise than the
 *  library holds it. */
export function installed(lib: Library, releases: readonly Release[]): Library {
  // each type a release brought or shared: the lock it was frozen with
  const frozen = new Map<string, string>(), read = new Set<string>()
  const held = (id: string) => { const c = frozen.has(id) ? undefined : find(lib, id); return frozen.get(id) ?? (c && sha(canonical(meaning(lib, c)))) }
  for (const r of releases) {
    const refuse = (code: string, text: string) => void lib.findings.push({ level: 'error', code, where: `release ${r.id}`, text: `${r.id}: ${text}` })
    const types = entries(r.component), whole = isObj(r.component) ? r.component : {}, own = (id: string) => id === r.type || id.startsWith(r.type + '/')
    // format 1 kept its units among its words
    const units: Record<string, unknown> = isObj(whole.units) ? whole.units : isObj(whole.words) && isObj(whole.words.units) ? whole.words.units : {}
    if (!RELEASE_ID.test(r.id)) { refuse('bad-name', 'a release is read under its component\'s name, with its edition after "@" when it has one ("wall-display@3")'); continue }
    if (read.has(r.id)) { refuse('same-name', 'another release has this id; the first is read'); continue }
    if (!types.some(([id]) => id === r.type)) { refuse('bad-release', `it holds no type "${r.type}"`); continue }
    const other = types.find(([id]) => !own(id) && held(id) !== undefined && held(id) !== r.lock[id]) ?? (frozen.has(r.id) && frozen.get(r.id) !== r.lock[r.type] ? [r.id] : undefined)
    if (other) { refuse('release-differs', `it froze "${other[0]}" otherwise than this library holds it`); continue }
    const unit = Object.entries(units).find(([u, d]) => has(lib.words.units, u) && canonical(lib.words.units[u]) !== canonical(d))
    if (unit) { refuse('release-differs', `its unit "${unit[0]}" means something else in this library`); continue }
    read.add(r.id)
    for (const [u, d] of Object.entries(units)) if (!has(lib.words.units, u)) lib.words.units[u] = d as Library['words']['units'][string]
    for (const [id, t] of types) {
      const key = own(id) ? r.id + id.slice(r.type.length) : id, [doc, local] = key.split('/')
      if (!own(id) && held(id) !== undefined) { frozen.set(id, r.lock[id]!); continue }
      const c = thawed(t as Record<string, any>, key, `release ${r.id}`)
      // its roles were listed when it was released (release refuses one that is not); what they say stays with its library
      for (const role of c.roles) if (!has(lib.words.roles, role)) lib.words.roles[role] = {}
      if (local === undefined) lib.comps.set(doc!, c)
      else lib.comps.get(doc!)!.types[local] = c
      frozen.set(key, r.lock[id]!)
    }
  }
  return lib
}
