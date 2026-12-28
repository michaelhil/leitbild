import { expect, test } from 'bun:test'
import { plugin } from 'bun'
import { compile } from 'svelte/compiler'
import { render } from 'svelte/server'
import { LEAD_ROWS } from '../src/features/displays/compose/defaults.ts'
import { FLOW_ROOM, flowWithin, overviewOf, scopeWithin } from '../src/features/displays/compose/topology.ts'
import { placedFlow } from '../src/features/displays/topology/flow-sizing.ts'
import { observationShapes } from '../src/core/observation/capabilities.ts'
import type { IsoTimestamp, SceneId } from '../src/core/model/index.ts'
import { compileLfr } from '../src/engines/lead-plant/laws/definition.ts'
import { lfrControls } from '../src/engines/lead-plant/laws/model.ts'
import { answerLfrQuery } from '../src/plugins/lfr-1/queries.ts'
import { createLfrUnit } from '../src/engines/lead-plant/laws/sim/unit.ts'
import { BESIDE_GAP_PX, COLUMN_PX, VIGNETTE_INSET_PX, VIGNETTE_ROW_PX } from '../src/ui/embed/vignette/grid.ts'
import { FIT_MIN_ZOOM } from '../src/ui/process-display/display-zoom.ts'
import { runScene } from './fixtures/lfr-1-scene.ts'

plugin({ name: 'svelte', setup: build => { build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => ({ contents: compile(await Bun.file(path).text(), { filename: path, generate: 'server' }).js.code, loader: 'js' })) } })

const objectId = 'unit'
const ask = (kind: 'declarations' | 'topology', input: unknown): unknown => answerLfrQuery({
  request: { capabilityId: `world.lfr-1.observation.${kind}`, input }, units: new Map([[objectId, createLfrUnit({ plant: compileLfr(objectId), sceneId: 'run:lfr' as SceneId })]]),
  objects: new Map(), simulationTime: '2026-01-01T00:00:00.000Z' as IsoTimestamp, recording: null,
})

test('the overview has room for the whole plant: four pairs, turbine, condenser, top heater, air path and electrical supply', () => {
  const graph = observationShapes.topology.output.parse(ask('topology', { objectId }))
  if (!('nodes' in graph)) throw new Error('nothing drawn')
  const declaration = observationShapes.declarations.output.parse(ask('declarations', { objectIds: [objectId] })).declarations[0]!
  if (!('observables' in declaration)) throw new Error('nothing declared')
  const declared = new Map(declaration.observables.map(observable => [observable.ref, observable]))
  const drawn = overviewOf(graph)!
  const parts = drawn.graph.nodes.map(node => node.id)
  for (const id of ['GCB', 'BUSA', 'BUSB', 'DGA', 'DGB', 'BATA', 'BATB', 'CORE', 'SGA', 'SGB', 'SGC', 'SGD', 'LP1', 'LP2', 'LP8', 'TG', 'COND', 'TOP', 'BYP', 'DMP', 'RVAC', 'GRID', 'OX', 'VESSEL', 'RT']) expect(parts).toContain(id)
  // Nothing overlaps, nothing is cut off, and each item, line and text has its place.
  expect(placedFlow(drawn, drawn.graph.overview!.places!, FLOW_ROOM, ref => declared.get(ref)).findings).toEqual([])

  // The two lead pumps of a pair are one symbol that counts those that run.
  const placed = placedFlow(drawn, drawn.graph.overview!.places!, FLOW_ROOM, ref => declared.get(ref)).drawn.layout.nodes
  expect(placed.flatMap(node => node.members === undefined ? [] : [node.members])).toEqual([['LP1', 'LP2'], ['LP3', 'LP4'], ['LP5', 'LP6'], ['LP7', 'LP8']])

  // Whatever a person can work is offered at an item of the picture.
  expect(lfrControls.flatMap(({ at }): ReadonlyArray<string> => at).filter(id => !parts.includes(id))).toEqual([])

  // The card of the gas leads with the two readings that tell a leak from a meter that is off: under an alarm it has room for no more.
  const leads = declaration.elements.find(({ id }) => id === 'VESSEL')!.lead!
  expect(leads.slice(0, 2)).toEqual(['unit#VESSEL.moisture', 'unit#VESSEL.hydrogen'] as unknown as typeof leads); expect(leads.filter(ref => !declared.has(ref))).toEqual([])

  // Each reading hangs on an element a person can open, and no part is lost: joined ones are read in their equipment.
  const elements = new Set(declaration.elements.map(element => element.id))
  expect(declaration.observables.filter(observable => observable.element !== undefined && !elements.has(observable.element))).toEqual([])
  const one = observationShapes.declarations.output.parse(ask('declarations', { objectIds: [objectId], elementIds: ['SGB'] })).declarations[0]!
  expect('observables' in one && one.observables.map(observable => observable.ref)).toContain('unit#SG3.leadOutletTemperature')
})

test('the page of the reactor shows its whole width in a window of 1440 by 900, with all four pairs of steam generators', () => {
  const graph = observationShapes.topology.output.parse(ask('topology', { objectId }))
  const declaration = observationShapes.declarations.output.parse(ask('declarations', { objectIds: [objectId] })).declarations[0]!
  if (!('nodes' in graph) || !('observables' in declaration)) throw new Error('nothing drawn')
  const declared = new Map(declaration.observables.map(observable => [observable.ref, observable]))
  const around = scopeWithin(graph, { around: ['CORE'], reach: 1 })
  if (!around.ok) throw new Error(around.reason)
  const { layout } = flowWithin(around.scoped, ref => declared.get(ref))!
  expect(layout.nodes.map(node => node.id)).toEqual(expect.arrayContaining(['CORE', 'SGA', 'SGB', 'SGC', 'SGD', 'LP1', 'LP3', 'LP5', 'LP7', 'OX', 'VESSEL', 'RT']))
  // What such a window leaves its page, beside the bar that scrolls it down, at the smallest size a page opens in.
  const bodyWidth = 1401
  expect((layout.width * VIGNETTE_ROW_PX + BESIDE_GAP_PX + COLUMN_PX + 2 * VIGNETTE_INSET_PX) * FIT_MIN_ZOOM).toBeLessThanOrEqual(bodyWidth)
})

test('the reactor leads with the two thermometers of its cold side, the core inlet and the bottom of the pool, under each other', () => {
  const declaration = observationShapes.declarations.output.parse(ask('declarations', { objectIds: [objectId], elementIds: ['CORE'] })).declarations[0]!
  if (!('observables' in declaration)) throw new Error('nothing declared')
  const lead = declaration.elements.find(({ id }) => id === 'CORE')!.lead!.map(String), inlet = lead.indexOf('unit#CORE.inletTemperature')
  expect(lead[inlet + 1]).toBe('unit#COLD.bottomTemperature')
  // Every one is a reading the unit declares, and after a trip, when the state of the rods takes the first of the eight rows, both still have one.
  expect(lead.filter(ref => !declaration.observables.some(observable => String(observable.ref) === ref))).toEqual([])
  expect(inlet + 2).toBeLessThan(LEAD_ROWS)
})

test('the shutdown rods have a card of their own, which the card of the reactor lists', () => {
  const declaration = observationShapes.declarations.output.parse(ask('declarations', { objectIds: [objectId] })).declarations[0]!
  if (!('observables' in declaration)) throw new Error('nothing declared')
  expect(declaration.elements.filter(({ parent }) => parent !== undefined).map(({ id, label, parent }) => ({ id, label, parent }))).toEqual([{ id: 'RODS', label: 'Shutdown rods', parent: 'CORE' }])
  expect(declaration.observables.filter(({ element }) => element === 'RODS').map(({ ref }) => String(ref))).toEqual(expect.arrayContaining(['unit#RODS.bankAInsertion', 'unit#RODS.bankBInsertion']))
  // The other parts of the vessel are still read on the card of the reactor.
  expect(declaration.observables.find(({ ref }) => String(ref) === 'unit#HOT.temperature')!.element).toBe('CORE')
})

test('no part or reading of the unit is named by a code', () => {
  const { graph, automation } = compileLfr(objectId)
  const words = [
    ...graph.components.map(component => component.label), ...graph.variables.map(variable => variable.descriptor.label),
    ...automation.rules.flatMap(rule => rule.effects.flatMap(effect => effect.type === 'writeSignal' ? [] : [effect.title, effect.message])),
  ]
  expect(words.filter(text => /_|[A-Z0-9]\.[A-Z]|[A-Z]{4,}/u.test(text))).toEqual([])
})

// The shared code makes them of a reading's own name, so a name of letters and words run together shows on the alarm line: "NOT OUTLET AREADS" stood there.
test('the few words beside each alarm are whole words, or a letter that names one of two', () => {
  const declaration = observationShapes.declarations.output.parse(ask('declarations', { objectIds: [objectId] })).declarations[0]!
  if (!('annunciation' in declaration)) throw new Error('nothing declared')
  // HI-3 is the shared code's name for a third limit upwards on one reading: the relief tank is warm, near boiling, and boils.
  const known = new Set(('A B ALM ALARM APART ARGON AT BEHIND BETWEEN BOTTOM BREAK BREAKER BURST BY COLD DEAD DISC FEED HAND HEAT HEATERS HEAVY HELD HI HI-HI HI-3 HOT IN INLET LEAD LIGHT LO LO-LO LOST MAKE MEASURED NEAR NOT OF ONE OPEN OPENED ORDER OUTLET '
    + 'RODS RUN RUNS RX SAFETY SECOND SENSORS SHORT SHUT SLOW STANDS STEAM STOPPED STUCK T TRIP TRIPPED TUBE TWO UP VALVE WAITS WALLS WATER FOR or & ·').split(' '))
  const tags = declaration.annunciation!.alerts.map(({ tag }) => tag)
  expect(tags.length).toBeGreaterThan(100); expect(tags.filter(tag => tag === undefined || tag.split(' ').some(word => !known.has(word)))).toEqual([])
})

test('the box "The unit now" gives way while a 3D window of the display covers the picture, and its button waits', async () => {
  const { default: WindowTools } = await import('../src/plugins/lfr-1/ui/WindowTools.svelte')
  const scene = await runScene()
  try {
    expect(await scene.send('world.lfr-1.control.write', { path: 'PROT.manualTrip' })).toMatchObject({ ok: true })
    await scene.advance(5_000)
    const object = await scene.unit()
    const drawn = (covered: boolean): string => render(WindowTools, { props: { sceneId: 'run:lfr', object, openDisplay: () => undefined, controller: false, openAssistant: null, runningProcedures: [], openProcedure: () => undefined, room: 'wide', menu: () => undefined, paused: false, covered } as never }).body
    const box = (body: string): string => body.match(/<section class="([^"]*)"[^>]*aria-label="The unit now"/)![1]!
    const button = (body: string): string => body.match(/<button[^>]*title="The unit now: how it stands"[^>]*>/)![0]
    // It stays where it is and only cannot be seen, so that it comes back with what a person chose and read.
    expect(box(drawn(false)).split(' ')).not.toContain('covered')
    expect(box(drawn(true)).split(' ')).toContain('covered')
    expect(await Bun.file(new URL('../src/plugins/lfr-1/ui/WindowTools.svelte', import.meta.url)).text()).toContain('.unit-now.covered { visibility: hidden; }')
    expect(button(drawn(false))).toContain('aria-expanded="true"')
    expect(button(drawn(false))).not.toContain('disabled')
    expect(button(drawn(true))).toContain('aria-expanded="false"')
    expect(button(drawn(true))).toContain('disabled')
  } finally {
    await scene.close()
  }
})
