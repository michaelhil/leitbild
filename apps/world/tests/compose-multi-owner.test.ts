import { afterAll, beforeAll, expect, test } from 'bun:test'
import { displaySpecSchema } from '../src/core/observation/spec.ts'
import { composeVignette } from '../src/features/displays/compose/compose.ts'
import { compileVignette, type ViewScene } from '../src/features/displays/compose/view.ts'
import { fixtureComposeScene } from './fixtures/compose-scenes.ts'
import { blockRows } from '../src/features/displays/compose/element-groups.ts'

let fixture: Awaited<ReturnType<typeof fixtureComposeScene>>, scene: ViewScene
beforeAll(async () => { fixture = await fixtureComposeScene(); scene = await fixture.sceneOf() })
afterAll(async () => { await fixture.close() })
const spec = (topology: object) => displaySpecSchema.parse({ title: 'Two units', question: 'Compare the units and show the requested engine.', subjects: ['unit-one', 'unit-two'], views: [
  { kind: 'values', signals: ['unit-one#speed', 'unit-two#speed'] }, { kind: 'topology', reach: 1, ...topology },
] })

test('a qualified topology follows its owner, independent of subject order', async () => {
  const request = spec({ around: ['unit-two#engine'] })
  for (const subjects of [request.subjects, [...request.subjects].reverse()]) {
    const outcome = await composeVignette(scene, { ...request, subjects })
    if (!outcome.ok) throw Error(JSON.stringify(outcome.issues))
    expect(outcome.state.views.find(view => view.kind === 'topology')).toMatchObject({ objectId: 'unit-two', request: { around: ['engine'] } })
    const view = await compileVignette(scene, outcome.state)
    expect(view.sections.find(section => section.kind === 'topology')).toMatchObject({ objectId: 'unit-two' })
  }
})

test('unqualified anchors matching several owners refuse with actionable qualification guidance', async () => {
  expect(await composeVignette(scene, spec({ around: ['engine'] }))).toMatchObject({ ok: false, issues: [{ path: 'views.1', code: 'unknown_name', message: expect.stringContaining('objectId#element') }] })
  expect(await composeVignette(scene, spec({}))).toMatchObject({ ok: false, issues: [{ path: 'views.1', code: 'unknown_name' }] })
})

test('one topology never invents a graph across owners', async () => {
  expect(await composeVignette(scene, spec({ from: ['unit-one#tank'], to: ['unit-two#engine'] }))).toMatchObject({ ok: false, issues: [{ code: 'not_fitted', message: expect.stringContaining('separate topology view') }] })
})

test('an exact whole-owner around anchor selects its declared overview without treating the object as a node', async () => {
  const outcome = await composeVignette(scene, spec({ around: ['unit-two'] }))
  if (!outcome.ok) throw Error(JSON.stringify(outcome.issues))
  expect(outcome.state.views.find(view => view.kind === 'topology')).toMatchObject({ objectId: 'unit-two', request: { overview: true } })
  expect(await composeVignette(scene, spec({ around: ['unit-two'], from: ['unit-two#tank'] }))).toMatchObject({ ok: false, issues: [{ code: 'unknown_name', message: expect.stringContaining('whole-owner overview') }] })
})

test('long owner names preserve the distinguishing unit identity in each topology heading', async () => {
  const prefix = 'Northern coastal integrated generation and research campus with a deliberately long station name'
  const names = new Map([['unit-one', `${prefix} · Unit 12`], ['unit-two', `${prefix} · Unit 13`]])
  const namedScene: ViewScene = { ...scene, objects: scene.objects.map(object => names.has(object.id) ? { ...object, label: names.get(object.id)! } : object) }
  const request = displaySpecSchema.parse({ title: 'Long owner names', question: 'Show both named units without losing identity.', subjects: ['unit-one', 'unit-two'], views: [
    { kind: 'topology', around: ['unit-one#engine'], reach: 1 }, { kind: 'topology', around: ['unit-two#engine'], reach: 1 },
  ] })
  const outcome = await composeVignette(namedScene, request)
  if (!outcome.ok) throw Error(JSON.stringify(outcome.issues))
  const view = await compileVignette(namedScene, outcome.state)
  expect(view.sections.filter(section => section.kind === 'topology').map(section => section.heading)).toEqual([...names.values()])
})

test('mixed-owner value headings are reserved by composition and keep exact inspection identities', async () => {
  const outcome = await composeVignette(scene, displaySpecSchema.parse({ title: 'Compare speeds', question: 'Compare both units.', subjects: ['unit-one', 'unit-two'], views: [{ kind: 'values', signals: ['unit-one#speed', 'unit-two#speed'] }] }))
  if (!outcome.ok) throw Error(JSON.stringify(outcome.issues))
  const view = await compileVignette(scene, outcome.state)
  const values = view.sections.find(section => section.kind === 'values')
  if (values?.kind !== 'values' || values.blocks === undefined) throw Error('Expected named owner blocks')
  expect(values.blocks.map(block => block.kind === 'owner' && block.label)).toEqual(['Unit One', 'Unit Two'])
  expect(values.rows).toBe(blockRows(values.blocks))
  expect(outcome.state.views.find(section => section.kind === 'values')?.rows).toBe(blockRows(values.blocks))
  expect(values.blocks.flatMap(block => block.kind === 'owner' ? block.values.map(value => value.ref) : [])).toEqual(['unit-one#speed', 'unit-two#speed'])
})

test('ambiguous values refuse with exact alternatives, and a global alerts view cannot conceal a missing quiet owner', async () => {
  const request = (signals: string[], subjects = ['unit-one', 'unit-two']) => displaySpecSchema.parse({ title: 'Compare each unit', question: 'Show each unit and scene alerts.', subjects,
    views: [{ kind: 'values', signals }, { kind: 'alerts', scope: 'scene' }] })
  expect(await composeVignette(scene, request(['SPD']))).toMatchObject({ ok: false, issues: [{ path: 'views.0.signals.0', code: 'unknown_name', message: expect.stringContaining('several subjects') }] })
  expect(await composeVignette(scene, request(['unit-one#speed']))).toMatchObject({ ok: false, issues: [{ path: 'subjects.1', code: 'not_fitted' }] })
  expect(await composeVignette(scene, request(['unit-one#speed'], ['unit-two#speed']))).toMatchObject({ ok: false, issues: [{ path: 'subjects.0', code: 'not_fitted' }] })
  const both = await composeVignette(scene, request(['unit-one#SPD', 'unit-two#SPD']))
  if (!both.ok) throw Error(JSON.stringify(both.issues))
  expect(both.state.views.find(view => view.kind === 'values')).toMatchObject({ refs: ['unit-one#speed', 'unit-two#speed'] })
  const pureAlerts = await composeVignette(scene, displaySpecSchema.parse({ title: 'Scene alerts', question: 'Show all alerts.', subjects: ['unit-one', 'unit-two'], views: [{ kind: 'alerts', scope: 'scene' }] }))
  expect(pureAlerts.ok).toBe(true)
})

test('an owner actually represented by scene alerts may stand beside another owner’s measured values', async () => {
  const alerted = { ...scene, objects: scene.objects.map(object => object.id === 'unit-two' ? { ...object, alerts: [{ id: 'two-high', kind: 'test', severity: 'warning' as const, message: 'Unit Two warning',
    raisedAt: scene.clock!.currentTime, acknowledged: false, priority: 'warning' as const, clock: 'simulation' as const }] } : object) }
  const outcome = await composeVignette(alerted, displaySpecSchema.parse({ title: 'Unit One and Unit Two concern', question: 'Show Unit One speed and the Unit Two alert.', subjects: ['unit-one', 'unit-two'],
    views: [{ kind: 'values', signals: ['unit-one#speed'] }, { kind: 'alerts', scope: 'scene' }] }))
  if (!outcome.ok) throw Error(JSON.stringify(outcome.issues))
  expect(outcome.card.items.some(item => item.subject && 'objectId' in item.subject && item.subject.objectId === 'unit-two')).toBe(true)
})
