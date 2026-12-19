// What World refuses of a scene in the form, on the scene's own way in: the one reader (storedSceneSchema) and the compiler
// (compileScene). What the form can say and World does nothing with is refused, naming it, never left out without a word.
import { describe, expect, test } from 'bun:test'
import { worldPacks } from '../src/app-assembly.ts'
import { compileScene } from '../src/core/scenes/compile.ts'
import { storedSceneSchema, type StoredScene } from '../src/core/scenes/stored.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { builtinScene } from '../src/scenarios/definitions.ts'
import { plantAt, refusalOf, sceneOf, sceneWith } from './fixtures/scene.ts'

const refusal = (scene: unknown) => refusalOf(scene, worldPacks)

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
    ['a record that names its own plugin', { records: { 'situation-monitor': { profileId: 'p', packId: 'weather' } } }, 'told.records.situation-monitor: "packId" is not a word here'],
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
  const call = 'task:tistedal-fall', task = emergency.arranged.parts[call]!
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

test('a side is what a role sees: sides without roles are refused', async () => {
  const { roles: _roles, ...unroled } = border.arranged
  expect(await refusal({ ...border, arranged: unroled })).toContain('sides')
})

test('a name that is a role and a group is refused where a role plays it, for it decides what a person sees', async () => {
  const roles = { ...border.arranged.roles, ems: { label: 'EMS desk', class: 'operator', sees: ['red'] } }
  expect(await refusal(sceneWith(border, { roles }))).toContain('roles.ems: it is a role and a thing a person may play; give one of them another name')
})

test('a unit has a drawing once, with no campus there too', async () => {
  const drawing = { is: 'pwr-full-unit' }, scene = (parts: object) => sceneOf({ id: 'one-unit', parts: { 'plant:1': { is: 'pwr', label: 'Unit', at: { lon: 11.47, lat: 59.087 }, set: { start: 'pwr.full-power' }, parts } as never } })
  expect(await refusal(scene({ 'layout:a': { ...drawing, label: 'A' } }))).toBeUndefined()
  expect(await refusal(scene({ 'layout:a': { ...drawing, label: 'A' }, 'layout:b': { ...drawing, label: 'B' } }))).toContain('Physical layout layout:b: plant:1 has this drawing already, layout:a')
})

test('a unit\'s buildings join nothing, as they draw the plant they stand in: joins is refused there, for accepted it would be dropped without a word; a campus takes it', async () => {
  const unit = (said: object) => sceneOf({ id: 'one-unit', parts: { 'plant:1': { ...plantAt('Unit', 11.47, 59.087), parts: { 'layout:a': { is: 'pwr-full-unit', label: 'A', ...said } } } } })
  expect(await refusal(unit({}))).toBeUndefined()
  expect(await refusal(unit({ set: { joins: { unit: { to: 'plant:1' } } } }))).toBe('parts.plant:1.parts.layout:a.set.joins: pwr-full-unit offers no settings')
  const station = builtinScene('halden-normal-operation'), campus = Object.values(station.arranged.parts).find(thing => thing.is === 'pwr-campus')!
  expect(campus.set).toHaveProperty('joins')
  expect(await refusal(station)).toBeUndefined()
})

describe('what a thing is told cannot name another thing', () => {
  for (const [id, event, word] of [['supply-run', 'lighter-truck-upgraded', 'unitId'], ['nordic-frequency-event', 'kvilldal-trip', 'gridId']] as const) test(id, async () => {
    const scene = builtinScene(id), happening = scene.arranged.events![event]!
    const told = happening.do.map(act => 'tell' in act ? { ...act, with: { ...act.with, [word]: 'another' } } : act), [act] = told
    const compiled = await compileScene(storedSceneSchema.parse(sceneWith(scene, { events: { ...scene.arranged.events, [event]: { ...happening, do: told } } })), worldPacks, { routing: createDirectRoutingAdapter() })
    const inputs = compiled.timeline!.cues.find(cue => cue.id === event)!.actions.flatMap(action => action.type === 'invoke_capability' ? [action.input] : [])
    expect(inputs).toHaveLength(1)
    expect(inputs[0]).toMatchObject({ [word]: 'tell' in act! ? act.to : undefined })
  })
})
