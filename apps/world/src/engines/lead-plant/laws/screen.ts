import type { ObservationDeclaration } from '../../../core/observation/capabilities.ts'
import type { TopologyGraph } from '../../../core/observation/topology.ts'
import { lfrBuildingOf } from './model.ts'
import type { CompiledPlant } from './plant-kit.ts'
import { drawnItems, drawnLines, unitPlaces } from './places.ts'
import { pairs, unitsOf } from './plant/graph.ts'
import { sharedComponentOf } from './shared-components.ts'

// The unit as its displays show it. Its graph has every part that is calculated; its picture draws each of them that a
// person looks for at a glance. A small part is joined into the equipment it belongs to: that equipment's detail has
// its readings, and the lines into and out of it end there. The two lead pools stand in the reactor vessel, and are
// drawn so.

interface Joined { readonly to: string; readonly inlet: string; readonly outlet: string }
const joined: ReadonlyMap<string, Joined> = new Map<string, Joined>([
  ...['HOT', 'COLD', 'PROT', 'RODS'].map(id => [id, { to: 'CORE', inlet: 'inlet', outlet: 'outlet' }] as const),
  ['AIR', { to: 'DMP', inlet: 'inlet', outlet: 'inlet' }],
  ['STACK', { to: 'RVAC', inlet: 'outlet', outlet: 'outlet' }],
  ...pairs.flatMap(pair => unitsOf(pair).map(unit => [`SG${unit}`, { to: `SG${pair}`, inlet: 'leadInlet', outlet: 'leadOutlet' }] as const)),
])
/** Lines that end at the reactor vessel beside the lead's main way: each has an end of its own there. */
const besideTheWay: ReadonlySet<string> = new Set(['COLD-OX', 'OX-COLD', 'VESSEL-HOT', 'HOT-RT'])
/** The equipment a part of the unit's graph is shown as. */
export const shownAs = (id: string): string => joined.get(id)?.to ?? id
/** Of these the ones with a card of their own, which the card of their equipment lists: a person works them, or looks at them, by themselves. */
const devices: ReadonlySet<string> = new Set(['RODS'])
/** The card that has a part's readings. */
const cardOf = (id: string): string => devices.has(id) ? id : shownAs(id)

type Node = TopologyGraph['nodes'][number]
/**
 * What an item is drawn as, where its readings alone do not tell the drawing: the feedwater heaters and the vessel's air
 * cooling are heat exchangers, a battery is a source of power, and the lead's heaters and its oxygen dosers give it something.
 */
const drawnClass: Readonly<Record<string, Node['class']>> = { LPH: 'transfer', HPH: 'transfer', RVAC: 'transfer', BATA: 'source', BATB: 'source', VESSEL: 'transfer', OX: 'transfer' }
/** What an item's drawing shows besides: how far each bank of shutdown rods is in, how full a battery is, and the oxygen in the lead, as so many times the goal. */
const drawnBesides: Readonly<Record<string, ReadonlyArray<Omit<Node['bindings'][number], 'ref'> & { readonly path: string }>>> = {
  CORE: ['RODS.bankAInsertion', 'RODS.bankBInsertion'].map(path => ({ role: 'position', path, group: 'Shutdown rods' })),
  OX: [{ role: 'value', path: 'OX.oxygen', word: 'O2' }],
  BATA: [{ role: 'value', path: 'BATA.charge', word: 'LEFT' }], BATB: [{ role: 'value', path: 'BATB.charge', word: 'LEFT' }],
}

/**
 * The reactor's page draws the vessel with all four pairs of steam generators beside it, 52 columns in World's own room:
 * wider than a window of 1440 by 900 shows at the size a page opens in. Within this room it is drawn in 47, which it shows.
 */
const drawnWithin: Readonly<Record<string, Node['room']>> = { CORE: { columns: 47, rows: 31 } }

/** The grid takes the generator's power and gives the buses theirs at one connection; a drawing needs a port for each way. */
const gridOut = 'toBuses'

export const drawOnScreen = (graph: TopologyGraph): TopologyGraph => {
  const end = (edge: string, at: TopologyGraph['edges'][number]['from'], side: 'inlet' | 'outlet'): typeof at => {
    const into = joined.get(at.node)
    return into === undefined ? at : besideTheWay.has(edge) ? { node: into.to, port: `${at.node}.${at.port}` } : { node: into.to, port: into[side] }
  }
  const ownEnd = (at: { readonly node: string; readonly port: string }): string => `${at.node}.${at.port}`
  const ownEnds = graph.edges.filter(edge => besideTheWay.has(edge.id)).flatMap(edge => [edge.from, edge.to]).filter(at => joined.has(at.node))
    .map(at => { const id = ownEnd(at); return { ...graph.nodes.find(node => node.id === at.node)!.ports.find(port => port.id === at.port)!, id, rank: id } })
  const portsOf = (node: Node): Node['ports'] => node.id === 'GRID' ? node.ports.flatMap(port => [{ ...port, direction: 'in' as const }, { ...port, id: gridOut, rank: gridOut, direction: 'out' as const }])
    : node.id === 'CORE' ? [...node.ports, ...ownEnds] : node.ports
  const nodes = graph.nodes.filter(node => !joined.has(node.id)).map((node): Node => ({
    ...node, class: drawnClass[node.id] ?? node.class, ports: portsOf(node),
    bindings: [...node.bindings, ...(drawnBesides[node.id] ?? []).map(({ path, ...binding }) => ({ ...binding, ref: `${graph.objectId}#${path}` as Node['bindings'][number]['ref'] }))],
    ...(drawnWithin[node.id] === undefined ? {} : { room: drawnWithin[node.id] }),
  }))
  const edges = graph.edges.map(edge => ({ ...edge, from: edge.from.node === 'GRID' ? { node: 'GRID', port: gridOut } : end(edge.id, edge.from, 'outlet'), to: end(edge.id, edge.to, 'inlet') })).filter(edge => edge.from.node !== edge.to.node)
  return { ...graph, nodes, edges, overview: {
    nodes: nodes.map(node => node.id).filter(id => drawnItems.has(id)),
    edges: edges.map(edge => edge.id).filter(id => drawnLines.has(id)),
    places: unitPlaces,
  } }
}

/**
 * What a card leads with where the order of the unit's rules and key values is not the one a person needs. While the
 * alarm "Moisture in the gas" stands, its card has room for two readings: they are the two that tell a leak from a
 * meter that is off. The drawing shows the steam generators in pairs: which of the two is in service stands first on
 * their card.
 */
const cardLeads: Readonly<Record<string, ReadonlyArray<string>>> = {
  // The two thermometers the rods can follow, and the one reading that says which of them is right, under each other.
  // The core inlet and the bottom of the pool, the two that feedwater and rods can go by on the cold side, under each other too. After a trip the rods' state comes first in the column of eight: both still have room.
  CORE: ['CORE.outletA', 'CORE.outletB', 'CORE.outletByAssemblies', 'CORE.neutronPower', 'CORE.claddingTemperature', 'CORE.inletTemperature', 'COLD.bottomTemperature', 'CORE.outletSpread', 'CORE.thermalPower'],
  ...Object.fromEntries(pairs.map(pair => [`SG${pair}`, [...unitsOf(pair).map(unit => `SG${unit}.isolated`), `SG${pair}.leadOutletTemperature`]])),
  VESSEL: ['moisture', 'hydrogen', 'coverGasPressure', 'argonVent', 'heaterPower', 'nitrogen', 'argonStore'].map(name => `VESSEL.${name}`),
}

/** What the unit declares, with each joined part's readings on the equipment it is shown as, or on its own card; of these elements only, where a display asks for some. */
export const declareOnScreen = (declaration: ObservationDeclaration, plant: CompiledPlant, elementIds?: ReadonlyArray<string>): ObservationDeclaration => {
  const asked = elementIds === undefined ? undefined : new Set(elementIds)
  const labels = new Map(plant.graph.components.map(component => [String(component.id), component.label]))
  const ends = new Map(plant.graph.links.map(link => [String(link.id), [link.fromComponentIndex, link.toComponentIndex].map(index => shownAs(String(plant.graph.components[index]!.id)))] as const))
  const inside = (id: string): boolean => { const between = ends.get(id); return between !== undefined && between[0] === between[1] }
  return {
    ...declaration,
    observables: declaration.observables.filter(({ element }) => element === undefined || !inside(element))
      .map(observable => ({
        ...observable, ...(observable.element === undefined ? {} : { element: cardOf(observable.element) }), ...(observable.decidingElement === undefined ? {} : { decidingElement: cardOf(observable.decidingElement) }),
      }))
      .filter(({ element }) => asked === undefined || (element !== undefined && asked.has(element))),
    elements: declaration.elements.filter(({ id }) => cardOf(id) === id && !inside(id) && (asked === undefined || asked.has(id))).map(element => {
      const between = ends.get(element.id), component = lfrBuildingOf(element.id) === undefined ? sharedComponentOf(element.id) : undefined
      const leads = cardLeads[element.id]?.map(path => `${declaration.objectId}#${path}` as Node['bindings'][number]['ref'])
      return between === undefined ? { ...element, ...(devices.has(element.id) ? { parent: shownAs(element.id) } : {}), ...(component === undefined ? {} : { component }), ...(leads === undefined ? {} : { lead: leads }) } : { ...element, label: between.map(id => labels.get(id)!).join(' to ') }
    }),
  }
}
