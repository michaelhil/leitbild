import type { TopologyPlaces } from '../../../core/observation/topology.ts'
import { pairs, units, unitsOf } from './plant/graph.ts'

// Where the picture of the whole unit stands, on the drawing's grid of 62 by 38. From left to right: the reactor with
// its lead chemistry above it, and under it the air that cools its vessel, its gas and heating, and its relief tank; the four pairs of steam generators, each in a row of its own with its lead
// pumps before it and its valves behind it; the feedwater and steam headers; the turbine with the condenser and the way
// of the water back under it; the electrical supply. Whoever adds an item to the picture (screen.ts) gives it and its
// lines a place here; the plugin's test checks the drawing.

type Side = TopologyPlaces['nodes'][number]['text']
type Item = readonly [x: number, y: number, width: number, height: number, text: Side]
type Way = ReadonlyArray<readonly [x: number, y: number]>

/** The rows of the pairs, from the top: each is eight high, and its hot lead enters one below its top. */
const rows = pairs.map((pair, index) => ({ pair, top: 2 + 8 * index }))

const items: Readonly<Record<string, Item>> = {
  OX: [1, 2, 2, 3, 'bottom'], CORE: [1, 12, 3, 7, 'top'], RVAC: [2, 21, 2, 2, 'bottom'], DMP: [2, 27, 2, 2, 'bottom'], VESSEL: [9, 33, 2, 2, 'right'], RT: [17, 34, 2, 3, 'right'],
  ...Object.fromEntries(rows.flatMap(({ pair, top }): ReadonlyArray<readonly [string, Item]> => [
    [`SG${pair}`, [17, top, 3, 3, 'bottom']], [`LP${unitsOf(pair)[0]}`, [12, top + 3, 2, 2, 'bottom']],
    [`SV${pair}`, [23, top, 2, 2, 'top']], [`FV${pair}`, [23, top + 3, 2, 2, 'bottom']],
  ])),
  FWH: [28, 5, 0.5, 29, 'bottom'], HDR: [31, 2, 0.5, 26, 'top'],
  TCV: [35, 2, 2, 2, 'top'], BYP: [35, 6, 2, 2, 'bottom'], TG: [43, 2, 2, 2, 'top'],
  COND: [43, 9, 3, 3, 'right'], SP: [44, 14, 2, 2, 'right'],
  CP: [38, 13, 2, 2, 'left'], LPH: [38, 17, 3, 2, 'right'], DEA: [38, 21, 2, 4, 'right'], FP: [38, 27, 2, 2, 'right'], HPH: [38, 31, 3, 3, 'bottom'], TOP: [33, 31, 3, 3, 'bottom'],
  GCB: [49, 2, 2, 2, 'bottom'], GRID: [51, 8, 6, 0.5, 'right'],
  BUSA: [54, 14, 6, 0.5, 'right'], DGA: [54, 17, 2, 2, 'bottom'], BATA: [58, 17, 2, 2, 'bottom'],
  BUSB: [54, 25, 6, 0.5, 'right'], DGB: [54, 28, 2, 2, 'bottom'], BATB: [58, 28, 2, 2, 'bottom'],
}

const lines: Readonly<Record<string, Way>> = {
  ...Object.fromEntries(rows.flatMap(({ pair, top }): ReadonlyArray<readonly [string, Way]> => [
    [`HOT-SG${pair}`, [[4, 15], [8, 15], [8, top + 1], [17, top + 1]]],
    [`SG${pair}-LP${unitsOf(pair)[0]}`, [[17, top + 2], [16, top + 2], [16, top + 4], [14, top + 4]]],
    [`LP${unitsOf(pair)[0]}-COLD`, [[12, top + 4], [10, top + 4], [10, 17], [4, 17]]],
    [`FWH-FV${pair}`, [[28, top + 4], [25, top + 4]]],
    [`FV${pair}-SG${pair}`, [[23, top + 4], [22, top + 4], [22, top + 2], [20, top + 2]]],
    [`SG${pair}-SV${pair}`, [[20, top + 1], [23, top + 1]]],
    [`SV${pair}-HDR`, [[25, top + 1], [31, top + 1]]],
  ])),
  'COLD-OX': [[4, 13], [5, 13], [5, 4], [3, 4]], 'OX-COLD': [[3, 3], [6, 3], [6, 14], [4, 14]],
  'HOT-RT': [[4, 18.5], [5.5, 18.5], [5.5, 36], [17, 36]], 'VESSEL-HOT': [[9, 34], [6.5, 34], [6.5, 18], [4, 18]],
  'DMP-RVAC': [[2, 28], [0.5, 28], [0.5, 22], [2, 22]],
  'HDR-TCV': [[31.5, 3], [35, 3]], 'TCV-TG': [[37, 3], [43, 3]], 'TG-COND': [[44, 4], [44, 9]],
  'HDR-BYP': [[31.5, 7], [35, 7]], 'BYP-COND': [[37, 7], [41, 7], [41, 10], [43, 10]],
  'HDR-TOP': [[31.5, 26], [34, 26], [34, 31]],
  'COND-CP': [[43, 11], [39, 11], [39, 13]], 'CP-LPH': [[39, 15], [39, 17]], 'LPH-DEA': [[39, 19], [39, 21]], 'DEA-FP': [[39, 25], [39, 27]], 'FP-HPH': [[39, 29], [39, 31]],
  'HPH-TOP': [[38, 33], [36, 33]], 'TOP-HPH': [[36, 32], [38, 32]], 'TOP-FWH': [[33, 33], [28.5, 33]],
  'SEA-SP': [[45, 19], [45, 16]], 'SP-COND': [[45, 14], [45, 12]],
  'TG-GCB': [[45, 3], [49, 3]], 'GCB-GRID': [[51, 3], [54, 3], [54, 8]],
  'GRID-BUSA': [[56, 8.5], [56, 14]], 'GRID-BUSB': [[52, 8.5], [52, 23], [57, 23], [57, 25]],
  'DGA-BUSA': [[55, 17], [55, 14.5]], 'BUSA-BATA': [[59, 14.5], [59, 17]], 'DGB-BUSB': [[55, 28], [55, 25.5]], 'BUSB-BATB': [[59, 25.5], [59, 28]],
}

/** Where the drawing stops: the sea is a word at the pumps that draw from it. */
const stops: Readonly<Record<string, Item>> = { 'SEA-SP': [44, 19, 2, 1, 'right'] }

export const unitPlaces: TopologyPlaces = {
  columns: 62, rows: 38,
  nodes: Object.entries(items).map(([id, [x, y, width, height, text]]) => ({ id, x, y, width, height, text })),
  edges: Object.entries(lines).map(([id, points]) => ({ id, points: points.map(([x, y]): [number, number] => [x, y]) })),
  stops: Object.entries(stops).map(([edge, [x, y, width, height, text]]) => ({ edge, x, y, width, height, text })),
}
/** The items the picture draws, and the lines between them. Both lead pumps of a pair are drawn in the one place the first has. */
export const drawnItems: ReadonlySet<string> = new Set([...Object.keys(items), ...units.map(unit => `LP${unit}`)])
export const drawnLines: ReadonlySet<string> = new Set([...Object.keys(lines).filter(line => !(line in stops)), ...pairs.flatMap(pair => unitsOf(pair).flatMap(unit => [`SG${pair}-LP${unit}`, `LP${unit}-COLD`]))])
