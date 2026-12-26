// A drawing whose places are given instead of worked out: the caller says where each item stands and which way each
// pipe takes, and this gives it the engine's result: ports where the pipes meet the items, text beside them at its
// measured size, gaps where pipes cross. What is wrong with the places comes back as findings, the verifier's own
// among them, so a test can hold given places to every rule the engine's own drawings keep.
import { drawingSegments, findCrossings, gapsByEdge } from './crossings.ts'
import type { DiagramGraph, DiagramLayoutResult, DiagramProfile, DiagramRoom, Face, PlacedNode, RoutedEdge } from './diagram.ts'
import { geometryHash } from './hash.ts'
import { verifyDiagram } from './index.ts'
import { buildModel } from './model.ts'
import { analyseStructure } from './structure.ts'

export interface GivenPlaces {
  readonly width: number
  readonly height: number
  /** Per node: its box in px, and the side its text stands on. */
  readonly node: (id: string) => { readonly x: number; readonly y: number; readonly width: number; readonly height: number; readonly text: Face }
  /** Per edge: its polyline in px, in flow direction. */
  readonly edge: (id: string) => ReadonlyArray<readonly [number, number]>
}

type Placed = Extract<DiagramLayoutResult, { ok: true }>
type Point = readonly [number, number]

const faceAt = (box: PlacedNode, [x, y]: Point): Face | null => {
  if (x < box.x || x > box.x + box.width || y < box.y || y > box.y + box.height) return null
  return x === box.x ? 'left' : x === box.x + box.width ? 'right' : y === box.y ? 'top' : y === box.y + box.height ? 'bottom' : null
}

export const placeDiagram = (graph: DiagramGraph, profile: DiagramProfile, places: GivenPlaces, room: DiagramRoom): { readonly result: Placed; readonly findings: ReadonlyArray<string> } => {
  const model = buildModel(graph)
  const findings: string[] = []
  const ports = new Map<string, Record<string, { readonly x: number; readonly y: number; readonly face: Face }>>(model.nodes.map(node => [node.id, {}]))
  const boxes = new Map(model.nodes.map((node): [string, PlacedNode] => {
    const { text: side, ...box } = places.node(node.id)
    const [width, height] = [Math.max(0, ...node.lines.map(line => line.width)), node.lines.reduce((sum, line) => sum + line.height, 0)]
    const text = node.lines.length === 0 ? null : {
      x: side === 'right' ? box.x + box.width : side === 'left' ? box.x - width : box.x + (box.width - width) / 2,
      y: side === 'bottom' ? box.y + box.height : side === 'top' ? box.y - height : box.y + (box.height - height) / 2,
      width, height, side, lines: node.lines.length,
    }
    return [node.id, { id: node.id, ...box, ports: ports.get(node.id)!, text, frame: null }]
  }))
  const routed = model.edges.map((edge): RoutedEdge => ({ id: edge.id, points: places.edge(edge.id), gaps: [] }))
  model.edges.forEach((edge, e) => {
    const { points } = routed[e]!
    for (const [index, portIndex, at] of [[edge.from, edge.fromPort, points[0]!], [edge.to, edge.toPort, points.at(-1)!]] as const) {
      const node = model.nodes[index]!
      const port = node.ports[portIndex]!.id
      const face = faceAt(boxes.get(node.id)!, at)
      if (face === null) { findings.push(`edge ${edge.id} does not end on a side of ${node.id}`); continue }
      const met = ports.get(node.id)!
      const known = met[port]
      // A second pipe of one port may meet the item at a place of its own: another nozzle.
      met[known === undefined || (known.x === at[0] && known.y === at[1]) ? port : `${port} ${at.join(' ')}`] = { x: at[0], y: at[1], face }
    }
  })
  const nodes = model.nodes.map(node => boxes.get(node.id)!)
  const crossings = findCrossings(drawingSegments(model, analyseStructure(model).net, nodes, routed))
  const gaps = gapsByEdge(routed.length, crossings, routed)
  const edges = routed.map((edge, e) => ({ ...edge, gaps: gaps[e]! }))
  const { width, height } = places
  const result: Placed = { ok: true, width, height, nodes, edges, crossings: crossings.length, hash: geometryHash(model, width, height, nodes, edges) }
  if (width > room.maxWidth || height > room.maxHeight) findings.push(`${width} × ${height} px, at most ${room.maxWidth} × ${room.maxHeight}`)
  if (crossings.length > profile.limits.crossings) findings.push(`${crossings.length} crossings, at most ${profile.limits.crossings}`)
  findings.push(...verifyDiagram(graph, profile, result).map(({ rule, subject, detail }) => `${rule}: ${subject}: ${detail}`))
  return { result, findings }
}
