import { sceneCast } from '../../../core/scenes/compile.ts'
import { formGiven } from '../../../core/scenes/components.ts'
import type { StoredScene } from '../../../core/scenes/stored.ts'
import { fieldworkPluginId } from '../../../engines/dispatch/laws/ids.ts'
import { dispatchPlugins } from './engine-harness.ts'

/**
 * Test-only renaming for the generality test: a copy of a scene in which
 * every unit type, tag, task template, load class, priority, property, enum
 * value, service, group, role and side id, every label, code, category and
 * dispatch word is replaced by an opaque token. Each dispatch kind the scene
 * plays is written out in full as a kept setting, so the words its component
 * gives are renamed too. Icons, positions, instance ids and timings stay. The
 * renaming also maps what a scene of the original wrote into the copy's words,
 * so the two scenes can be compared record by record. Production code never
 * imports this file.
 */

type Json = null | boolean | number | string | Json[] | { [key: string]: Json }
type JsonObject = { [key: string]: Json }
export type Namespace = 'type' | 'template' | 'class' | 'priority' | 'property' | 'value' | 'tag' | 'service' | 'group' | 'role' | 'side'

export interface Renaming {
  readonly scene: StoredScene
  /** The token an original id of a namespace became. */
  readonly id: (namespace: Namespace, value: string) => string
  /** A text of the original scene in the copy's words: every original word in it replaced by its token. */
  readonly text: (value: string) => string
}

const isObject = (value: Json | undefined): value is JsonObject => typeof value === 'object' && value !== null && !Array.isArray(value)
const objects = (value: Json | undefined): JsonObject[] => Array.isArray(value) ? value.filter(isObject) : []
const strings = (value: Json | undefined): string[] => Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : []
const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const inline = (word: string): string => word.charAt(0).toLowerCase() + word.slice(1)

/** The namespace of each kind of thing the dispatch plugin plays, by what it plays it as. */
const kindNamespace: Readonly<Record<string, Namespace>> = { unit: 'type', task: 'template', 'load-class': 'class' }

export const renameScene = (original: StoredScene): Renaming => {
  const scene = structuredClone(original) as unknown as { arranged: JsonObject; told: JsonObject }
  const { arranged, told } = scene
  const cast = sceneCast(original.arranged, formGiven(dispatchPlugins))
  const ids = new Map<string, string>()
  const words = new Map<string, string>()
  /** Lexicon words also appear with a lower-case first letter inside sentences. */
  const inlineWords = new Map<string, string>()
  const id = (namespace: Namespace, value: string): string => {
    const key = `${namespace}:${value}`
    if (!ids.has(key)) ids.set(key, `qi${String(ids.size + 1).padStart(3, '0')}`)
    return ids.get(key)!
  }
  const word = (value: string, lexicon = false): string => {
    if (!words.has(value)) words.set(value, `qw${String(words.size + 1).padStart(3, '0')}`)
    if (lexicon) inlineWords.set(inline(value), words.get(value)!)
    return words.get(value)!
  }
  const renameKeys = (record: Json | undefined, namespace: Namespace): Json | undefined =>
    isObject(record) ? Object.fromEntries(Object.entries(record).map(([key, value]) => [id(namespace, key), value])) : record
  const set = (target: JsonObject, key: string, rename: (value: string) => string): void => {
    const value = target[key]
    if (typeof value === 'string') target[key] = rename(value)
  }
  const setList = (target: JsonObject, key: string, rename: (value: string) => string): void => {
    if (Array.isArray(target[key])) target[key] = strings(target[key]).map(rename)
  }
  const renameLexicon = (lexicon: Json | undefined): void => {
    if (!isObject(lexicon)) return
    for (const key of Object.keys(lexicon)) set(lexicon, key, value => word(value, true))
  }
  const enumTypes = new Map<string, boolean>()

  // The groups of the scene, things a person may play, and the dispatch kinds it plays, each written out in full.
  const groups = new Set(cast.things.filter(({ plugin, thing }) => plugin.descriptor.id === fieldworkPluginId && thing.as === 'group').map(({ thing }) => thing.id))
  const kinds = [...cast.kept, ...cast.named].filter(({ plugin, kind }) => plugin.descriptor.id === fieldworkPluginId && kindNamespace[kind.as] !== undefined).map(({ kind }) => kind)
  const kindKeys = new Map(kinds.map(kind => [kind.id, id(kindNamespace[kind.as]!, kind.id)]))
  // Another plugin's kept settings stay as they are.
  const kept: JsonObject = Object.fromEntries(Object.entries(isObject(arranged.types) ? arranged.types : {}).filter(([key]) => !kindKeys.has(key)))
  /** The kinds played as `as`, each kept under its token with every setting in force, of the component it is; their
   *  settings, to rename. */
  const written = (as: string): JsonObject[] => kinds.filter(kind => kind.as === as).map(kind => {
    const said = structuredClone(kind.inForce) as JsonObject
    kept[kindKeys.get(kind.id)!] = { is: kind.is, ...(kind.label === undefined ? {} : { label: word(kind.label) }), set: said }
    return said
  })

  // Roles, sides, and what each role sees and plays: a role or a group.
  if (isObject(arranged.roles)) {
    arranged.roles = Object.fromEntries(Object.entries(arranged.roles).map(([key, role]) => {
      if (!isObject(role)) return [key, role]
      set(role, 'label', value => word(value))
      if (Array.isArray(role.sees)) setList(role, 'sees', value => id('side', value))
      setList(role, 'plays', value => groups.has(value) ? id('group', value) : id('role', value))
      return [id('role', key), role]
    }))
  }
  if (isObject(arranged.sides)) {
    arranged.sides = Object.fromEntries(Object.entries(arranged.sides).map(([key, side]) => {
      if (!isObject(side)) return [key, side]
      set(side, 'label', value => word(value))
      setList(side, 'hostile', value => id('side', value))
      return [id('side', key), side]
    }))
  }
  if (isObject(told.wording)) renameLexicon(told.wording.fieldwork)
  if (isObject(arranged.conditions)) for (const priority of objects(arranged.conditions.priorities)) {
    set(priority, 'id', value => id('priority', value))
    set(priority, 'label', value => word(value))
    set(priority, 'code', value => word(value))
  }
  for (const loadClass of written('load-class')) {
    set(loadClass, 'code', value => word(value))
    if (isObject(loadClass.noun)) for (const key of ['one', 'other']) set(loadClass.noun, key, value => word(value))
  }
  for (const said of written('unit')) {
    setList(said, 'tags', value => id('tag', value))
    renameLexicon(said.lexicon)
    setList(said, 'provides', value => id('service', value))
    setList(said, 'carry-classes', value => id('class', value))
    setList(said, 'accepts', value => id('class', value))
    setList(said, 'targets', value => id('tag', value))
    for (const property of objects(said.properties)) {
      enumTypes.set(String(property.id), property.kind === 'enum')
      set(property, 'id', value => id('property', value))
      set(property, 'label', value => word(value))
      set(property, 'unit', value => word(value))
      if (property.kind === 'enum') {
        for (const option of objects(property.values)) {
          set(option, 'id', value => id('value', value))
          set(option, 'label', value => word(value))
        }
        set(property, 'default', value => id('value', value))
      }
    }
    const stepLost = said['on-step-lost']
    if (isObject(stepLost)) {
      set(stepLost, 'createTask', value => id('template', value))
      stepLost.perStep = renameKeys(stepLost.perStep, 'class') ?? null
    }
  }
  /** A unit's values: each by its property's token, and an enum's value by its own. */
  const renameValues = (record: Json | undefined): Json | undefined => isObject(record)
    ? Object.fromEntries(Object.entries(record).map(([key, value]) => [id('property', key), enumTypes.get(key) === true && typeof value === 'string' ? id('value', value) : value]))
    : record
  for (const template of written('task')) {
    set(template, 'priority', value => id('priority', value))
    for (const requirement of objects(template.requires)) {
      set(requirement, 'provides', value => id('service', value))
      if (isObject(requirement.label)) for (const key of ['one', 'other']) set(requirement.label, key, value => word(value))
      for (const condition of objects(requirement.where)) {
        const property = String(condition.property)
        set(condition, 'property', value => id('property', value))
        if (enumTypes.get(property) === true) set(condition, 'equals', value => id('value', value))
      }
    }
  }
  arranged.types = kept

  /** A thing's settings and a tell's input name sides, groups, templates, priorities, classes and properties (a unit's
   *  values, by property), and carry labels and reasons. */
  const renameWords = (input: JsonObject): void => {
    set(input, 'label', value => word(value))
    set(input, 'side', value => id('side', value))
    set(input, 'group', value => id('group', value))
    if (isObject(input.group)) set(input.group, 'to', value => id('group', value))
    set(input, 'reason', value => word(value))
    set(input, 'type', value => id('type', value))
    set(input, 'template', value => id('template', value))
    set(input, 'priority', value => id('priority', value))
    if (input.loads !== undefined) input.loads = renameKeys(input.loads, 'class') ?? null
    if (input.values !== undefined) input.values = renameValues(input.values) ?? null
  }
  /** The things of a table: a group by its token, with its label, heading and side; every other one by its own name, of
   *  its kind's token, with its label and settings. */
  const renameThings = (things: Json | undefined): Json | undefined => isObject(things) ? Object.fromEntries(Object.entries(things).map(([key, thing]) => {
    if (!isObject(thing)) return [key, thing]
    set(thing, 'label', value => word(value))
    set(thing, 'is', value => kindKeys.get(value) ?? value)
    const said = isObject(thing.set) ? thing.set : {}
    if (groups.has(key)) {
      set(said, 'category', value => word(value))
      set(said, 'side', value => id('side', value))
      return [id('group', key), thing]
    }
    renameWords(said)
    return [key, thing]
  })) : things
  arranged.parts = renameThings(arranged.parts) ?? {}
  if (isObject(arranged.events)) {
    for (const happening of Object.values(arranged.events)) {
      if (!isObject(happening)) continue
      for (const act of objects(happening.do)) {
        if (act.add !== undefined) act.add = renameThings(act.add) ?? null
        if (isObject(act.with)) renameWords(act.with)
      }
    }
  }

  const replacements = [...[...words].map(([from, to]) => [from, to] as const), ...inlineWords]
    .sort((a, b) => b[0].length - a[0].length)
    .map(([from, to]) => [new RegExp(`(?<![\\w-])${escape(from)}(?![\\w-])`, 'g'), to] as const)
  return {
    scene: scene as unknown as StoredScene,
    id: (namespace, value) => {
      const token = ids.get(`${namespace}:${value}`)
      if (token === undefined) throw new Error(`${namespace} ${value} was not renamed`)
      return token
    },
    text: value => {
      const exact = words.get(value)
      if (exact !== undefined) return exact
      return replacements.reduce((text, [pattern, to]) => text.replace(pattern, to), value)
    },
  }
}
