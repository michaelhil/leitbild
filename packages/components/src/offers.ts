// What a component offers a scene: the settings one may change without building it anew. [offers] names them; a joint that
// is not locked, or whose lock is assumed (assumed = true), is offered by itself, under its frame's name. Pure, like the model.
import { declOf, find, has, isObj, lineage, num, str, type Comp, type Finding, type Library } from './model.ts'
import { check as checkParts } from './parts.ts'
import { body } from './sections.ts'

type Plain = string | number | boolean
const KINDS = ['number', 'text', 'truth', 'thing', 'component', 'table'] as const
/** One setting. `values`: the only ones there are. `allowed`: the limits of a number, in `unit`. `count`: it is so many
 *  numbers, `each` within its own limits. `holds`: what else it is; a thing is `{ to = "wall-1" }`, a component its name, a table is for its plugin to read,
 *  and `by` says that its keys are the component's views. `list`: several. */
export type Offered = { label?: string; property?: string; values?: readonly Plain[]; allowed?: readonly [number, number]; unit?: string; count?: number; holds?: typeof KINDS[number]; list?: true; each?: readonly (readonly [number, number])[]; by?: 'view' }
type Frames = Record<string, { label?: string; joint?: { use?: string; locked?: boolean; assumed?: true; position: string | string[] } }>

const NAME = /^[A-Za-z0-9][A-Za-z0-9_-]*$/, WORDS = ['property', 'values', 'allowed', 'label', 'count', 'holds', 'list']
const limits = (lib: Library, c: Comp, property: string) => { const d = declOf(lib, c, property); return { ...(d?.allowed && { allowed: d.allowed }), ...(d?.unit && { unit: d.unit }) } }

/** The settings of a component, its base's among them, and the faults of its own [offers]. */
export function offers(lib: Library, c: Comp, frames: Frames = {}): { settings: Record<string, Offered>; findings: Finding[] } {
  const settings: Record<string, Offered> = {}, findings: Finding[] = []
  for (const [n, f] of Object.entries(frames)) if (f.joint && (!f.joint.locked || f.joint.assumed)) {
    const p = f.joint.position, ball = Array.isArray(p), each = ball ? p.flatMap(x => { const a = limits(lib, c, x).allowed; return a ? [a] : [] }) : []
    settings[n] = { ...(f.label && { label: f.label }), ...(ball ? { count: p.length, ...(each.length === p.length && { each }) } : { property: p, ...limits(lib, c, p) }) }
  }
  for (const from of lineage(lib, c)) for (const m of from.more) {
    if (m.offers === undefined) continue
    const fault = (code: string, text: string) => void (from === c && findings.push({ level: 'error', code, where: m.file, text }))
    if (!isObj(m.offers)) { fault('bad-shape', '[offers] holds named settings'); continue }
    for (const [n, t] of Object.entries(m.offers)) {
      const at = `offers.${n}: `, o: Offered = {}
      if (!NAME.test(n)) { fault('bad-name', `${at}name it with a letter or digit, then letters, digits, hyphens or underscores`); continue }
      if (!isObj(t)) { fault('bad-shape', `${at}write it as a table { property, values, allowed, count, holds, list, label }`); continue }
      // The nearest has the last word, so what is there already is kept; on the component itself it is a fault.
      if (has(settings, n)) { fault('stated-twice', `${at}offered already; a joint is offered by itself`); continue }
      for (const k of Object.keys(t)) if (!WORDS.includes(k)) fault('unknown-key', `${at}"${k}" is not a word here; the words are ${WORDS.join(', ')}`)
      if (t.label !== undefined) str(t.label) ? o.label = t.label : fault('bad-shape', `${at}label is a text`)
      if (t.property !== undefined) {
        if (str(t.property) && declOf(lib, c, t.property)) Object.assign(o, { property: t.property }, limits(lib, c, t.property))
        else fault('undeclared', `${at}names "${t.property}", which is not a property; declare it under [properties]`)
      }
      if (t.values !== undefined) Array.isArray(t.values) && t.values.length > 0 && t.values.every((v: unknown) => str(v) || num(v) || typeof v === 'boolean') ? o.values = t.values : fault('bad-shape', `${at}values is a list of words, numbers, true or false`)
      if (t.allowed !== undefined) {
        const a = t.allowed as [number, number]
        if (!Array.isArray(a) || a.length !== 2 || !a.every(num) || a[0] > a[1]) fault('bad-shape', `${at}allowed is [low, high]`)
        else if (o.allowed && (a[0] < o.allowed[0] || a[1] > o.allowed[1])) fault('out-of-limits', `${at}allowed goes beyond the property's own limits, ${o.allowed[0]} to ${o.allowed[1]}`)
        else o.allowed = a
      }
      if (t.count !== undefined) Number.isInteger(t.count) && t.count > 1 ? o.count = t.count : fault('bad-shape', `${at}count is how many numbers it is, two or more`)
      if (t.holds !== undefined) KINDS.includes(t.holds) ? o.holds = t.holds : fault('bad-shape', `${at}holds is one of ${KINDS.join(', ')}`)
      if (t.list !== undefined) t.list === true ? o.list = true : fault('bad-shape', `${at}list is true, or left out`)
      if (['property', 'values', 'allowed', 'count', 'holds'].every(k => t[k] === undefined)) fault('bad-shape', `${at}says nothing; name a property, its values, its limits or what it holds`)
      settings[n] = o
    }
  }
  return { settings, findings }
}

/** The settings of a thing in an app: the component's own, and the words plugins add to it (a side, a lamp, what a screen
 *  shows). One word has one owner: two that say the same word are a fault here, and neither is dropped silently. */
export function joined(tables: Readonly<Record<string, Readonly<Record<string, Offered>>>>): { settings: Record<string, Offered>; findings: Finding[] } {
  const settings: Record<string, Offered> = {}, owner = new Map<string, string>(), findings: Finding[] = []
  for (const [from, t] of Object.entries(tables)) for (const [n, o] of Object.entries(t)) {
    if (owner.has(n)) findings.push({ level: 'error', code: 'same-name', where: from, text: `${from}: "${n}" is a word of ${owner.get(n)} already` })
    else { owner.set(n, from); settings[n] = o }
  }
  return { settings, findings }
}

/** Everything wrong with a component: the model's faults, its sections', its parts' and what it offers. */
export function check(lib: Library, ref: string, complete = false): Finding[] {
  const c = find(lib, ref)
  return [...checkParts(lib, ref, complete), ...(c ? [c, ...Object.values(c.types)].flatMap(t => t.more.length ? offers(lib, t, body(lib, t).frames).findings : []) : [])]
}
