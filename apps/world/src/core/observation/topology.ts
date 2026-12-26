/**
 * The one topology contract for the `flow` and `network` families (plan v3.1
 * §2.9): a plugin returns a semantic graph, World scopes and lays it out. Nodes
 * are equipment with ports, edges pure connectivity between two ports that
 * carry the edge's medium; boundaries join other graphs only through scene
 * connections.
 */
import { z } from 'zod'
import { observableRefSchema, refObjectId } from '../model/alerts.ts'
import { objectIdSchema } from '../model/ids.ts'

const id = z.string().min(1).max(200)
const rank = z.string().min(1).max(120)
const end = z.object({ node: id, port: id }).strict()
/**
 * What a binding drives in a drawing, in the order a drawing reads the node's readings; `position` is a fraction of
 * travel: a valve's opening (1 open), or a part's insertion (a rod bank's, 1 fully in), drawn in its `group` (a core's
 * shutdown banks, then its control banks); `stopped`, a state that says the item has stopped (a core's rods on the
 * bottom), written while it holds and, while a command to stop it stands unmet (its observation's `why`), with that
 * command. `word`: what a drawing writes before the reading, where its unit does not say what it reads ("LVL", "PWR").
 * `while`: one quantity read by instruments in turn (a core's flux, counted, then a current, then a percent): the
 * reading stands in for the one of its role before it while this flag reads true. `commanded`: a running or conducting
 * state the item is commanded to and may not follow (a mover told to run), so a drawing keeps a line for the command.
 * `program`: the value its control holds the item's level to (a pressurizer's level program), marked on the drawn
 * level. `trace`: a reading the drawing traces over its last ten minutes with its item (a tank's or an exchanger's
 * level, a core's exit temperature).
 */
export const topologyBindingSchema = z.object({
  role: z.enum(['flow', 'loading', 'level', 'conducting', 'available', 'running', 'position', 'value', 'stopped', 'program']),
  ref: observableRefSchema,
  word: z.string().min(1).max(4).optional(),
  while: observableRefSchema.optional(),
  group: z.string().min(1).max(40).optional(),
  commanded: z.literal(true).optional(),
  trace: z.literal(true).optional(),
}).strict()
export type TopologyBinding = z.output<typeof topologyBindingSchema>
const bindings = z.array(topologyBindingSchema).max(16)

export const topologyNodeClassSchema = z.enum(['source', 'sink', 'store', 'transfer', 'converter', 'switch', 'mover', 'bus', 'junction', 'boundary'])
export const topologyMediumSchema = z.object({
  id, label: z.string().min(1).max(40), kind: z.enum(['fluid', 'steam', 'gas', 'heat', 'electric-ac', 'electric-dc', 'signal']),
  level: z.object({ value: z.number().finite(), unit: z.string().min(1).max(8) }).strict().optional(),
}).strict()

/** A place on a drawing's grid, to half a grid unit (a grid unit is 24 px). */
const place = z.number().min(0).max(200).multipleOf(0.5)
const side = z.enum(['top', 'right', 'bottom', 'left'])
/**
 * Where an overview's drawing stands, in grid units, for a plugin that arranges it itself: the box of every item drawn
 * (alike items drawn as one, under any one of them) and the side its text stands on; the way of every line drawn, in
 * its flow direction; and, by one of its lines, each place where the drawing stops. An overview without them is laid
 * out by World. The plugin's test holds them to the drawing rules (flow-sizing.ts placedFlow).
 */
export const topologyPlacesSchema = z.object({
  columns: z.number().int().min(1).max(200), rows: z.number().int().min(1).max(200),
  nodes: z.array(z.object({ id, x: place, y: place, width: place, height: place, text: side }).strict()).min(1).max(60),
  edges: z.array(z.object({ id, points: z.array(z.tuple([place, place])).min(2).max(8) }).strict()).max(240),
  stops: z.array(z.object({ edge: id, x: place, y: place, width: place, height: place, text: side }).strict()).max(60),
}).strict()
export type TopologyPlaces = z.output<typeof topologyPlacesSchema>

export const topologyGraphSchema = z.object({
  objectId: objectIdSchema,
  revision: z.string().min(1).max(128),
  family: z.enum(['flow', 'network']),
  /** Credits for licensed data the graph is drawn from. */
  attribution: z.string().min(1).max(300).optional(),
  media: z.array(topologyMediumSchema).min(1).max(64),
  groups: z.array(z.object({
    id, label: z.string().min(1).max(120), shortLabel: z.string().min(1).max(24).optional(), kind: z.string().min(1).max(40),
    parent: id.optional(), lane: z.object({ key: z.string().min(1).max(64), order: z.number().int() }).strict().optional(),
  }).strict()).max(10_000),
  nodes: z.array(z.object({
    id, element: id.optional(), class: topologyNodeClassSchema, kind: z.string().min(1).max(60),
    /** Grid tee labels exceed 120 characters (proto-topology); `shortLabel` is what a drawing fits. */
    label: z.string().min(1).max(300), shortLabel: z.string().min(1).max(24).optional(), rank, group: id.optional(),
    ports: z.array(z.object({
      id, rank, media: z.array(id).min(1).max(16), direction: z.enum(['in', 'out', 'both']),
      /** Ports of one circuit connect inside the node; a port in no circuit is a terminal. Reach follows flow only into a port of the circuit it entered by. */
      circuit: id.optional(),
    }).strict()).min(1).max(256),
    bindings,
    /**
     * The most room a drawing around this item takes, in grid units, where a plugin asks for less than World gives: the
     * item's page then shows its whole width in an ordinary window. World's own room holds where nothing can be drawn in it.
     */
    room: z.object({ columns: z.number().int().min(1).max(200), rows: z.number().int().min(1).max(200) }).strict().optional(),
  }).strict()).max(20_000),
  edges: z.array(z.object({ id, rank, from: end, to: end, medium: id, directed: z.boolean(), bindings, group: id.optional() }).strict()).max(40_000),
  boundaries: z.array(z.object({ node: id, port: id, externalPortId: id }).strict()).max(256),
  /** What the object's overview draws, as its plugin judges its principal equipment: these nodes and the edges among them; World adds where the drawing stops. */
  overview: z.object({
    nodes: z.array(id).min(1).max(60), edges: z.array(id).max(240),
    /** Its drawing's places, where the plugin gives them (topologyPlacesSchema). */
    places: topologyPlacesSchema.optional(),
  }).strict().optional(),
}).strict().superRefine((graph, context) => {
  const issue = (message: string): void => context.addIssue({ code: 'custom', message })
  const unique = (kind: string, ids: ReadonlyArray<string>): void => {
    if (new Set(ids).size !== ids.length) issue(`duplicate ${kind} id`)
  }
  unique('medium', graph.media.map(medium => medium.id))
  unique('group', graph.groups.map(group => group.id))
  unique('node', graph.nodes.map(node => node.id))
  unique('edge', graph.edges.map(edge => edge.id))
  const media = new Set(graph.media.map(medium => medium.id))
  const groups = new Map(graph.groups.map(group => [group.id, group]))
  for (const group of graph.groups) {
    const seen = new Set<string>()
    for (let at: typeof group | undefined = group; at?.parent !== undefined; at = groups.get(at.parent)) {
      if (!groups.has(at.parent)) { issue(`group ${at.id} has unknown parent ${at.parent}`); break }
      if (seen.has(at.id)) { issue(`group ${group.id} is its own ancestor`); break }
      seen.add(at.id)
    }
  }
  const ports = new Map<string, ReadonlyArray<string>>()
  for (const node of graph.nodes) {
    if (node.group !== undefined && !groups.has(node.group)) issue(`node ${node.id} has unknown group ${node.group}`)
    unique(`port of node ${node.id}`, node.ports.map(port => port.id))
    for (const port of node.ports) {
      for (const medium of port.media) if (!media.has(medium)) issue(`port ${node.id}.${port.id} has unknown medium ${medium}`)
      ports.set(`${node.id}\u0000${port.id}`, port.media)
    }
  }
  for (const edge of graph.edges) {
    if (!media.has(edge.medium)) issue(`edge ${edge.id} has unknown medium ${edge.medium}`)
    if (edge.group !== undefined && !groups.has(edge.group)) issue(`edge ${edge.id} has unknown group ${edge.group}`)
    for (const at of [edge.from, edge.to]) {
      const carried = ports.get(`${at.node}\u0000${at.port}`)
      if (carried === undefined) issue(`edge ${edge.id} ends at unknown port ${at.node}.${at.port}`)
      else if (!carried.includes(edge.medium)) issue(`edge ${edge.id} carries ${edge.medium} into port ${at.node}.${at.port} of ${carried.join(', ')}`)
    }
  }
  if (graph.overview !== undefined) {
    const nodes = new Set(graph.nodes.map(node => node.id))
    const drawn = new Set(graph.overview.nodes)
    for (const node of graph.overview.nodes) if (!nodes.has(node)) issue(`the overview names unknown node ${node}`)
    for (const id of graph.overview.edges) {
      const edge = graph.edges.find(entry => entry.id === id)
      if (edge === undefined) issue(`the overview names unknown edge ${id}`)
      else if (!drawn.has(edge.from.node) || !drawn.has(edge.to.node)) issue(`the overview edge ${id} ends outside the overview's nodes`)
    }
    const { places } = graph.overview
    if (places !== undefined) {
      const edges = new Set(graph.edges.map(edge => edge.id))
      unique('placed node', places.nodes.map(node => node.id))
      unique('placed edge', places.edges.map(edge => edge.id))
      for (const node of places.nodes) if (!drawn.has(node.id)) issue(`the overview places ${node.id}, which it does not draw`)
      for (const edge of [...places.edges.map(entry => entry.id), ...places.stops.map(stop => stop.edge)]) if (!edges.has(edge)) issue(`the overview places unknown edge ${edge}`)
    }
  }
  for (const boundary of graph.boundaries) {
    if (!ports.has(`${boundary.node}\u0000${boundary.port}`)) issue(`boundary ${boundary.externalPortId} names unknown port ${boundary.node}.${boundary.port}`)
  }
  // Every binding reads the graph's own object, so inspecting that object covers the whole graph.
  for (const item of [...graph.nodes, ...graph.edges]) {
    for (const binding of item.bindings) {
      for (const ref of [binding.ref, ...(binding.while === undefined ? [] : [binding.while])]) {
        if (refObjectId(ref) !== graph.objectId) issue(`${item.id} binds ${ref} of another object`)
      }
    }
  }
})

export type TopologyGraph = z.output<typeof topologyGraphSchema>
export type TopologyNode = TopologyGraph['nodes'][number]
export type TopologyEdge = TopologyGraph['edges'][number]
