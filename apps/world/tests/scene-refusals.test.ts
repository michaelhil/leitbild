// What World refuses of a scene in the form, on the scene's own way in: the one reader (storedSceneSchema) and the compiler
// (compileScene). What the form can say and World does nothing with is refused, naming it, never left out without a word.
import type { Thing } from '@shared/components'
import { describe, expect, test } from 'bun:test'
import { z } from 'zod'
import { worldPlugins } from '../src/app-assembly.ts'
import { compileScene } from '../src/core/scenes/compile.ts'
import { describeScenes } from '../src/core/scenes/describe.ts'
import { sceneFaultsOf, storedSceneSchema, type StoredScene } from '../src/core/scenes/stored.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { builtinScene, worldForm } from '../src/scenes/definitions.ts'
import { plantAt, refusalOf, sceneOf, sceneWith } from './fixtures/scene.ts'

const refusal = (scene: unknown) => refusalOf(scene, worldPlugins)

const monitor = builtinScene('norway-situation-monitor'), border = builtinScene('halden-border'), emergency = builtinScene('halden-emergency')

test('a scene nothing is wrong with begins', async () => {
  for (const scene of [monitor, border, emergency]) expect(await refusal(scene)).toBeUndefined()
})

describe('the texts told about a scene', () => {
  const guidance = { id: 'g', title: 'G', message: 'Said.' }
  for (const [name, texts, why] of [
    ['a word they do not have', { mood: 'calm' }, 'told: "mood" is not a word here'],
    ['a word a text said does not have', { says: [{ event: 'e', at: 0, guidance, loud: true }] }, 'told.says.0: "loud" is not a word here'],
    ['a guide without steps', { guide: { id: 'g', title: 'G' } }, 'told.guide.steps: '],
    ['texts said that are no list', { says: { event: 'e' } }, 'told.says: '],
    ['a record that names its own plugin', { records: { 'situation-monitor': { profileId: 'p', pluginId: 'weather' } } }, 'told.records.situation-monitor: "pluginId" is not a word here'],
  ] as const) test(`${name}: refused as the record is read`, async () => expect(await refusal({ ...monitor, told: { ...monitor.told, ...texts } })).toStartWith(why))

  test('a text said at an event at another second, or under another label, is refused', async () => {
    const [event, happening] = Object.entries(emergency.arranged.events!)[0]!, at = happening.at
    const says = (say: object): unknown => ({ ...emergency, told: { ...emergency.told, says: [{ event, at, guidance, ...say }] } })
    expect(await refusal(says({}))).toBeUndefined()
    expect(await refusal(says({ at: at + 1 }))).toContain(`what is said at ${event} says another second or label`)
    expect(await refusal(says({ label: 'Another label' }))).toContain(`what is said at ${event} says another second or label`)
  })
})

describe('what the form can say and World does nothing with', () => {
  const call = 'tistedal-fall', task = emergency.arranged.parts[call]!
  const on = (act: object) => ({ events: { late: { at: 5, do: [act] } } })
  for (const [name, change, where] of [
    ['where the scene itself lies', { place: { lon: 11, lat: 59 } }, 'place'],
    ['a turned thing', { parts: { ...emergency.arranged.parts, [call]: { ...task, at: { ...task.at, turn: 90 } } } }, `parts.${call}.at.turn`],
    ['a thing above its ground', { parts: { ...emergency.arranged.parts, [call]: { ...task, at: { ...task.at, up: 3 } } } }, `parts.${call}.at.up`],
    ['a thing an event puts in another', on({ add: { new: { ...task } }, in: call }), 'events.late.do.0.in'],
    ['a thing an event brings with parts', on({ add: { new: { ...task, parts: { inner: { ...task } } } } }), 'events.late.do.0.add.new.parts'],
    ['a label an event changes', on({ alter: { [call]: { label: 'New' } } }), `events.late.do.0.alter.${call}.label`],
    ['a place an event changes', on({ alter: { [call]: { at: { lon: 11, lat: 59 } } } }), `events.late.do.0.alter.${call}.at`],
  ] as const) test(`${name}: refused, naming it`, async () => expect(await refusal(sceneWith({ ...emergency, told: { version: 0 } }, change as Partial<StoredScene['arranged']>))).toContain(`${where}: World does nothing with it yet`))

  test('what a connection runs through: refused, naming it', async () => {
    const scene = builtinScene('halden-offsite-power-restoration'), [id, link] = Object.entries(scene.arranged.connections!)[0]!
    expect(await refusal(sceneWith(scene, { connections: { ...scene.arranged.connections, [id]: { ...link, via: [link.a.part] } } }))).toContain(`connections.${id}.via: World does nothing with it yet`)
  })
})

test('what a plugin says against the things together reaches whoever makes the scene, in the plugin\'s words', async () => {
  const railway = (station: string) => sceneOf({ id: 'railway', parts: { line: { is: 'railway-line', set: { line: 'sarpsborg-halden' } }, 'train-1': { is: 'regional-train', set: { direction: 'down', 'on-the-way': { past: 'skjeberg' }, timetable: [{ station, at: 660 }] } } } } as never)
  expect(await refusal(railway('halden'))).toBeUndefined()
  const why = await compileScene(railway('bergen'), worldPlugins, { routing: createDirectRoutingAdapter() }).then(() => null, sceneFaultsOf)
  expect(why).toEqual([{ text: 'train-1: the line has no station bergen; it has sarpsborg, skjeberg, ingedal, berg, halden' }])
})

test('a side is what a role sees: sides without roles are refused', async () => {
  const { roles: _roles, ...unroled } = border.arranged
  expect(await refusal({ ...border, arranged: unroled })).toContain('sides')
})

test('a name that is a role and a group is refused where a role plays it, for it decides what a person sees', async () => {
  const roles = { ...border.arranged.roles, ems: { label: 'EMS desk', class: 'operator', sees: ['red'] } }
  expect(await refusal(sceneWith(border, { roles }))).toContain('roles.ems: it is a role and a thing a person may play; give one of them another name')
})

test('a unit has a drawing once, with no campus there too', async () => {
  const drawing = { is: 'pwr-full-unit' }, scene = (parts: object) => sceneOf({ id: 'one-unit', parts: { 'plant-1': { is: 'pwr', label: 'Unit', at: { lon: 11.47, lat: 59.087 }, set: { start: 'pwr.full-power' }, parts } as never } })
  expect(await refusal(scene({ 'layout-a': { ...drawing, label: 'A' } }))).toBeUndefined()
  expect(await refusal(scene({ 'layout-a': { ...drawing, label: 'A' }, 'layout-b': { ...drawing, label: 'B' } }))).toContain('Physical layout layout-b: plant-1 has this drawing already, layout-a')
})

test('a unit\'s buildings join nothing, as they draw the plant they stand in: joins is refused there, for accepted it would be dropped without a word; a campus takes it', async () => {
  const unit = (said: object) => sceneOf({ id: 'one-unit', parts: { 'plant-1': { ...plantAt('Unit', 11.47, 59.087), parts: { 'layout-a': { is: 'pwr-full-unit', label: 'A', ...said } } } } })
  expect(await refusal(unit({}))).toBeUndefined()
  expect(await refusal(unit({ set: { joins: { unit: { to: 'plant-1' } } } }))).toBe('parts.plant-1.parts.layout-a.set.joins: pwr-full-unit offers no settings')
  const station = builtinScene('halden-normal-operation'), campus = Object.values(station.arranged.parts).find(thing => thing.is === 'pwr-campus')!
  expect(campus.set).toHaveProperty('joins')
  expect(await refusal(station)).toBeUndefined()
})

describe('what a thing is told cannot name another thing', () => {
  for (const [id, event, word] of [['supply-run', 'lighter-truck-upgraded', 'unitId'], ['nordic-frequency-event', 'kvilldal-trip', 'gridId']] as const) test(id, async () => {
    const scene = builtinScene(id), happening = scene.arranged.events![event]!
    const told = happening.do.map(act => 'tell' in act ? { ...act, with: { ...act.with, [word]: 'another' } } : act), [act] = told
    const compiled = await compileScene(storedSceneSchema.parse(sceneWith(scene, { events: { ...scene.arranged.events, [event]: { ...happening, do: told } } })), worldPlugins, { routing: createDirectRoutingAdapter() })
    const inputs = compiled.timeline!.cues.find(cue => cue.id === event)!.actions.flatMap(action => action.type === 'invoke_capability' ? [action.input] : [])
    expect(inputs).toHaveLength(1)
    expect(inputs[0]).toMatchObject({ [word]: 'tell' in act! ? act.to : undefined })
  })
})

describe('a refusal names the thing it is about', () => {
  type Word = { readonly holds?: string; readonly list?: boolean; readonly values?: readonly unknown[]; readonly count?: number; readonly shape?: z.core.JSONSchema.JSONSchema }
  type Component = { readonly name: string; readonly needs?: readonly string[]; readonly unfinished?: string; readonly settings?: Readonly<Record<string, Word>> }
  const roles = describeScenes(worldForm, 'authoring', undefined, []).plugins.flatMap(plugin =>
    Object.values((plugin.plays ?? {}) as Readonly<Record<string, { readonly at?: true; readonly components: readonly Component[] }>>))
  const components = roles.flatMap(({ at, components }) => components.map(c => ({ ...c, at })))
  /** Any value describe says the word takes. */
  const anyOf = (word: Word): unknown => word.values?.[0] ?? (word.list ? [] : word.count !== undefined ? Array(word.count).fill(1) : word.holds === 'truth' ? false
    : word.holds === 'table' ? Object.fromEntries((word.shape!.required ?? []).map(field => [field, 'a'])) : 'a')
  const at = { lon: 11.4, lat: 59.1 }
  const alone = (thing: Thing) => refusal(sceneOf({ id: 'alone', parts: { 'a-thing': { label: 'A thing', ...thing } } }))

  test('every component placed alone, with what describe says it needs, begins or is refused in a sentence that names the thing or a condition', async () => {
    let began = 0
    for (const { name, at: place, needs = [], settings = {} } of components) {
      const why = await alone({ is: name, ...(place !== undefined && { at }), ...(needs.length > 0 && { set: Object.fromEntries(needs.map(word => [word, anyOf(settings[word]!)])) as never }) })
      if (why === undefined) began++
      else expect([name, why]).toEqual([name, expect.stringMatching(/^(?:conditions\.\w+|parts\.a-thing(?:\.set\.[\w.-]+|\.label)?): /)])
      // A word describe says it needs is never what it still lacks.
      for (const word of needs) expect([name, why ?? '']).toEqual([name, expect.not.stringMatching(new RegExp(`it needs [^;]*\\b${word}\\b`))])
    }
    expect(components.length).toBeGreaterThan(20)
    expect(began).toBeGreaterThan(5)
  })

  test('what describe says is unfinished in a component is the sentence that refuses a thing of it which sets nothing more', async () => {
    const plain = components.filter(c => c.needs === undefined)
    const refused = await Promise.all(plain.map(async ({ name, at: place }) => [name, await alone({ is: name, ...(place !== undefined && { at }) })] as const))
    const said = new Map(plain.map(({ name, unfinished }) => [name, unfinished]))
    for (const [name, why] of refused) if (said.get(name) !== undefined) expect([name, why]).toEqual([name, `parts.a-thing: ${said.get(name)}`])
    expect(said.get('ambulance')).toMatch(/mobilize-time.*carry-classes/)
    expect(said.get('fire-engine')).toBeDefined()
  })

  test('what describe says a thing needs, a word or a place, is refused when it is missing, all at once, at the thing', async () => {
    const needing = components.filter(c => c.needs !== undefined && c.name !== 'dispatch-unit')
    expect(needing.length).toBeGreaterThan(5)
    for (const { name, at: place, needs } of needing) expect([name, await alone({ is: name })]).toEqual([name, `parts.a-thing: it needs ${[...needs!, ...(place === true ? ['at { lon, lat }'] : [])].join(', ')}`])
    expect(await alone({ is: 'weather-area' })).toBe('parts.a-thing: it needs at { lon, lat }')
    // What the plugin itself asks beside a word or a place is said at the thing too.
    expect(await alone({ is: 'call', at, set: { icon: 'not-a-symbol' } })).toContain('; parts.a-thing.set.icon: unknown_icon: ')
    // What it asks of the whole scene is said at the scene's conditions.
    expect(await alone({ is: 'call', at, set: { icon: 'flag' } })).toStartWith('conditions.priorities: priorities_required: ')
  })

  test('a place on a thing that has no use for one is refused; a value its plugin cannot read is refused at its word', async () => {
    for (const { name, needs = [], settings = {} } of components.filter(c => c.at === undefined && c.needs !== undefined && c.name !== 'feed')) {
      const set = Object.fromEntries(needs.map(word => [word, anyOf(settings[word]!)])) as never
      expect([name, await alone({ is: name, at, set })]).toEqual([name, expect.stringMatching(/^parts\.a-thing\.at: it has no place on the map; leave it out/)])
    }
    expect(await alone({ is: 'feed', set: { adapter: 'rss', url: 'no address' } })).toStartWith('parts.a-thing.set.url: ')
  })

  test('a thing an event adds is refused where the event adds it, in the same words', async () => {
    const added = (thing: Thing) => refusal(sceneWith({ ...emergency, told: { version: 0 } }, { events: { late: { at: 5, do: [{ add: { new: { label: 'New', ...thing } } }] } } }))
    expect(await added({ is: 'call' })).toBe('events.late.do.0.add.new: it needs icon, at { lon, lat }')
    expect(await added({ is: 'call', at, set: { icon: 'flag' } })).toBeUndefined()
    expect(await added({ is: 'group', at, set: { category: 'Crews' } })).toBe('events.late.do.0.add.new.at: it has no place on the map; leave it out')
  })

  test('an event that could not do what it says when it comes is refused: a unit another event brings is numbered then, and what is set up stays', async () => {
    const at = { lon: 11.4, lat: 59.1 }, label = 'New', group = Object.entries(emergency.arranged.parts).find(([, part]) => part.is === 'group')![0]
    const then = (thing: Thing, ...acts: readonly object[]) =>
      refusal(sceneWith({ ...emergency, told: { version: 0 } }, { events: { late: { at: 5, do: [{ add: { new: thing } }] }, later: { at: 9, do: acts as never } } }))
    const call: Thing = { is: 'call', label, at, set: { icon: 'flag' } }, unit: Thing = { is: Object.entries(emergency.arranged.types!).find(([, kept]) => kept.is === 'ambulance')![0], label, at, set: { group: { to: group } } }
    // A call an event brings keeps its name, so a later event may take it away.
    expect(await then(call, { remove: ['new'] })).toBeUndefined()
    expect(await then(unit, { remove: ['new'] })).toBe('events.later.do.0: new gets a number as its name when it comes, so no later event can tell, alter or remove it; place it from the beginning instead')
    expect(await then(call, { remove: [group] })).toBe(`events.later.do.0: ${group} is part of how the scene is set up; no event can take it away`)
  })
})
