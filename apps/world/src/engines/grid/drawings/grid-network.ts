// The grid on the map as one picture: its buses, the lines between them, and near by its units and loads. A line is coloured by how
// far it is loaded and dashed where it is open; a bus with no power is red. A visual may say `near`: it is drawn only from near by.
import type { DrawingOfAll, Shown } from '../../../views/drawing.ts'

const GREY = '#8a94a3', RED = '#d92d20', AMBER = '#d98a00', BLUE = '#2f6fb0'
const colourOf = ({ visual, follows: { is, loading, powered } }: Shown): string =>
  is === 'tripped' || powered === false ? RED : is === 'open' || is === 'offline' ? GREY
    : typeof loading === 'number' ? loading > 100 ? RED : loading > 80 ? AMBER : BLUE : typeof visual.colour === 'string' ? visual.colour : BLUE
let pictures = 0

export const drawAll: DrawingOfAll = ({ map, styled }, chosen) => {
  const id = `grid-${++pictures}`, layers = [`${id}-lines`, `${id}-open`, `${id}-buses`, `${id}-near`] as const
  let told: Parameters<ReturnType<DrawingOfAll>['show']> | undefined, ended = false
  const featuresOf = () => ({ type: 'FeatureCollection' as const, features: (told?.[0] ?? []).flatMap(shown => {
    const { name, at, ends, visual, follows } = shown
    const geometry = ends !== undefined ? { type: 'LineString' as const, coordinates: ends.map(end => [end.lon, end.lat]) } : at === undefined ? undefined : { type: 'Point' as const, coordinates: [at.lon, at.lat] }
    return geometry === undefined ? [] : [{ type: 'Feature' as const, geometry, properties: {
      name, colour: colourOf(shown), pointed: told![1].has(name), of: ends === undefined ? visual.near === true ? 'near' : 'bus' : follows.is === 'closed' ? 'line' : 'open',
    } }]
  }) })
  const draws = (): void => {
    if (ended) return
    const data = featuresOf(), source = map.getSource(id) as { setData(data: unknown): void } | undefined
    if (source !== undefined) return source.setData(data)
    map.addSource(id, { type: 'geojson', data })
    const colour = ['get', 'colour'] as never, width = ['case', ['get', 'pointed'], 6, 1.8] as never, filter = (of: string) => ['==', ['get', 'of'], of] as never
    map.addLayer({ id: layers[0], type: 'line', source: id, filter: filter('line'), paint: { 'line-color': colour, 'line-width': width } })
    map.addLayer({ id: layers[1], type: 'line', source: id, filter: filter('open'), paint: { 'line-color': colour, 'line-width': width, 'line-dasharray': [2, 2] } })
    map.addLayer({ id: layers[2], type: 'circle', source: id, filter: filter('bus'), paint: { 'circle-color': colour, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, 1.5, 10, 5] as never } })
    map.addLayer({ id: layers[3], type: 'circle', source: id, minzoom: 8, filter: filter('near'), paint: { 'circle-color': colour, 'circle-radius': 4, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 } })
  }
  const clicked = ({ point }: { readonly point: { readonly x: number; readonly y: number } }): void => {
    const there = layers.filter(layer => map.getLayer(layer) !== undefined)
    if (there.length === 0) return
    // A line is thin: a hand may miss it by a little. The point nearest to the hand wins over the line under it.
    const [first] = map.queryRenderedFeatures([[point.x - 4, point.y - 4], [point.x + 4, point.y + 4]], { layers: there })
    if (typeof first?.properties.name === 'string') chosen(first.properties.name)
  }
  map.on('click', clicked)
  return {
    show: (all, pointed) => { const first = told === undefined; told = [all, pointed]; if (first) styled(draws); else if (map.getSource(id) !== undefined) draws() },
    takeAway: () => {
      ended = true, map.off('click', clicked)
      for (const layer of layers) if (map.getLayer(layer) !== undefined) map.removeLayer(layer)
      if (map.getSource(id) !== undefined) map.removeSource(id)
    },
  }
}
