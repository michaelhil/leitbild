import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { decimalsFor, unitSymbol, type Observable, type Observation } from '../src/core/observation/model.ts'
import type { TopologyGraph } from '../src/core/observation/topology.ts'
import { drawingScale, type VignetteSection } from '../src/features/displays/compose/model.ts'
import { FLOW_ROOM, overviewOf, topologySection } from '../src/features/displays/compose/topology.ts'
import { flowLayout, IN_TURN_FIGURES, VALUE_FIGURES } from '../src/features/displays/topology/flow-sizing.ts'
import { textWidth } from '../src/features/displays/topology/text.ts'
import { groupName, itemText, type TopologyLayout } from '../src/features/displays/topology/layout.ts'
import { scopeTopology, type TopologyRequest } from '../src/features/displays/topology/scope.ts'
import { compileProcessPlant, createPwrReferencePlantDefinition } from '../src/packs/process-plant/index.ts'
import { plantDeclaration } from '../src/packs/process-plant/observation/declarations.ts'
import { commandNotFollowed, derivedObservables, insertedShare, readDerived } from '../src/packs/process-plant/observation/derived.ts'
import { servedPlantTopology } from '../src/packs/process-plant/observation/topology.ts'
import { plantControlsFor } from '../src/packs/process-plant/operations/controls.ts'
import type { ProcessPlantRuntimeInstance } from '../src/packs/process-plant/runtime-instance.ts'
import { flowDrawing, glyphOf, symbolOf } from '../src/ui/embed/vignette/flow-symbols.ts'
import { valueLook } from '../src/ui/embed/vignette/readout.ts'
import { vesselGeometry } from '../src/ui/embed/vignette/vessel-symbol.ts'
import { DRAWING_TEXT_PX, TEXT_FLOOR_PX, VIGNETTE_ROW_PX } from '../src/ui/embed/vignette/grid.ts'
import { overlaps } from './helpers/network-layout-measure.ts'
import { guardPlantTests } from './plant-hang-guard.ts'

guardPlantTests()

// B3's flow topology: the diagram engine's layout under the vignette's flow
// sizing (0 overlaps; crossings within today's ceilings: twelve across lanes,
// four within one), the drawn ids of T01's reference mimics out of the
// topology, and what the renderer draws from the layout and the sample.

const ROOM = FLOW_ROOM
/** What a Plant's drawing is sized by: its declared observables (their words and units). */
const declaredBy = (objectId: string, model: ReturnType<typeof compileProcessPlant>) => {
  const declared = new Map(plantDeclaration(objectId as never, model, null).observables.map(observable => [observable.ref, observable]))
  return (ref: string) => declared.get(ref)
}
const overlapping = (layout: TopologyLayout): ReadonlyArray<string> => {
  const texts = layout.nodes.flatMap(node => (node.text === undefined ? [] : [{ id: `${node.id}:text`, ...node.text }]))
  return overlaps({ ...layout, nodes: [...layout.nodes, ...texts].map(box => ({ ...box, ports: {} })) })
}
const drawnIds = (layout: TopologyLayout): ReadonlyArray<string> =>
  layout.nodes.flatMap(node => node.members ?? [node.id]).filter(id => !/^s\d+$/.test(id)).sort()

describe('flow layout', () => {
  test('the fixture: a unit\'s tank feeding its engine draws without a crossing or an overlap', () => {
    const graph: TopologyGraph = {
      objectId: 'fixture:unit' as never, revision: 'r', family: 'flow', media: [{ id: 'fuel', label: 'Fuel', kind: 'fluid' }], groups: [], boundaries: [],
      nodes: [
        { id: 'tank', class: 'store', kind: 'tank', label: 'Unit tank', rank: '1', ports: [{ id: 'out', rank: '1', media: ['fuel'], direction: 'out' }], bindings: [] },
        { id: 'engine', class: 'mover', kind: 'engine', label: 'Unit engine', rank: '2', ports: [{ id: 'in', rank: '1', media: ['fuel'], direction: 'in' }], bindings: [{ role: 'flow', ref: 'fixture:unit#speed' }] },
      ],
      edges: [{ id: 'feed', rank: '1', from: { node: 'tank', port: 'out' }, to: { node: 'engine', port: 'in' }, medium: 'fuel', directed: true, bindings: [] }],
    }
    const scoped = scopeTopology(graph, { from: ['tank'], to: ['engine'] })
    if (!scoped.ok) throw new Error(scoped.refusal.code)
    const drawn = flowLayout(scoped.scoped, ROOM, () => undefined)!
    expect(drawn.layout.crossings).toBe(0)
    expect(overlapping(drawn.layout)).toEqual([])
    expect(drawnIds(drawn.layout)).toEqual(['engine', 'tank'])
  })

  const plant = compileProcessPlant(createPwrReferencePlantDefinition({ id: 'plant:flow', loopCount: 4 }))
  const graph = servedPlantTopology('plant:flow' as never, plant)
  const plantDeclared = declaredBy('plant:flow', plant)
  const media = (ids: ReadonlyArray<string>): ReadonlyArray<string> => graph.media.filter(medium => ids.includes(medium.id)).map(medium => medium.id)
  const layoutOf = (request: TopologyRequest) => {
    const scoped = scopeTopology(graph, request)
    if (!scoped.ok) throw new Error(scoped.refusal.code)
    return flowLayout(scoped.scoped, ROOM, plantDeclared)
  }

  test('the whole Plant\'s declared overview at two to four loops: within the overview\'s twelve crossings, no overlap, in its room', () => {
    for (const loops of [2, 3, 4]) {
      const model = compileProcessPlant(createPwrReferencePlantDefinition({ id: 'plant:overview', loopCount: loops }))
      const served = servedPlantTopology('plant:overview' as never, model)
      expect(served.overview).toBeDefined()
      const scoped = overviewOf(served)!
      const drawn = flowLayout(scoped, ROOM, declaredBy('plant:overview', model))!
      expect(drawn.layout.crossings).toBeLessThanOrEqual(12)
      expect(overlapping(drawn.layout)).toEqual([])
      expect(drawn.layout.width).toBeLessThanOrEqual(ROOM.columns)
      expect(drawn.layout.height).toBeLessThanOrEqual(ROOM.rows)
    }
  })

  test('four loops: the feed line-up from MFW A and the AFW header to every steam generator draws (E2 show-feed-lineup), taking a fourth bend only where three draw nothing', () => {
    const drawn = layoutOf({ from: ['mainFeedwaterPumpA', 'auxFeedwaterHeader'], to: ['sgA', 'sgB', 'sgC', 'sgD'] })
    expect(drawn).not.toBeNull()
    expect(drawn!.layout.crossings).toBeLessThanOrEqual(12)
    expect(overlapping(drawn!.layout)).toEqual([])
    expect(drawnIds(drawn!.layout)).toEqual(expect.arrayContaining(['sgA', 'sgB', 'sgC', 'sgD', 'mainFeedwaterPumpA', 'auxFeedwaterHeader']))
  })

  test('four loops: around a steam generator and the pressurizer, each within one lane, at most four crossings and no overlap', () => {
    for (const request of [{ around: ['sgA'], reach: 1 }, { around: ['pressurizer'], reach: 1 }]) {
      const drawn = layoutOf(request)!
      expect(drawn.layout.crossings).toBeLessThanOrEqual(4)
      expect(overlapping(drawn.layout)).toEqual([])
    }
  })

  test('T01\'s reference mimics draw the same ids out of the topology, the pressurizer\'s relief valves on its relief path included', () => {
    const record = JSON.parse(readFileSync(join(import.meta.dir, 'fixtures/display-characterization/old-path.json'), 'utf8')) as { readonly states: { readonly steady: { readonly elementActions: ReadonlyArray<{ readonly drawn: ReadonlyArray<string> }> } } }
    const recorded = record.states.steady.elementActions.map(entry => entry.drawn.map(drawn => drawn.split(':')[0]!).sort())
    const requests: ReadonlyArray<TopologyRequest> = [
      { around: ['auxFeedwaterValveA'] },
      { from: ['pressurizer'], to: ['pressurizerReliefTank'], media: media(['primaryRelief']) },
      { from: ['dieselGeneratorA'], to: ['auxFeedwaterPumpMotor'], media: media(['electricalPower']) },
      { around: ['mainSteamIsolationValveA'] },
    ]
    const drawn = requests.map(request => layoutOf(request)!)
    for (const entry of drawn) {
      expect(entry.layout.crossings).toBeLessThanOrEqual(4)
      expect(overlapping(entry.layout)).toEqual([])
    }
    expect(drawn.map(entry => drawnIds(entry.layout))).toEqual(recorded)
  })
})

type Topology = Extract<VignetteSection, { kind: 'topology' }>
const at = '2026-10-21T12:00:00.000Z'
const observation = (ref: string, value: Observation['value'], quality: Observation['quality'] = 'good'): Observation => ({ ref, at, clock: 'simulation', value, quality, priority: 'none' })

const runWords = [{ value: 'on', label: 'RUN', active: true as const }, { value: 'off', label: 'STOP' }]
// A tank feeding two alike movers into a valve and a header: the layout as the engine would give it, in grid units.
const section: Topology = {
  kind: 'topology', rows: 8, objectId: 'unit:x', packId: 'fixture', family: 'flow',
  layout: {
    family: 'flow', unit: 'grid', width: 20, height: 6, crossings: 0, hash: 'h',
    nodes: [
      { id: 'tank', x: 0, y: 1, width: 2, height: 4, ports: { out: { x: 2, y: 3, face: 'right' } }, text: { x: 0, y: 5, width: 3, height: 1, lines: 2, side: 'bottom' } },
      { id: 'mover', x: 5, y: 2, width: 2, height: 2, ports: { in: { x: 5, y: 3, face: 'left' }, out: { x: 7, y: 3, face: 'right' } }, members: ['mover', 'moverB'], text: { x: 5, y: 4, width: 4, height: 2, lines: 3, side: 'bottom' } },
      { id: 'valve', x: 10, y: 2, width: 2, height: 2, ports: { in: { x: 10, y: 3, face: 'left' }, out: { x: 12, y: 3, face: 'right' } } },
      { id: 's0', x: 16, y: 2.5, width: 2, height: 1, ports: { end: { x: 16, y: 3, face: 'left' } } },
    ],
    edges: [
      { id: 'a.0', points: [[2, 3], [5, 3]], gaps: [] },
      { id: 'b.0', points: [[7, 3], [10, 3]], gaps: [] },
      { id: 's0.edge', points: [[12, 3], [16, 3]], gaps: [] },
    ],
  },
  nodes: [
    { id: 'tank', class: 'store', label: 'Supply tank', shortLabel: 'Tank', bindings: [{ role: 'level', ref: 'unit:x#level', quantity: 'level', unit: '%', word: 'LVL' }] },
    { id: 'mover', class: 'mover', label: 'Mover A', bindings: [{ role: 'running', ref: 'unit:x#runA', quantity: 'state', unit: '', states: runWords, commanded: true }] },
    { id: 'moverB', class: 'mover', label: 'Mover B', bindings: [{ role: 'running', ref: 'unit:x#runB', quantity: 'state', unit: '', states: runWords, commanded: true }] },
    { id: 'valve', class: 'switch', label: 'Valve', bindings: [{ role: 'position', ref: 'unit:x#open', quantity: 'fraction', unit: '1' }] },
    { id: 's0', class: 'stop', label: 'Header', bindings: [] },
  ],
  edges: [
    { id: 'a', mediumKind: 'fluid', bindings: [{ role: 'flow', ref: 'unit:x#flowA', quantity: 'flow', unit: 'kg/s' }] },
    { id: 'b', mediumKind: 'fluid', bindings: [] },
    { id: 's0.edge', mediumKind: 'fluid', bindings: [] },
  ],
}
const live = [observation('unit:x#level', 62), observation('unit:x#runA', 'on'), observation('unit:x#runB', 'off'), observation('unit:x#open', 0.4), observation('unit:x#flowA', 12.5)]

describe('flow symbols', () => {
  test('OpenBridge equipment by class first, then the drawn lines: a mover generates only where a power line leaves it', () => {
    const node = (cls: Topology['nodes'][number]['class'], running = false) => ({ class: cls, bindings: running ? [{ role: 'running' as const, ref: 'x#r', quantity: 'state' as const, unit: '' }] : [] })
    const into = (...kinds: ReadonlyArray<string>) => kinds.map(kind => ({ kind, out: false }))
    const outOf = (...kinds: ReadonlyArray<string>) => kinds.map(kind => ({ kind, out: true }))
    expect(symbolOf(node('mover'), [...into('fluid'), ...outOf('fluid')], false)).toBe('mover')
    // A mover drawn with the power line that drives it, or with only that line (a view around its bus), is still a mover.
    expect(symbolOf(node('mover'), [...outOf('fluid'), ...into('electric-ac')], false)).toBe('mover')
    expect(symbolOf(node('mover'), into('electric-ac'), false)).toBe('mover')
    expect(symbolOf(node('mover'), outOf('electric-ac'), false)).toBe('generator')
    // A valve with its motor's supply is still a valve.
    expect(symbolOf(node('switch'), [...into('electric-ac'), ...outOf('steam')], false)).toBe('valve')
    expect(symbolOf(node('switch'), outOf('steam'), false)).toBe('valve')
    expect(symbolOf(node('switch'), outOf('electric-ac'), false)).toBe('breaker')
    expect(symbolOf(node('store'), outOf('fluid'), false)).toBe('tank')
    expect(symbolOf(node('transfer'), [...into('fluid'), ...outOf('steam')], false)).toBe('exchanger')
    expect(symbolOf(node('source'), outOf('fluid'), false)).toBe('vessel')
    expect(symbolOf(node('source'), outOf('electric-ac'), false)).toBe('source')
    expect(symbolOf(node('sink', true), into('steam'), false)).toBe('generator')
    expect(symbolOf(node('sink'), into('fluid'), false)).toBe('end')
    expect(symbolOf(node('junction'), outOf('steam'), true)).toBe('header')
    expect(symbolOf(node('bus'), outOf('electric-ac'), true)).toBe('bus')
  })

  test('four loops: around a bus, the movers it drives draw as movers and only its diesel generator as a generator', () => {
    const model = compileProcessPlant(createPwrReferencePlantDefinition({ id: 'plant:flow', loopCount: 4 }))
    const graph = servedPlantTopology('plant:flow' as never, model)
    for (const around of ['safetyBusA', 'unitBusA']) {
      const scoped = scopeTopology(graph, { around: [around], reach: 1 })
      if (!scoped.ok) throw new Error(scoped.refusal.code)
      const drawn = flowLayout(scoped.scoped, ROOM, declaredBy('plant:flow', model))!
      const drawing = flowDrawing(topologySection('plant:flow', 'process-plant', scoped.scoped, drawn, 30, () => undefined) as Topology, [], [], false)
      const generators = drawing.devices.filter(device => device.glyph?.tag.startsWith('obi-electric-generator') === true).map(device => device.id)
      expect(generators).toEqual(around === 'safetyBusA' ? ['dieselGeneratorA'] : [])
      expect(drawing.devices.filter(device => device.glyph?.tag.startsWith('obi-pump') === true).length).toBeGreaterThan(0)
    }
  })

  test('glyphs: static where the state is not known, no breaker glyph then, a valve\'s opening from its position', () => {
    expect(glyphOf('mover', { kind: 'on' }, false)).toEqual({ tag: 'obi-pump-on-horizontal' })
    expect(glyphOf('mover', { kind: 'unknown' }, true)).toEqual({ tag: 'obi-pump-static-vertical' })
    expect(glyphOf('breaker', { kind: 'unknown' }, false)).toBeNull()
    expect(glyphOf('breaker', { kind: 'off' }, false)).toEqual({ tag: 'obi-switch-01-off' })
    expect(glyphOf('valve', { kind: 'position', fraction: 0.4 }, false)).toEqual({ tag: 'obc-valve-analog-two-way-icon', value: 40 })
    expect(glyphOf('valve', { kind: 'unknown' }, false)).toEqual({ tag: 'obi-twoway-digital-static' })
  })

  test('bindings drive the drawing: a level fills the tank and is written with its Pack\'s word (LVL), a group counts its running members, a position opens the valve, a flow fills its pipe', () => {
    const drawing = flowDrawing(section, live, [], false)
    expect(drawing.vessels).toMatchObject([{ id: 'tank', kind: 'tank', level: 62, unknown: false }])
    expect(drawing.devices.map(device => [device.id, device.on, device.unknown, device.glyph])).toEqual([
      ['mover', true, false, { tag: 'obi-pump-on-horizontal' }],
      ['valve', true, false, { tag: 'obc-valve-analog-two-way-icon', value: 40 }],
    ])
    expect(drawing.texts.map(text => text.lines.map(line => line.text))).toEqual([['Tank', 'LVL 62.0 %'], [groupName(['Mover A', 'Mover B']), 'RUN 1/2']])
    const pipes = drawing.segments.filter(segment => 'connectionId' in segment && segment.connectionId === 'a.0')
    expect(pipes.every(segment => segment.value === 'open-flow')).toBe(true)
    expect(pipes.some(segment => segment.kind === 'direction')).toBe(true)
    expect(drawing.segments.some(segment => segment.kind === 'endpoint')).toBe(true)
  })

  test('a lone item writes its state in its observable\'s declared words and, on the line under it, the command it does not follow (W1.3); unknown reads "?"', () => {
    const lone: Topology = {
      ...section,
      layout: { ...section.layout, nodes: section.layout.nodes.map(node => (node.id === 'mover' ? { id: 'mover', x: 5, y: 2, width: 2, height: 2, ports: node.ports, text: { x: 7, y: 2, width: 4, height: 2, lines: 3, side: 'right' as const } } : node)) },
      nodes: section.nodes.map(node => (node.id === 'mover' ? { ...node, bindings: [{ role: 'running' as const, ref: 'unit:x#runA', quantity: 'state' as const, unit: '', states: runWords, commanded: true as const }] } : node)),
    }
    const drawn = (observations: ReadonlyArray<Observation>) => flowDrawing(lone, observations, [], false).texts.find(text => text.id === 'mover')!
    const words = (observations: ReadonlyArray<Observation>) => drawn(observations).lines.map(line => `${line.kind}:${line.text}`)
    // A pump told to run that stopped reads STOP, then CMD RUN, outlined as abnormal: never as running.
    expect(words([{ ...observation('unit:x#runA', 'off'), why: 'CMD RUN' }])).toEqual(['name:Mover A', 'word:STOP', 'command:CMD RUN'])
    expect(drawn([{ ...observation('unit:x#runA', 'off'), why: 'CMD RUN' }]).outline).toBe('abnormal')
    expect(flowDrawing(lone, [{ ...observation('unit:x#runA', 'off'), why: 'CMD RUN' }], [], false).devices.find(device => device.id === 'mover')!.on).toBe(false)
    expect(words([observation('unit:x#runA', 'off')])).toEqual(['name:Mover A', 'word:STOP'])
    expect(drawn([observation('unit:x#runA', 'off')]).outline).toBeNull()
    expect(words([observation('unit:x#runA', 'on')])).toEqual(['name:Mover A', 'word:RUN'])
    expect(words([observation('unit:x#runA', 'on', 'bad')])).toEqual(['name:Mover A', 'word:?'])
    // Outside the validity its observable declares, a state reads "—" and draws as not known.
    expect(words([observation('unit:x#runA', null, 'not-applicable')])).toEqual(['name:Mover A', 'word:—'])
    expect(flowDrawing(lone, [observation('unit:x#runA', null, 'not-applicable')], [], false).devices.find(device => device.id === 'mover')!.unknown).toBe(true)
  })

  test('a group writes its members\' word and how many say it, and the command they do not follow under it: STOP 2/2 · CMD RUN (W1.3)', () => {
    const group = (observations: ReadonlyArray<Observation>) => flowDrawing(section, observations, [], false).texts.find(text => text.id === 'mover')!
    expect(group([observation('unit:x#runA', 'on'), observation('unit:x#runB', 'off')]).lines.map(line => line.text)).toEqual([groupName(['Mover A', 'Mover B']), 'RUN 1/2'])
    expect(group([observation('unit:x#runA', 'on'), observation('unit:x#runB', 'on')]).lines.map(line => line.text)).toEqual([groupName(['Mover A', 'Mover B']), 'RUN 2/2'])
    const stopped = group([{ ...observation('unit:x#runA', 'off'), why: 'CMD RUN' }, { ...observation('unit:x#runB', 'off'), why: 'CMD RUN' }])
    expect(stopped.lines.map(line => `${line.kind}:${line.text}`)).toEqual([`name:${groupName(['Mover A', 'Mover B'])}`, 'word:STOP 2/2', 'command:CMD RUN'])
    expect(stopped.outline).toBe('abnormal')
    // An alarm frames it instead: the frame says more, so no outline.
    const row = { key: 'unit:x|a', objectId: 'unit:x', objectLabel: 'Unit', packId: 'fixture', categoryId: 'unit', group: { objectId: 'unit:x' }, priority: 'alarm', state: 'active-unack', raised: null,
      alert: { id: 'a', kind: 'alarm', severity: 'critical', message: 'm', raisedAt: at, acknowledged: false, priority: 'alarm', subject: { element: 'mover' } } } as never
    expect(flowDrawing(section, [{ ...observation('unit:x#runA', 'off'), why: 'CMD RUN' }, observation('unit:x#runB', 'off')], [row], false).texts.find(text => text.id === 'mover')!.outline).toBeNull()
  })

  test('a demand never reads as a filled state, in a drawing or a values view, AI vignettes included (W1.3, H14): "CMD yes", hollow', () => {
    const demand = { label: 'Unit · scene command · Mover A', valueType: 'boolean' as const, unit: '', quantity: 'state' as const, thresholds: [], basis: 'command' as const }
    const running = { ...demand, label: 'Unit · Running · Mover A', basis: 'instrument' as const }
    const looks = [demand, running].map(value => valueLook(value, [observation('unit:x#v', true)], 'unit:x#v'))
    expect(looks.map(look => [look.text, look.fill])).toEqual([['CMD yes', 'hollow'], ['yes', 'filled']])
    expect(valueLook(demand, [observation('unit:x#v', true, 'bad')], 'unit:x#v').text).toBe('?')
  })

  test('an active alert on an item\'s element frames it at its priority; a returned one, or one on another object, does not', () => {
    const row = (objectId: string, element: string, priority: 'alarm' | 'caution', state: 'active-unack' | 'returned-unack') => ({
      key: `${objectId}|a`, objectId, objectLabel: 'Unit', packId: 'fixture', categoryId: 'unit', group: { objectId }, priority, state, raised: null,
      alert: { id: 'a', kind: 'alarm', severity: priority === 'alarm' ? 'critical' : 'warning', message: 'm', raisedAt: at, acknowledged: false, priority, subject: { element } },
    }) as never
    const drawing = flowDrawing(section, live, [row('unit:x', 'valve', 'alarm', 'active-unack'), row('unit:x', 'tank', 'caution', 'returned-unack'), row('unit:y', 'mover', 'alarm', 'active-unack')], false)
    expect(drawing.devices.map(device => [device.id, device.tone])).toEqual([['mover', null], ['valve', 'alarm']])
    expect(drawing.vessels[0]!.tone).toBeNull()
  })

  test('missing, bad or stale readings and a frozen sample read as unknown, never as off or empty', () => {
    const stale = flowDrawing(section, [observation('unit:x#level', 62, 'stale'), observation('unit:x#runA', 'on', 'bad'), observation('unit:x#flowA', 0)], [], false)
    expect(stale.vessels[0]).toMatchObject({ level: null, unknown: true })
    expect(stale.devices.map(device => [device.id, device.unknown])).toEqual([['mover', true], ['valve', true]])
    expect(stale.texts[1]!.lines[1]!.text).toBe('RUN ?/2')
    expect(stale.segments.filter(segment => 'connectionId' in segment && segment.connectionId === 'a.0').every(segment => segment.value === 'empty')).toBe(true)
    // A reading outside its declared validity writes "—", never its value.
    const invalid = flowDrawing(section, [observation('unit:x#level', 62, 'not-applicable')], [], false)
    expect(invalid.texts[0]!.lines.map(line => line.text)).toEqual(['Tank', 'LVL —'])
    expect(invalid.vessels[0]).toMatchObject({ level: null, unknown: true })
    const frozen = flowDrawing(section, live, [], true)
    expect(frozen.devices.every(device => device.unknown)).toBe(true)
    expect(frozen.segments.filter(segment => 'connectionId' in segment && segment.connectionId === 'a.0').every(segment => segment.value === 'closed-dash')).toBe(true)
  })
})

describe('text room (UX audit #68; plan §5.5, containment)', () => {
  test('a temperature difference keeps its declared name and measured text room in a real equipment detail', () => {
    const objectId = 'plant:margin-detail'
    const plant = compileProcessPlant(createPwrReferencePlantDefinition({ id: objectId, loopCount: 4 }))
    const graph = servedPlantTopology(objectId as never, plant)
    const declaredOf = declaredBy(objectId, plant)
    const result = scopeTopology(graph, { around: ['rhrShutdownSuctionValveA1'], media: ['residualHeatRemoval', 'electricalPower'], reach: 3 })
    expect(result.ok).toBe(true)
    if (!result.ok) throw Error(result.refusal.code)
    const drawing = flowLayout(result.scoped, ROOM, declaredOf)
    expect(drawing).not.toBeNull()
    if (drawing === null) throw Error('No room for the actual equipment detail')
    const section = topologySection(objectId, 'process-plant', result.scoped, drawing, 38, declaredOf) as Topology
    const margin = section.nodes.find(node => node.id === 'vessel')!.bindings.find(binding => binding.ref.endsWith('#vessel.subcoolingMarginC'))!
    expect(margin).toMatchObject({ quantity: 'temperature-difference', shortLabel: 'Subcooling', unit: 'degC' })
    const observations = section.nodes.flatMap(node => node.bindings.map(binding => observation(binding.ref, binding.ref === margin.ref ? 38.5 : 100)))
    const rendered = flowDrawing(section, observations, [], false)
    const vessel = rendered.texts.find(text => text.id === 'vessel')!
    expect(vessel.lines.filter(line => line.kind === 'reading').map(line => line.text)).toContain('Subcooling 38.5 °C')
    for (const line of vessel.lines) expect(textWidth(line.text, line.style)).toBeLessThanOrEqual(vessel.width)
    expect(overlapping(drawing.layout)).toEqual([])
  })

  // Every line a drawn item writes stays inside the box its layout kept for it, as wide as Noto Sans sets it in its
  // style (W6.5): its name; its state word, or the word that says it stopped ("Rods off bottom"), and under it the
  // command it does not follow ("commanded RUN" ran 32 px past the RCPs' boxes on scene A); each reading at the longest
  // value the sizing reserves for it: a share full with its word before it ("LVL 100.0 %" ran one character past its
  // box), a quantity read in turn on each of its instruments ("8.8×10⁻¹¹ A", "PWR 100.0 %"); and every reading the
  // layout kept a line for is written, so no room taken for a word costs a drawing its readings. Generic: every item
  // of the declared overview at two to four loops and of the neighbourhoods an element's default draws.
  type Binding = Topology['nodes'][number]['bindings'][number]
  /** A value whose figures, its point among them, fill the room the sizing keeps: nines to its decimals. */
  const widest = (declared: Pick<Observable, 'quantity' | 'unit'>, figures: number): number => {
    const decimals = decimalsFor(declared.unit, 10 ** 6, declared.quantity)
    const digits = figures - (decimals === 0 ? 0 : decimals + 1)
    return Number(`${'9'.repeat(Math.max(1, digits))}${decimals === 0 ? '' : `.${'9'.repeat(decimals)}`}`)
  }
  /** A reading at its longest: a share full (its word says it is one), one over decades at a two-digit power of ten, else every figure its room keeps. */
  const longestReading = (binding: Binding, inTurn: boolean): number =>
    binding.word !== undefined ? 100 : binding.decades === true ? 8.8e-11 : widest(binding, inTurn ? IN_TURN_FIGURES : VALUE_FIGURES)
  /** A state at its longest declared word. */
  const longestState = (binding: Binding): string => [...binding.states!].sort((left, right) => right.label.length - left.label.length)[0]!.value
  const outside = (objectId: string, request: TopologyRequest | 'overview', loops: number): ReadonlyArray<string> => {
    const plant = compileProcessPlant(createPwrReferencePlantDefinition({ id: objectId, loopCount: loops }))
    const served = servedPlantTopology(objectId as never, plant)
    const declared = new Map(plantDeclaration(objectId as never, plant, null).observables.map(observable => [observable.ref, observable]))
    const scoped = request === 'overview' ? overviewOf(served)! : (() => { const result = scopeTopology(served, request); if (!result.ok) throw new Error(result.refusal.code); return result.scoped })()
    const section = topologySection(objectId, 'process-plant', scoped, flowLayout(scoped, ROOM, ref => declared.get(ref))!, 38, ref => declared.get(ref)) as Topology
    const inTurn = new Set(section.nodes.flatMap(node => itemText(node.bindings).readings.filter(reading => reading.length > 1).flat().map(binding => binding.ref)))
    // Each instrument of a quantity read in turn in range once: its flag and every flag before it hold.
    const steps = Math.max(1, ...section.nodes.flatMap(node => itemText(node.bindings).readings.map(reading => reading.length)))
    const flags = (step: number): ReadonlyArray<Observation> => section.nodes.flatMap(node => itemText(node.bindings).readings.flatMap(reading => reading.slice(1).map((binding, at) => observation(binding.while!, at < step))))
    // Each state at its longest word; each item not following a command to either end (derived.ts commandNotFollowed),
    // which writes its state and the command under it; what says an item stopped not holding while a trip commands it.
    // A stop on a power line writes how many of what it names are on ("CLOSED 1/3"): every other one is.
    const far = (at: number) => section.nodes.flatMap(node => (node.stop?.far ?? []).flatMap((end, index) => end.bindings.map(binding => {
      const on = binding.states?.find(state => state.active === true)?.value
      const off = binding.states?.find(state => state.active !== true)?.value
      return observation(binding.ref, (index + at) % 2 === 0 ? on ?? true : off ?? false)
    })))
    const read = (state: (binding: Binding) => Observation, step: number) => [...flags(step), ...far(step),
      ...section.nodes.flatMap(node => node.bindings.map(binding => (binding.states !== undefined ? state(binding) : observation(binding.ref, longestReading(binding, inTurn.has(binding.ref))))))]
    const commanded = (end: 'on' | 'off') => (binding: Binding): Observation => {
      const wanted = binding.states!.find(state => state.value === (end === 'on' ? 'off' : 'on'))
      if (binding.role === 'stopped') return { ...observation(binding.ref, 'off'), why: commandNotFollowed('trip') }
      return wanted === undefined || binding.commanded !== true ? observation(binding.ref, longestState(binding)) : { ...observation(binding.ref, end), why: commandNotFollowed(wanted.label) }
    }
    const samples = Array.from({ length: Math.max(2, steps) }, (_, step) => [read(binding => observation(binding.ref, longestState(binding)), step), read(commanded('on'), step), read(commanded('off'), step)]).flat()
    return samples.flatMap(observations => {
      const drawing = flowDrawing(section, observations, [], false)
      // The readings each item's layout kept a line for, after its name, its state and the command it may not follow.
      const unwritten = section.layout.nodes.flatMap(node => {
        const view = section.nodes.find(entry => entry.id === node.id)
        if (view === undefined || node.text === undefined || node.members !== undefined) return []
        const text = itemText(view.bindings)
        const kept = Math.min(text.readings.length, node.text.lines - 1 - (text.state === null ? 0 : 1) - (text.commanded ? 1 : 0))
        const written = drawing.texts.find(entry => entry.id === node.id)?.lines.filter(line => line.kind === 'reading').length ?? 0
        return written < kept ? [`${node.id}: ${written} of the ${kept} readings it keeps a line for are written`] : []
      })
      return [...unwritten, ...drawing.texts.flatMap(text => [
        ...(text.x < 0 || text.x + text.width > drawing.width ? [`${text.id}: its box leaves the drawing`] : []),
        ...text.lines.filter(line => textWidth(line.text, line.style) > text.width)
          .map(line => `${text.id}: "${line.text}" needs ${textWidth(line.text, line.style)} px of its ${text.width}`),
      ])]
    })
  }

  test('every line an item writes fits its box: names, state words and the command not followed, and readings with their word, at their longest', () => {
    for (const loops of [2, 3, 4]) expect(outside(`plant:room-${loops}`, 'overview', loops)).toEqual([])
    const around: ReadonlyArray<readonly [string, number]> = [['sgA', 1], ['pressurizer', 1], ['condenser', 2], ['turbine', 2], ['safetyBusA', 2], ['feedwaterTank', 3], ['rcpA', 2], ['rhrShutdownSuctionValveA1', 3]]
    for (const [element, reach] of around) {
      const request = { around: [element], reach }
      expect(outside('plant:room', request, 4)).toEqual([])
    }
  })
})

describe('scaled drawings', () => {
  test('a drawing the composer scaled to fit shows at the scale its card says, within its rows, its attribution under it, never below its text floor', () => {
    const model = compileProcessPlant(createPwrReferencePlantDefinition({ id: 'plant:overview', loopCount: 4 }))
    const { layout } = flowLayout(overviewOf(servedPlantTopology('plant:overview' as never, model))!, ROOM, declaredBy('plant:overview', model))!
    // The composer's rows (compose.ts): the grid rows the layout reaches into and its attribution.
    const natural = Math.ceil(layout.height) + 1
    expect(drawingScale({ rows: natural, layout })).toBe(1)
    // Rows that hold it at its text floor or more: scaled to them, its whole within them.
    const rows = Math.ceil((natural - 1) * 0.95) + 1
    const scale = drawingScale({ rows, layout })
    expect(scale).toBe((rows - 1) / (natural - 1))
    expect(layout.height * VIGNETTE_ROW_PX * scale).toBeLessThanOrEqual((rows - 1) * VIGNETTE_ROW_PX)
    expect(layout.width * VIGNETTE_ROW_PX * scale).toBeLessThan(layout.width * VIGNETTE_ROW_PX)
    // Fewer (down to a third or eight, the composer's least): at its 12 px text's 11 px floor, taller than its rows, so it scrolls within them.
    const fewest = Math.max(8, Math.ceil((natural - 1) / 3) + 1)
    const floor = drawingScale({ rows: fewest, layout })
    expect(floor).toBe(TEXT_FLOOR_PX / DRAWING_TEXT_PX)
    expect(layout.height * VIGNETTE_ROW_PX * floor).toBeGreaterThan((fewest - 1) * VIGNETTE_ROW_PX)
  })

  test('an alerted name on a network drawing is underlined in its priority colour, never filled; only a bus mark is filled', () => {
    const drawn = readFileSync(join(import.meta.dir, '../src/ui/embed/vignette/NetworkTopology.svelte'), 'utf8')
    const style = drawn.slice(drawn.indexOf('<style>'))
    for (const tone of ['caution', 'warning', 'alarm', 'critical']) {
      expect(style).toContain(`.text.${tone} .name { text-decoration-color: var(--display-${tone}-mark); }`)
      expect(style).toContain(`.bar-mark.${tone} { background-color: var(--display-${tone}-mark); }`)
    }
    expect(style).not.toMatch(/\.text\.[a-z]+ \.name[^{]*\{[^}]*background-color/)
  })

  test('chat and preview drawings scroll within their rows; a window flow uses the complete outer canvas', () => {
    for (const file of ['FlowTopology.svelte', 'NetworkTopology.svelte']) {
      const drawn = readFileSync(join(import.meta.dir, '../src/ui/embed/vignette', file), 'utf8')
      expect(drawn).toContain('const held = $derived((section.rows - 1) * VIGNETTE_ROW_PX * fit)')
      // Exercise the actual binding, allowing its condition to be reorganised
      // without coupling this check to its complete source spelling.
      const expression = drawn.match(/const tall = \$derived\((.*)\)/)?.[1]
      expect(expression).toBeDefined()
      const isTall = new Function('opening', 'drawing', 'scale', 'held', `return ${expression}`) as (opening: string | null, drawing: { height: number }, scale: number, held: number) => boolean
      for (const opening of [null, 'relay', 'window']) {
        const wholeCanvas = file === 'FlowTopology.svelte' && opening === 'window'
        expect(isTall(opening, { height: 100 }, 1, 50)).toBe(!wholeCanvas)
        expect(isTall(opening, { height: 100 }, 0.5, 50)).toBe(false)
        expect(isTall(opening, { height: 100 }, 0.505, 50)).toBe(false)
        expect(isTall(opening, { height: 100 }, 0.506, 50)).toBe(!wholeCanvas)
      }
      expect(drawn).toMatch(/class:tall style:max-height=\{tall \? `\$\{held\}px` : undefined\}[^>]*use:scrollEnds=\{ends => \{ more = ends \}\}/)
      expect(drawn).toMatch(/\.(flow|network)\.tall \{ overflow-y: auto; \}/)
      expect(drawn).toContain('<Continues ends={more} />')
    }
    const continues = readFileSync(join(import.meta.dir, '../src/ui/embed/vignette/Continues.svelte'), 'utf8')
    // Each mark a child of the frame that holds the scroller, naming its way, clear of the scrollbars.
    expect(continues).toContain('<span class="continues middle" data-continues="down" aria-hidden="true" style:left={`calc(50% + ${middle}px)`} style:bottom={`${bottom + 4}px`}>drawing continues ↓</span>')
    expect(continues).toContain('<span class="continues" data-continues="right" aria-hidden="true" style:right={`${right + 4}px`} style:top={`${hidden.top + 4}px`}>drawing continues ›</span>')
    expect(continues).toContain('const right = $derived(Math.max(ends.bars.right, hidden.right))')
    // They stand in the part of the scroller a person sees: inside every box that clips it, and inside the part of a
    // taller vignette a window's body shows.
    expect(continues).toContain("if (style.overflowX !== 'visible') { left = Math.max(left, clip.left); end = Math.min(end, clip.right) }")
    expect(continues).toContain('const room = visibleRoom(presentation, { width: window.innerWidth, height: window.innerHeight })')
  })
})

describe('a part an item inserts, from the plant\'s reading to the drawn bar', () => {
  test('a rod bank\'s raw steps withdrawn, read through its position binding, hang its bar in the core by the share it is in', () => {
    // The plant declares where its parts are fully in (insertedAt): rods are in at zero steps withdrawn.
    expect([insertedShare(228, { min: 0, max: 228 }, 'min'), insertedShare(0, { min: 0, max: 228 }, 'min'), insertedShare(114, { min: 0, max: 228 }, 'min')]).toEqual([0, 1, 0.5])
    expect([insertedShare(57, { min: 0, max: 228 }, 'max'), insertedShare(300, { min: 0, max: 228 }, 'min'), insertedShare(Number.NaN, { min: 0, max: 228 }, 'min')]).toEqual([0.25, 0, null])
    const objectId = 'plant:rods' as never
    const plant = compileProcessPlant(createPwrReferencePlantDefinition({ id: 'plant:rods', loopCount: 4 }))
    // The unit's declared overview, the drawing the core stands in at the top of every unit's display.
    const scoped = overviewOf(servedPlantTopology(objectId, plant))!
    const declared = new Map(derivedObservables(objectId, plant).map(observable => [observable.ref, observable]))
    const section = topologySection('plant:rods', 'process-plant', scoped, flowLayout(scoped, ROOM, declaredBy('plant:rods', plant))!, 37, ref => declared.get(ref)) as Topology
    const core = section.nodes.find(node => node.id === 'core')!
    const banks = core.bindings.filter(binding => binding.role === 'position')
    expect(banks).toHaveLength(8)
    // The plant's raw reading: every bank at these steps withdrawn, read as the plant reads its derived observables.
    const drawnAt = (steps: number) => {
      const system = { plant, runtime: { readVariableSnapshot: () => ({ value: steps }) } } as unknown as ProcessPlantRuntimeInstance
      const observations = banks.map(binding => ({ ref: binding.ref, ...readDerived(system, binding.ref.slice(binding.ref.indexOf('#') + 1), () => []), at: at, clock: 'simulation' as const }))
      const vessel = flowDrawing(section, observations, [], false).vessels.find(item => item.id === 'core')!
      return { parts: vessel.parts, bars: vesselGeometry({ height: vessel.height, origin: { x: vessel.x, y: vessel.y }, drawing: vessel.drawing!, level: null, groups: vessel.parts! }).core!.bars }
    }
    // At power the banks stand out (228 steps withdrawn): no bar hangs in the core, each shows withdrawn above it. The
    // banks hang in their groups (W1.2): the shutdown banks, then the control banks, a group's gap between them.
    const out = drawnAt(228)
    expect(out.parts).toEqual([Array(4).fill(0), Array(4).fill(0)])
    expect(out.bars.every(bar => bar.inserted === 0 && bar.withdrawn! > 0)).toBe(true)
    const pitch = out.bars.slice(1).map((bar, at) => Math.round(bar.x - out.bars[at]!.x))
    expect(pitch[3]).toBeGreaterThan(pitch[0]!)
    expect(new Set([...pitch.slice(0, 3), ...pitch.slice(4)]).size).toBe(1)
    // Tripped (0 steps withdrawn): every bar hangs the core's full height, nothing withdrawn.
    const tripped = drawnAt(0)
    expect(tripped.parts).toEqual([Array(4).fill(1), Array(4).fill(1)])
    expect(tripped.bars.every(bar => bar.inserted! > 0 && bar.withdrawn === 0)).toBe(true)
  })
})

