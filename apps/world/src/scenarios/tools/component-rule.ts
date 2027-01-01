// The rule by which a shared component of packages/components becomes a definition in the one form. Pure: a library in, definitions out.
//
//   its function               means; where it has none, the text at the top of its file, and then its label
//   its label                  the parameter "label", so that a scenario may say another
//   a property                 a property, with its unit, its limits, and under "known" how it is known
//   a property it offers       a parameter, since a scenario may say it
//   a type of its own          a definition under its name: pwr/coolant-pump-motor/stator
//   its sources                stay in its own file; "[1]" in what is said of how a thing is known points there
//   a component it is made of  a use in "contains"
//   the table of its machine   what a machine shows becomes a variable, what is set on it a parameter, its levers one action
//   its words in that table    "label", and "says" for the options of a setting and the two ends of a lever; what the name or the option
//                              says already, but for a capital letter, is left out
//   what each end does         "says", where the table has a sentence for it, else the words at its ends
//   which lever works it       "lever", as the table says it
//   a lever let go             "springs to" 0: the table is of what a hand holds, and a run takes a lever that nobody holds as at rest. What
//                              the lever moved stays: a bucket, the handle of a vessel
//   the small pictures of it   in the visuals, under "icons" of "help": one of a setting, one for each end of a lever, by their names
//
// What the rule cannot say is told in words, and nothing is made up for it.

import type { ActionSpec, Data, Definition, Named, SortOf, Spec, Use, Visual } from '@leitbild/scenario'
import { assembly, body, declOf, lineage, offers, resolve, typeOf, type Comp, type Library, type Offered } from '@shared/components'
import { definitionOf } from './where-components-lie.ts'

/** What is read off the table of a machine: as data, for the tool reads no other app. */
export type Machine = {
  readonly settings: readonly { readonly id: string; readonly label: string; readonly glyph?: string; readonly options: readonly { readonly id: string; readonly label: string }[] }[]
  readonly readings: readonly { readonly id: string; readonly label: string; readonly unit: string }[]
  readonly controls?: readonly { readonly signal: string; readonly label: string; readonly ends: readonly [string, string]; readonly from: -1 | 0; readonly lever?: string; readonly says?: readonly [string, string]; readonly glyphs?: readonly [string, string] }[]
}
export type Given = {
  readonly library: Library
  /** The text at the top of each component's file. */
  readonly described?: ReadonlyMap<string, string>
  readonly machines?: ReadonlyMap<string, Machine>
}
export type Written = { readonly definitions: readonly Definition[]; readonly notSaid: readonly string[] }

type Mutable<T> = { -readonly [K in keyof T]: T[K] }
const some = <T extends object>(x: T): T | undefined => (Object.keys(x).length > 0 ? x : undefined)
const sortOfValue = (x: unknown): SortOf => Array.isArray(x) ? [sortOfValue(x[0]) as 'number' | 'text' | 'true or false']
  : typeof x === 'number' ? 'number' : typeof x === 'boolean' ? 'true or false' : typeof x === 'object' && x !== null ? 'data' : 'text'
/** The names of the machines' tables are written in one word with capitals inside; a name of the form has none. */
const asName = (x: string): string => x.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/_/g, '-').toLowerCase()
/** Whether a word only says a name again, with a capital letter: a page writes that by itself, so it is not written. */
const isSaid = (word: string, name: string): boolean => word.toLowerCase() === name
const labelled = (label: string, name: string): { readonly label?: string } => (isSaid(label, name) ? {} : { label })

/** The sort of each property that is nowhere set where it stands, taken from where the same name is set. */
const sortsByName = (library: Library): ReadonlyMap<string, SortOf> => {
  const sorts = new Map<string, SortOf>()
  for (const component of library.comps.values()) for (const one of [component, ...Object.values(component.types)]) for (const name of Object.keys(one.props)) {
    const { value } = resolve(library, one, name)
    if (value !== undefined && !sorts.has(name) && !(Array.isArray(value) && value.length === 0)) sorts.set(name, sortOfValue(value))
  }
  return sorts
}
const offeredSort = (offered: Offered): SortOf => {
  const { holds, values, count, list } = offered
  if (holds === 'table' || (count !== undefined && list)) return 'data'
  const one = values !== undefined ? sortOfValue(values[0]) : holds === 'text' || holds === 'component' ? 'text' : holds === 'truth' ? 'true or false' : holds === 'thing' ? 'name' : 'number'
  return (list || count !== undefined) && typeof one === 'string' && one !== 'data' ? [one] : one
}

export const definitionsOf = ({ library, described = new Map(), machines = new Map() }: Given): Written => {
  const definitions: Definition[] = [], notSaid: string[] = [], sorts = sortsByName(library)

  /** What a component says of itself, with everything of the components it is of. */
  const said = (component: Comp): { readonly properties: Named<Spec>; readonly parameters: Named<Spec> } => {
    const properties: { [name: string]: Spec } = {}, parameters: { [name: string]: Spec } = {}
    const offered = offers(library, component, body(library, component).frames).settings
    const mayBeSaid = new Set(Object.values(offered).flatMap(one => one.property ?? []))
    if (component.label !== undefined) parameters.label = { means: 'What it is called where it is shown.', is: component.label }
    for (const name of new Set(lineage(library, component).flatMap(one => Object.keys(one.props)))) {
      if (name === 'function') continue
      if (name === 'sources') { notSaid.push(`sources: ${component.id} lists them, and they stay in its own file`); continue }
      const { value, unit, range, stmt } = resolve(library, component, name), declared = declOf(library, component, name)
      const spec: Mutable<Spec> = { means: declared?.label ?? name }, known: { [name: string]: Data } = {}
      if (value !== undefined) spec.is = value as Data
      if (value === undefined || (Array.isArray(value) && value.length === 0)) {
        const sort = sorts.get(name) ?? (declared?.unit === undefined ? undefined : 'number')
        if (sort === undefined) notSaid.push(`sort: ${component.id} does not set "${name}", and no component does: written as a text`)
        spec.sort = declared?.unit === undefined ? sort ?? 'text' : 'number'
      }
      const written = unit ?? declared?.unit
      if (written !== undefined) spec.unit = written
      if (declared?.allowed !== undefined) spec.limits = declared.allowed
      if (stmt?.class !== undefined) known.class = stmt.class
      if (stmt?.evidence !== undefined) known.evidence = stmt.evidence as Data
      if (stmt?.made !== undefined) known.made = stmt.made
      if (range !== undefined) known.range = range
      if (some(known)) spec.known = known;
      (mayBeSaid.has(name) ? parameters : properties)[name] = spec
    }
    for (const [name, one] of Object.entries(offered)) {
      if (one.property !== undefined) continue
      const sort = offeredSort(one)
      if (one.count !== undefined && one.list) notSaid.push(`sort: ${component.id} offers "${name}" as a list of ${one.count} numbers each, and no sort says a list of lists: written as data`)
      parameters[asName(name)] = { means: one.label ?? name, sort, ...(one.unit ? { unit: one.unit } : {}), ...(one.allowed ? { limits: one.allowed } : {}), ...(one.values ? { 'one of': one.values } : {}) }
    }
    return { properties, parameters }
  }
  const differs = (own: Named<Spec>, base: Named<Spec>): Named<Spec> | undefined =>
    some(Object.fromEntries(Object.entries(own).filter(([name, spec]) => JSON.stringify(spec) !== JSON.stringify(base[name]))))

  const machine = (component: Comp, used: ReadonlySet<string>): { parameters: Named<Spec>; variables?: Named<Spec>; actions?: Named<ActionSpec>; visuals?: Named<Visual> } => {
    const table = machines.get(component.id), names = new Set(used)
    const free = (name: string, more: string): string => { const own = names.has(asName(name)) ? `${asName(name)} ${more}` : asName(name); names.add(own); return own }
    if (table === undefined) return { parameters: {} }
    const variables = Object.fromEntries(table.readings.map(({ id, label, unit }): [string, Spec] => {
      if (unit in library.words.units) return [free(id, 'now'), { means: label, sort: 'number', unit }]
      notSaid.push(`unit: ${component.id} shows "${id}" in ${unit}, which is not in the table of units: written in words`)
      return [free(id, 'now'), { means: `${label}, in ${unit}`, sort: 'number' }]
    }))
    const icons: { [name: string]: Data } = {}
    const parameters = Object.fromEntries(table.settings.map(({ id, label, glyph, options }): [string, Spec] => {
      const name = free(id, 'as set'), says = options.map(one => one.label)
      if (glyph !== undefined) icons[name] = glyph
      return [name, { ...labelled(label, name), means: 'What it is set to.', sort: 'text', 'one of': options.map(one => one.id), ...(options.every(one => isSaid(one.label, one.id)) ? {} : { says }) }]
    }))
    const levers = Object.fromEntries((table.controls ?? []).map(({ signal, label, ends, from, lever, says = ends, glyphs }): [string, Spec] => {
      const name = asName(signal)
      if (glyphs !== undefined) icons[name] = glyphs
      return [name, { ...labelled(label, name), means: 'How far it is held towards one of its ends.', sort: 'number', limits: [from, 1], says, 'springs to': 0, ...(lever === undefined ? {} : { lever }) }]
    }))
    return {
      parameters, variables, ...(some(levers) ? { actions: { 'move the levers': { means: 'Holds each lever that is named where it is said, until it is said again.', with: levers } } } : {}),
      ...(some(icons) ? { visuals: { help: { icons } } } : {}),
    }
  }

  const write = (component: Comp): void => {
    const name = definitionOf(component.id)
    if (name === undefined) return void notSaid.push(`name: ${component.id} has no first part`)
    const own = said(component), base = component.is === undefined ? undefined : library.comps.get(component.is), below = base && said(base)
    const does = resolve(library, component, 'function').value, text = described.get(component.id)
    if (typeof does !== 'string') notSaid.push(`means: ${component.id} has no function: ${text === undefined ? 'its label is written' : 'the text at the top of its file is written'}`)
    const inside = body(library, component), more = machine(component, new Set([...Object.keys(own.properties), ...Object.keys(own.parameters)]))
    const contains = Object.fromEntries(Object.entries(assembly(library, component).parts).flatMap(([part, made]): [string, Use][] => {
      const { label } = made, type = typeOf(library, component, made), of = type && definitionOf(type.id)
      return of === undefined ? (notSaid.push(`contains: ${component.id} has "${part}" of no known type`), []) : [[part, { of, ...(label === undefined ? {} : { parameters: { label } }) }]]
    }))
    for (const [what, count] of [['joint', Object.values(inside.frames).filter(frame => frame.joint).length], ['port', Object.keys(inside.ports).length], ['shape', Object.keys(inside.shape).length], ['role', component.roles.length]] as const)
      if (count > 0) notSaid.push(`${what}: ${component.id} has ${count}`)
    const definition: Mutable<Definition> = { form: 'definition/1', name, means: typeof does === 'string' ? does : text ?? component.label ?? component.id }
    const baseName = base && definitionOf(base.id)
    if (baseName !== undefined) definition.of = baseName
    const lists = { properties: differs(own.properties, below?.properties ?? {}), parameters: some({ ...differs(own.parameters, below?.parameters ?? {}), ...more.parameters }), variables: more.variables, actions: more.actions, visuals: more.visuals, contains: some(contains) }
    definitions.push({ ...definition, ...Object.fromEntries(Object.entries(lists).filter(([, list]) => list !== undefined)) })
    for (const type of Object.values(component.types)) write(type)
  }
  for (const component of library.comps.values()) write(component)
  return { definitions, notSaid: [...new Set(notSaid)] }
}
