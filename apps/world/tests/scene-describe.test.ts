// What describe gives whoever writes a scene (core/scenes/describe.ts): the form's own words, and of each plugin its roles,
// their components and the words each sets, read from the schema the plugin checks a thing of the role with. Every word a
// prepared scene sets is answered there, a table with the shape its value is checked with; the form's text names the
// words the form reads; and describe gives words, never a scene.
import { behind, faults, type Scene, type Settings, type Things } from '@shared/components'
import { describe, expect, test } from 'bun:test'
import { z } from 'zod'
import { createWorldApplicationAssembly } from '../src/app-assembly.ts'
import { UNREAD } from '../src/core/scenes/compile.ts'
import { describeScenes } from '../src/core/scenes/describe.ts'
import { sceneFormWords, textsSchema } from '../src/core/scenes/form.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { builtinScenes, worldForm } from '../src/scenes/definitions.ts'

type Word = { readonly holds?: string; readonly list?: boolean; readonly shape?: z.core.JSONSchema.JSONSchema; readonly description?: string }
type Component = { readonly name: string; readonly is?: string; readonly person?: true; readonly settings?: Readonly<Record<string, Word>>; readonly values?: Settings; readonly needs?: readonly string[]; readonly unfinished?: string; readonly tells?: readonly string[] }
type Plugin = { readonly id: string; readonly plays?: Readonly<Record<string, { readonly as: string; readonly at?: string; readonly components: readonly Component[] }>>; readonly conditions?: Readonly<Record<string, Word>> | readonly string[]; readonly tells?: readonly string[]; readonly guide?: unknown; readonly records?: unknown }

const installed = createWorldApplicationAssembly({ routing: createDirectRoutingAdapter() }).runtimeAdapters
  .flatMap(({ id: runtimeId, pluginId, capabilities }) => capabilities.map(capability => ({ pluginId, runtimeId, capability })))
const authoring = describeScenes(worldForm, 'authoring', undefined, installed)
const plugins = authoring.plugins as unknown as readonly Plugin[]
const components = new Map(plugins.flatMap(plugin => Object.values(plugin.plays ?? {}).flatMap(role => role.components.map(c => [c.name, c] as const))))
/** A component's words as describe gives them: its base's and its own. */
const wordsOf = (name: string): Readonly<Record<string, Word>> => {
  const c = components.get(name)
  return c === undefined ? {} : { ...(c.is === undefined ? {} : wordsOf(c.is)), ...c.settings }
}
const conditions: Readonly<Record<string, Word>> = Object.assign({}, ...plugins.map(plugin => plugin.conditions))

/** Why a value set for a word is not answered by describe: no word, a table without its shape, or a value its shape refuses. */
const unanswered = (words: Readonly<Record<string, Word>>, word: string, value: unknown): string | undefined => {
  const offered = words[word]
  if (offered === undefined) return 'describe does not answer it'
  if (offered.holds !== 'table' || value === null) return undefined
  if (offered.shape === undefined) return 'a table without its shape'
  const parsed = z.fromJSONSchema(offered.shape).safeParse(value)
  return parsed.success ? undefined : `its shape refuses it: ${parsed.error.issues.map(issue => `${issue.path.join('.')} ${issue.message}`).join('; ')}`
}

describe('describe answers every word the prepared scenes set', () => {
  test('on a part, a kept setting, an event and a condition, a table with the shape its value passes', () => {
    const wrong: string[] = [], tables = new Set<string>()
    let checked = 0
    for (const { arranged } of builtinScenes) {
      const scene = arranged as Scene, named = new Map<string, string>()
      const component = (is: string) => behind(scene, { is }).is
      const check = (is: string, set: Settings | undefined, where: string) => {
        const words = wordsOf(component(is))
        for (const [word, value] of Object.entries(set ?? {})) {
          checked++
          if (words[word]?.holds === 'table') tables.add(`${component(is)}.${word}`)
          const why = unanswered(words, word, value)
          if (why !== undefined) wrong.push(`${scene.id} ${where}.set.${word} (${component(is)}): ${why}`)
        }
      }
      const stand = (things: Things | undefined, where: string): void => {
        for (const [id, thing] of Object.entries(things ?? {})) {
          named.set(id, thing.is)
          check(thing.is, thing.set, `${where}.${id}`)
          stand(thing.parts, `${where}.${id}.parts`)
        }
      }
      stand(scene.parts, 'parts')
      for (const [id, kept] of Object.entries(scene.types ?? {})) check(kept.is, kept.set, `types.${id}`)
      for (const [id, happening] of Object.entries(scene.events ?? {}).sort((a, b) => a[1].at - b[1].at)) for (const act of happening.do) {
        if ('add' in act) stand(act.add, `events.${id}.add`)
        if ('alter' in act) for (const [name, alteration] of Object.entries(act.alter)) check(named.get(name)!, alteration.set, `events.${id}.alter.${name}`)
      }
      for (const [word, value] of Object.entries(scene.conditions)) {
        if (word === 'date') continue
        checked++
        if (conditions[word]?.holds === 'table') tables.add(`conditions.${word}`)
        const why = unanswered(conditions, word, value)
        if (why !== undefined) wrong.push(`${scene.id} conditions.${word}: ${why}`)
      }
    }
    expect(wrong).toEqual([])
    expect(checked).toBeGreaterThan(100)
    // The prepared scenes set tables of every kind: a plugin's own, the library's that a plugin reads, and conditions.
    const kinds = ['values', 'loads', 'requires', 'noun', 'lexicon', 'properties', 'on-step-lost', 'joins', 'keyframes', 'priorities', 'atmosphere', 'surface']
    expect(kinds.filter(word => ![...tables].some(seen => seen.endsWith(`.${word}`)))).toEqual([])
  })

  test('every table a component or a condition holds has its shape, and every word what it takes', () => {
    const shapeless = [
      ...[...components.values()].flatMap(c => Object.entries(c.settings ?? {}).filter(([, word]) => word.holds === 'table' && word.shape === undefined).map(([word]) => `${c.name}.${word}`)),
      ...Object.entries(conditions).filter(([, word]) => word.holds === 'table' && word.shape === undefined).map(([word]) => `conditions.${word}`),
    ]
    expect(shapeless).toEqual([])
    // Each component of each plugin's role is played by that plugin, and the plant's words are its loops' variables too.
    const plant = wordsOf('pwr')
    expect(plant.start).toMatchObject({ values: expect.arrayContaining(['pwr.full-power']), description: 'Operating point it starts at' })
    expect(plant['start-overrides']).toMatchObject({ holds: 'table', shape: { type: 'object' } })
    expect(Object.keys(plant).length).toBeGreaterThan(100)
    expect(conditions.gridResolution?.description).toContain('H3 ground-cell resolution')
    expect(JSON.stringify(conditions.atmosphere?.shape)).toContain('wind comes FROM')
    expect(wordsOf('weather-area').keyframes?.description).toContain('not timed step changes')
    expect(wordsOf('dispatch-unit').group).toEqual({ holds: 'thing', description: 'The group it answers to' })
    expect(wordsOf('dispatch-unit').speed).toMatchObject({ unit: 'm/s' })
    expect(components.get('weather-probe')).not.toHaveProperty('settings')
  })
})

test('describe says which words a thing must set, as its component gives them no value, and which roles have a place', () => {
  const needs = (name: string) => components.get(name)!.needs
  expect(['pwr', 'call', 'group', 'feed', 'dispatch-unit'].map(needs)).toEqual([['start'], ['icon'], ['category'], ['adapter'], ['icon', 'tags', 'public']])
  // A library type gives what its base leaves to it.
  expect(needs('ambulance')).toBeUndefined()
  const places = Object.fromEntries(plugins.flatMap(plugin => Object.entries(plugin.plays ?? {}).map(([role, { at }]) => [role, at])))
  expect(places).toMatchObject({ 'dispatch-unit': true, call: true, 'power-plant': true, 'weather-probe': true })
  for (const role of ['group', 'load-class', 'site-layout', 'feed', 'watched-area']) expect([role, role in places, places[role]]).toEqual([role, true, undefined])
})

describe('describe gives what there is at catalog, and every word at authoring', () => {
  test('catalog: roles, components and what each plugin owns; authoring: words, values, tells and guide', () => {
    const catalog = describeScenes(worldForm, 'catalog', undefined, []).plugins as unknown as readonly Plugin[]
    expect(catalog.map(plugin => plugin.id)).toEqual(plugins.map(plugin => plugin.id))
    for (const plugin of catalog) {
      expect(plugin).not.toHaveProperty('guide')
      for (const role of Object.values(plugin.plays ?? {})) for (const c of role.components) expect(Object.keys(c).filter(key => ['settings', 'values', 'needs', 'unfinished', 'tells'].includes(key))).toEqual([])
      if (plugin.conditions !== undefined) expect(Array.isArray(plugin.conditions)).toBe(true)
    }
    // Not with expect.any in toMatchObject: bun writes the matchers into the plugin's own guide, and the next test file reads it.
    for (const { guide } of plugins) expect(Object.values(guide ?? {}).map(text => typeof text)).toEqual(['string', 'string', 'string'])
    // A component made from another of the same role gives only what differs: the dispatch library's types its values.
    const ambulance = components.get('ambulance')!
    expect(ambulance).toMatchObject({ is: 'dispatch-unit', values: { icon: 'ambulance' } })
    expect(ambulance).not.toHaveProperty('settings')
    expect(components.get('dispatch-unit')!.tells!.length).toBeGreaterThan(0)
    expect(components.get('group')!.person).toBe(true)
    // Plugins named: only those, and the commands of their runtimes.
    const weather = describeScenes(worldForm, 'catalog', new Set(['weather']), installed)
    expect(weather.plugins.map(plugin => plugin.id)).toEqual(['weather'])
    expect(weather.commands.map(command => command.id)).toEqual(['world.weather.create', 'world.weather.set-enabled', 'world.weather.intervene-ground'])
    for (const command of weather.commands) expect(Object.keys(command)).toEqual(['id', 'title', 'description', 'pluginId', 'runtimeId'])
    expect(describeScenes(worldForm, 'authoring', new Set(['weather']), installed).commands[0]).toHaveProperty('inputSchema')
    // Only what an event can give: a plant's variables written and its actions invoked, no proposal, decision, ramp,
    // acknowledgement or reset.
    expect(authoring.commands.filter(command => command.pluginId === 'process-plant').map(command => command.id)).toEqual(['world.process-plant.control.write', 'world.process-plant.action.invoke'])
  })

  test('what it says a plugin can be told is a command an event can give: the weather is not told to update', () => {
    const commands = new Set(authoring.commands.map(command => command.id))
    for (const { id, tells = [] } of plugins) for (const name of tells) expect([id, name, commands.has(`world.${id}.${name}`)]).toEqual([id, name, true])
    expect(plugins.find(plugin => plugin.id === 'weather')!.tells).toEqual(['create', 'set-enabled', 'intervene-ground'])
  })

  test('it describes words, never a scene: no prepared scene, event or text of one is in it', () => {
    const given = JSON.stringify([describeScenes(worldForm, 'catalog', undefined, []), authoring])
    const said = builtinScenes.flatMap(({ arranged, told }) => [
      arranged.id, arranged.label,
      ...Object.keys(arranged.events ?? {}), ...Object.values(arranged.events ?? {}).flatMap(happening => happening.label ?? []),
      ...(told?.objectives ?? []),
    ]).filter(text => text.length >= 8)
    expect(said.length).toBeGreaterThan(12)
    expect(said.filter(text => given.includes(JSON.stringify(text).slice(1, -1)))).toEqual([])
  })
})

describe("the form's own words", () => {
  /** The words a table of the form takes, as the form refuses a word it does not take (packages/components, faults). */
  const takes = (raw: object, where: string): readonly string[] => {
    const finding = faults(raw).find(found => found.code === 'unknown-key' && found.where === where)
    if (finding === undefined) throw new Error(`no words at ${where}`)
    return finding.text.slice(finding.text.indexOf('the words are ') + 'the words are '.length).split(', ')
  }
  const scene = { format: 'scene/1', id: 's', label: 'S', conditions: {} }
  const each = {
    scene: takes({ ...scene, parts: {}, unknown: 1 }, 'scene'),
    thing: takes({ ...scene, parts: { a: { is: 'x', unknown: 1 } } }, 'parts.a'),
    kept: takes({ ...scene, parts: {}, types: { k: { is: 'x', unknown: 1 } } }, 'types.k'),
    connection: takes({ ...scene, parts: {}, connections: { c: { unknown: 1 } } }, 'connections.c'),
    side: takes({ ...scene, parts: {}, sides: { s: { label: 'S', colour: '#000000', unknown: 1 } } }, 'sides.s'),
    role: takes({ ...scene, parts: {}, roles: { r: { label: 'R', sees: 'all', unknown: 1 } } }, 'roles.r'),
    event: takes({ ...scene, parts: {}, events: { e: { at: 0, do: [{ remove: [] }], unknown: 1 } } }, 'events.e'),
    add: takes({ ...scene, parts: {}, events: { e: { at: 0, do: [{ add: {}, unknown: 1 }] } } }, 'events.e'),
    alteration: takes({ ...scene, parts: { a: { is: 'x' } }, events: { e: { at: 0, do: [{ alter: { a: { unknown: 1 } } }] } } }, 'events.e'),
    remove: takes({ ...scene, parts: {}, events: { e: { at: 0, do: [{ remove: [], unknown: 1 }] } } }, 'events.e'),
    write: takes({ ...scene, parts: {}, events: { e: { at: 0, do: [{ write: { conditions: {} }, unknown: 1 }] } } }, 'events.e'),
    tell: takes({ ...scene, parts: {}, events: { e: { at: 0, do: [{ tell: 't', by: 'p', unknown: 1 }] } } }, 'events.e'),
  }
  /** The words the text gives of a table: those World does nothing with yet are left out of it. */
  const read = (table: keyof typeof each) => each[table].filter(word => !(UNREAD as Readonly<Record<string, readonly string[]>>)[table]?.includes(word))
  const told = Object.keys((textsSchema as unknown as z.ZodObject).shape)

  test('names every word the form reads and World takes, a table as the form writes it', () => {
    const named = (word: string) => new RegExp(`(^|[\\s{("])${word}([\\s,:})"]|$)`, 'm').test(sceneFormWords)
    expect(Object.values(each).flat().length).toBeGreaterThan(30)
    expect([...Object.keys(each).flatMap(table => read(table as keyof typeof each)), ...told].filter(word => !named(word))).toEqual([])
    // A table whose words it lists, in the form's order.
    for (const table of ['thing', 'kept', 'connection', 'side', 'event', 'alteration'] as const) expect(sceneFormWords).toContain(`{ ${read(table).join(', ')} }`)
    expect(sceneFormWords).toContain(`told: ${told[0]}`)
    // Where World writes from and told.version itself, and where a send keeps them.
    expect(sceneFormWords).toContain('A scene sent to /api/scenes keeps told.version and arranged.from as they were read')
  })

  test('is short enough to give whole, beside every plugin', () => {
    expect(sceneFormWords.length).toBeLessThan(2_000)
    expect(authoring.form).toBe(sceneFormWords)
  })
})

describe('how a plugin is judged, and where to read more', () => {
  const catalog = describeScenes(worldForm, 'catalog', undefined, []).plugins as unknown as ReadonlyArray<Plugin & { readonly wiki?: ReadonlyArray<{ readonly title: string; readonly href: string }>; readonly judging?: string; readonly guidance?: string }>
  const ids = new Set([
    ...installed.map(({ capability }) => capability.id),
    ...worldForm.plugins.flatMap(plugin => (plugin.workspaceCapabilities ?? []).map(capability => capability.id)),
  ])

  test('at every detail each plugin gives its wiki pages, and one sentence on how a play of it is judged', () => {
    for (const given of [catalog, plugins as typeof catalog]) for (const { id, wiki, judging } of given) {
      expect([id, (wiki ?? []).length > 0]).toEqual([id, true])
      for (const page of wiki!) expect(page.href).toStartWith('/wiki?path=world%2F')
      expect([id, typeof judging, /\.\s/.test(judging ?? ''), judging?.endsWith('.')]).toEqual([id, 'string', false, true])
    }
    expect(catalog.find(plugin => plugin.id === 'fieldwork')!.guidance).toStartWith('Dispatch: read world.fieldwork.situation')
  })

  test("the reads a plugin's judging names are its own capabilities, and the dispatch outcomes are among them", () => {
    for (const { id, judging } of catalog) {
      const named = judging!.match(new RegExp(`world\\.${id}\\.[a-z][a-z.-]*[a-z]`, 'g')) ?? []
      for (const read of named) expect([id, read, ids.has(read)]).toEqual([id, read, true])
    }
    expect(catalog.find(plugin => plugin.id === 'fieldwork')!.judging).toContain('world.fieldwork.outcomes')
  })
})
