// The grid on the map as one picture: its lines, buses, units and loads, its links and where it meets others. How each looks, and from how near it is drawn, is worked out in
// ../on-the-map.ts; here it is laid on the map, in few layers for thousands of components.
import type { DrawingOfAll, SignsOfAll } from '../../../views/drawing.ts'
import { featuresOf, signsOf } from '../on-the-map.ts'
import { CREDIT, type Routes, readRoutes } from '../routes.ts'

const get = (name: string) => ['get', name], is = (name: string, value: string | number | boolean) => ['==', get(name), value]
/** Grows as one comes nearer. `more`: beside its own size, where it is pointed at. */
const grows = (stops: readonly (readonly [zoom: number, by: number])[], more: number) => ['interpolate', ['linear'], ['zoom'], ...stops.flatMap(([zoom, by]) => [zoom, ['+', ['*', by, get('size')], ['case', get('pointed'), more, 0]]])]
const WIDTH = [[4, 0.5], [8, 1], [12, 1.8], [16, 3]] as const, RADIUS = [[4, 0.5], [8, 1], [12, 1.7]] as const
const NEARNESS = [0, 5.5, 7, 8] as const, POINTED = '#1d4ed8'
/** An arrow that points along a line, dark in a light edge, as so many points of a picture: it needs no letters of the map. */
const SIDE = 32
const arrow = (): { readonly width: number; readonly height: number; readonly data: Uint8Array } => {
  const data = new Uint8Array(SIDE * SIDE * 4), tip = [22, 16] as const, from = (x: number, y: number, [ax, ay]: readonly [number, number]): number => {
    const [dx, dy] = [tip[0] - ax, tip[1] - ay], along = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)))
    return Math.hypot(x - ax - along * dx, y - ay - along * dy)
  }
  for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) {
    const off = Math.min(from(x, y, [11, 6]), from(x, y, [11, 26]))
    if (off < 4.5) data.set(off < 2.2 ? [31, 41, 55, 255] : [255, 255, 255, 230], (y * SIDE + x) * 4)
  }
  return { width: SIDE, height: SIDE, data }
}
let pictures = 0

/** The layers of one picture, from below. Every line and every point is in one, by from how near it is drawn. */
const layersIn = (id: string) => [
  { id: `${id}-under`, type: 'line', source: id, filter: ['all', ['match', get('of'), ['line', 'broken', 'link'], true, false], get('pointed')], paint: { 'line-color': POINTED, 'line-opacity': 0.45, 'line-width': grows(WIDTH, 9) } },
  ...NEARNESS.slice(0, 2).flatMap(from => (['line', 'broken'] as const).map(of => ({
    id: `${id}-${of}-${from}`, type: 'line', source: id, minzoom: from, filter: ['all', is('of', of), is('from', from)],
    paint: { 'line-color': get('colour'), 'line-width': grows(WIDTH, 2), ...(of === 'broken' ? { 'line-dasharray': [1.5, 1.5] } : {}) },
  }))),
  { id: `${id}-link`, type: 'line', source: id, filter: is('of', 'link'), paint: { 'line-color': get('colour'), 'line-width': grows(WIDTH, 2), 'line-dasharray': [4, 1.5] } },
  { id: `${id}-flows`, type: 'symbol', source: id, minzoom: 7, filter: get('flows'), layout: { 'symbol-placement': 'line', 'symbol-spacing': 140, 'icon-image': `${id}-arrow`, 'icon-rotation-alignment': 'map', 'icon-allow-overlap': true, 'icon-ignore-placement': true } },
  ...[['abroad', 0] as const, ...[...NEARNESS].reverse().map(from => ['point', from] as const)].map(([of, from]) => ({
    id: `${id}-${of}-${from}`, type: 'circle', source: id, minzoom: from, filter: ['all', is('of', of), is('from', from)],
    paint: { 'circle-color': get('colour'), 'circle-opacity': get('fill'), 'circle-stroke-color': get('edge'), 'circle-stroke-width': get('wide'), 'circle-radius': grows(RADIUS, 4) },
  })),
  { id: `${id}-around`, type: 'circle', source: id, filter: ['all', ['match', get('of'), ['point', 'abroad'], true, false], get('pointed')], paint: { 'circle-opacity': 0, 'circle-stroke-color': POINTED, 'circle-stroke-opacity': 0.8, 'circle-stroke-width': 4, 'circle-radius': grows(RADIUS, 7) } },
]

/** The ways of the lines, once they are read: one lot for every map of the page. */
let routes: Routes | undefined
export const signs: SignsOfAll = all => signsOf(all, routes)

export const drawAll: DrawingOfAll = ({ map, styled }, chosen) => {
  const id = `grid-${++pictures}`, layers = layersIn(id)
  let told: Parameters<ReturnType<DrawingOfAll>['show']> | undefined, ended = false
  const draws = (): void => {
    if (ended) return
    const data = { type: 'FeatureCollection' as const, features: featuresOf(...told!, routes) }, source = map.getSource(id) as { setData(data: unknown): void } | undefined
    if (source !== undefined) return source.setData(data)
    map.addImage(`${id}-arrow`, arrow(), { pixelRatio: 2 })
    map.addSource(id, { type: 'geojson', data, attribution: CREDIT } as never)
    for (const layer of layers) map.addLayer(layer as never)
  }
  const clicked = ({ point }: { readonly point: { readonly x: number; readonly y: number } }): void => {
    const there = layers.map(layer => layer.id).filter(layer => map.getLayer(layer) !== undefined)
    if (there.length === 0) return
    // A line is thin: a hand may miss it by a little. The point nearest to the hand wins over the line under it.
    const [first] = map.queryRenderedFeatures([[point.x - 4, point.y - 4], [point.x + 4, point.y + 4]], { layers: there })
    if (typeof first?.properties.name === 'string') chosen(first.properties.name)
  }
  map.on('click', clicked)
  // Until they are there the lines are straight. So they stay where the routes cannot be read, and the legend says so; the next picture asks again.
  if (routes === undefined || routes.size === 0) void readRoutes().catch((): Routes => new Map()).then(all => { routes = all; if (told !== undefined && !ended && map.getSource(id) !== undefined) draws() })
  return {
    show: (all, pointed) => { const first = told === undefined; told = [all, pointed]; if (first) styled(draws); else if (map.getSource(id) !== undefined) draws() },
    takeAway: () => {
      ended = true, map.off('click', clicked)
      for (const layer of layers) if (map.getLayer(layer.id) !== undefined) map.removeLayer(layer.id)
      if (map.getSource(id) !== undefined) map.removeSource(id), map.removeImage(`${id}-arrow`)
    },
  }
}
