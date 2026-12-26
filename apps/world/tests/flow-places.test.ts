import { expect, test } from 'bun:test'
import { topologyGraphSchema, type TopologyGraph, type TopologyPlaces } from '../src/core/observation/topology.ts'
import { FLOW_ROOM, flowWithin, overviewOf, scopeWithin, topologySection } from '../src/features/displays/compose/topology.ts'
import { flowLayout, placedFlow } from '../src/features/displays/topology/flow-sizing.ts'
import { flowDrawing } from '../src/ui/embed/vignette/flow-symbols.ts'

// An overview whose plugin gives its places: a tank on the right, two alike pumps drawn as one, a boiler on the left,
// and a valve outside the overview where the drawing stops.
const node = (id: string, cls: string, ports: ReadonlyArray<readonly [string, 'in' | 'out']>) =>
  ({ id, class: cls, kind: id.replace(/\d$/u, ''), label: id, rank: id, bindings: [], ports: ports.map(([port, direction]) => ({ id: port, rank: port, media: ['water'], direction, circuit: 'through' })) })
const line = (id: string, from: readonly [string, string], to: readonly [string, string]) =>
  ({ id, rank: id, from: { node: from[0], port: from[1] }, to: { node: to[0], port: to[1] }, medium: 'water', directed: true, bindings: [] })
const places: TopologyPlaces = {
  columns: 24, rows: 12,
  nodes: [
    { id: 'Boiler', x: 1, y: 1, width: 2, height: 2, text: 'bottom' },
    { id: 'Pump 1', x: 9, y: 1, width: 2, height: 2, text: 'bottom' },
    { id: 'Tank', x: 17, y: 1, width: 2, height: 4, text: 'right' },
  ],
  edges: [{ id: 'tank-1', points: [[17, 2], [11, 2]] }, { id: '1-boiler', points: [[9, 2], [3, 2]] }, { id: 'fill', points: [[18, 8], [18, 5]] }],
  stops: [{ edge: 'fill', x: 17, y: 8, width: 2, height: 1, text: 'right' }],
}
const graphWith = (given: TopologyPlaces | undefined): TopologyGraph => topologyGraphSchema.parse({
  objectId: 'fixture:places', revision: 'r', family: 'flow', media: [{ id: 'water', label: 'Water', kind: 'fluid' }], groups: [], boundaries: [],
  nodes: [
    node('Boiler', 'transfer', [['in', 'in']]), node('Pump 1', 'mover', [['in', 'in'], ['out', 'out']]), node('Pump 2', 'mover', [['in', 'in'], ['out', 'out']]),
    node('Tank', 'store', [['fill', 'in'], ['out', 'out']]), node('Valve', 'switch', [['out', 'out']]),
  ],
  edges: [
    line('tank-1', ['Tank', 'out'], ['Pump 1', 'in']), line('tank-2', ['Tank', 'out'], ['Pump 2', 'in']),
    line('1-boiler', ['Pump 1', 'out'], ['Boiler', 'in']), line('2-boiler', ['Pump 2', 'out'], ['Boiler', 'in']), line('fill', ['Valve', 'out'], ['Tank', 'fill']),
  ],
  overview: { nodes: ['Boiler', 'Pump 1', 'Pump 2', 'Tank'], edges: ['tank-1', 'tank-2', '1-boiler', '2-boiler'], ...(given === undefined ? {} : { places: given }) },
})
const placed = (given: TopologyPlaces) => placedFlow(overviewOf(graphWith(given))!, given, FLOW_ROOM, () => undefined)
const moved = (id: string, change: Partial<TopologyPlaces['nodes'][number]>): TopologyPlaces => ({ ...places, nodes: places.nodes.map(entry => (entry.id === id ? { ...entry, ...change } : entry)) })

test('an overview with given places is drawn at them, and passes the check every drawing passes', () => {
  expect(placed(places).findings).toEqual([])
  const scoped = overviewOf(graphWith(places))!
  const drawn = flowLayout(scoped, FLOW_ROOM, () => undefined)!
  expect(drawn).toEqual(placed(places).drawn)
  expect(drawn.layout).toMatchObject({ width: 24, height: 12, crossings: 0 })
  expect(drawn.layout.nodes.find(entry => entry.id === 'Pump 1')).toMatchObject({ x: 9, y: 1, width: 2, height: 2, members: ['Pump 1', 'Pump 2'], ports: { in: { x: 11, y: 2, face: 'right' }, out: { x: 9, y: 2, face: 'left' } } })
  expect(Object.values(drawn.stops).map(stop => stop.label)).toEqual(['from Valve'])
})

test('a pump whose flow leaves to the left is drawn leading left; one that leads right, and any that World lays out, as before', () => {
  const mirroredIn = (graph: TopologyGraph) => {
    const scoped = overviewOf(graph)!
    const section = topologySection('fixture:places', 'fixture', scoped, flowLayout(scoped, FLOW_ROOM, () => undefined)!, 38, () => undefined)
    if (section.kind !== 'topology') throw new Error('no drawing')
    return flowDrawing(section, [], [], false).devices.map(device => device.mirrored)
  }
  expect(mirroredIn(graphWith(places))).toEqual([true])
  const turned: TopologyPlaces = { ...places, nodes: places.nodes.map(entry => ({ ...entry, x: entry.id === 'Boiler' ? 17 : entry.id === 'Tank' ? 1 : entry.x })),
    edges: [{ id: 'tank-1', points: [[3, 2], [9, 2]] }, { id: '1-boiler', points: [[11, 2], [17, 2]] }, { id: 'fill', points: [[2, 8], [2, 5]] }], stops: [{ edge: 'fill', x: 1, y: 8, width: 2, height: 1, text: 'right' }] }
  expect(placed(turned).findings).toEqual([])
  expect(mirroredIn(graphWith(turned))).toEqual([undefined])
  expect(mirroredIn(graphWith(undefined))).toEqual([undefined])
})

test('a wrong place is found, and an item or a line without one is refused by name', () => {
  expect(placed(moved('Boiler', { x: 2 })).findings).toContainEqual(expect.stringContaining('does not end on a side of Boiler'))
  expect(placed(moved('Tank', { x: 10 })).findings).toContainEqual(expect.stringContaining('overlap'))
  expect(placed(moved('Tank', { text: 'bottom' })).findings).toContainEqual(expect.stringContaining('pipe overlaps text of Tank'))
  expect(placed({ ...places, columns: 18 }).findings).toContainEqual(expect.stringContaining('outsideBox'))
  expect(placed({ ...places, columns: 63 }).findings).toContainEqual(expect.stringContaining('at most'))
  expect(placed({ ...places, edges: [...places.edges, { id: '2-boiler', points: [[0, 0], [1, 0]] }] }).findings).toEqual(['a place for 2-boiler, which is not drawn'])
  expect(() => placed({ ...places, nodes: places.nodes.slice(1) })).toThrow('no place for Boiler')
  expect(() => placed({ ...places, edges: places.edges.slice(1) })).toThrow('no place for the line tank-1')
  expect(() => placed({ ...places, stops: [] })).toThrow('no place for the stop of fill')
  expect(() => graphWith({ ...places, nodes: [...places.nodes, { id: 'Valve', x: 0, y: 0, width: 2, height: 2, text: 'right' }] })).toThrow('places Valve, which it does not draw')
})

test('the drawing around an item takes the room its plugin asks for; where nothing can be drawn in it, and around any other item, World\'s own', () => {
  const around = (item: string, room?: TopologyGraph['nodes'][number]['room']) => {
    const graph = graphWith(undefined)
    const scoped = scopeWithin(topologyGraphSchema.parse({ ...graph, nodes: graph.nodes.map(entry => (entry.id === 'Tank' && room !== undefined ? { ...entry, room } : entry)) }), { around: [item], reach: 1 })
    if (!scoped.ok) throw new Error(scoped.reason)
    return { drawn: flowWithin(scoped.scoped, () => undefined)!, own: flowLayout(scoped.scoped, FLOW_ROOM, () => undefined)! }
  }
  const free = around('Tank')
  expect(free.drawn).toEqual(free.own)
  const room = { columns: free.own.layout.width - 1, rows: FLOW_ROOM.rows }
  const narrow = around('Tank', room)
  expect(narrow.drawn.layout.width).toBeLessThanOrEqual(room.columns)
  expect(narrow.own.layout.width).toBe(free.own.layout.width)
  const tight = around('Tank', { columns: 1, rows: 1 })
  expect(tight.drawn).toEqual(tight.own)
  const other = around('Boiler', room)
  expect(other.drawn).toEqual(other.own)
})
