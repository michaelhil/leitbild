// The tracks of a line on the map: a dark line with a light middle, as a map draws a railway, and the names of its stations. The line
// says them under `line`, as the plain mark takes a line; a hand on a station's name chooses the line.
import { Marker } from '@shared/map'
import type { DrawingCode } from '../../../views/drawing.ts'
import { linesIn } from '../../../views/scenario/shown.ts'

const COLOUR = '#3b4252'
export const draw: DrawingCode = ({ map, styled }, chosen) => {
  const id = `tracks-${crypto.getRandomValues(new Uint32Array(1))[0]}`, layers = [`${id}-bed`, `${id}-rail`]
  let told: unknown, names: readonly Marker[] = [], ended = false
  const noLine = (): void => { for (const layer of layers) if (map.getLayer(layer) !== undefined) map.removeLayer(layer); if (map.getSource(id) !== undefined) map.removeSource(id) }
  const noNames = (): void => { for (const name of names) name.remove() }
  return {
    show: ({ follows: { line }, visual, means }, pointed) => {
      const colour = typeof visual.colour === 'string' ? visual.colour : COLOUR
      if (line === told) { for (const layer of layers) if (map.getLayer(layer) !== undefined) map.setPaintProperty(layers[0]!, 'line-width', pointed ? 8 : 5); return }
      told = line
      const lines = linesIn(line), tracks = lines.filter(points => points.length > 1)
      noNames()
      names = lines.flat().filter(point => point.name !== undefined).map(({ at, name }) => {
        const label = document.createElement('button')
        label.className = 'place', label.type = 'button', label.textContent = name!, label.title = means
        label.addEventListener('click', chosen)
        return new Marker({ element: label, anchor: 'top', offset: [0, 8] }).setLngLat([at.lon, at.lat]).addTo(map)
      })
      styled(() => {
        if (ended) return
        noLine()
        if (tracks.length === 0) return
        map.addSource(id, { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: tracks.map(points => points.map(({ at }) => [at.lon, at.lat])) } } })
        map.addLayer({ id: layers[0]!, type: 'line', source: id, layout: { 'line-cap': 'butt', 'line-join': 'round' }, paint: { 'line-color': colour, 'line-width': pointed ? 8 : 5 } })
        map.addLayer({ id: layers[1]!, type: 'line', source: id, layout: { 'line-cap': 'butt', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 1.5, 'line-dasharray': [6, 6] } })
      })
    },
    takeAway: () => { ended = true; noNames(); styled(noLine) },
  }
}
