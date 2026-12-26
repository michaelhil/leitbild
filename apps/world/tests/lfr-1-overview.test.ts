import { expect, test } from 'bun:test'
import { FLOW_ROOM, overviewOf } from '../src/features/displays/compose/topology.ts'
import { placedFlow } from '../src/features/displays/topology/flow-sizing.ts'
import { observationShapes } from '../src/core/observation/capabilities.ts'
import type { IsoTimestamp, SceneId } from '../src/core/model/index.ts'
import { compileLfr } from '../src/plugins/lfr-1/definition.ts'
import { lfrControls } from '../src/plugins/lfr-1/model.ts'
import { answerLfrQuery } from '../src/plugins/lfr-1/queries.ts'
import { createLfrUnit } from '../src/plugins/lfr-1/sim/unit.ts'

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
  const known = new Set(('A B ALM ALARM APART ARGON AT BEHIND BOTTOM BREAK BURST BY COLD DEAD DISC FEED HAND HEAT HEATERS HEAVY HELD HI HI-HI HOT IN INLET LEAD LIGHT LO LO-LO LOST MEASURED NEAR NOT OF ONE OPEN OPENED ORDER OUTLET '
    + 'RODS RUN RX SAFETY SECOND SENSORS SHORT SHUT SLOW STANDS STEAM STOPPED STUCK T TRIP TRIPPED TUBE TWO VALVE WATER FOR or & ·').split(' '))
  const tags = declaration.annunciation!.alerts.map(({ tag }) => tag)
  expect(tags.length).toBeGreaterThan(100); expect(tags.filter(tag => tag === undefined || tag.split(' ').some(word => !known.has(word)))).toEqual([])
})
