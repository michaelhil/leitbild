// Ways on the map: a dashed line through the points of each, and the names of those that have one. A way that is not worked out yet is thin
// and dotted; an area is filled inside its edge.
import { Marker } from '@shared/map'
import type { Data } from '@leitbild/scenario'
import type { Ground } from '../drawing.ts'
import { areasOf, linesIn } from './shown.ts'

export const wayOn = ({ map, styled }: Ground, is: 'known' | 'not worked out' = 'known'): { show(line: Data | undefined, colour: string, filled?: boolean): void; takeAway(): void } => {
  const id = `way-${crypto.getRandomValues(new Uint32Array(1))[0]}`, inside = `${id}-inside`
  let told: readonly unknown[] = [], names: readonly Marker[] = [], ended = false
  const noLine = (): void => { if (map.getLayer(inside) !== undefined) map.removeLayer(inside); if (map.getSource(inside) !== undefined) map.removeSource(inside); if (map.getLayer(id) !== undefined) map.removeLayer(id); if (map.getSource(id) !== undefined) map.removeSource(id) }
  const noNames = (): void => { for (const name of names) name.remove() }
  return {
    show: (line, colour, filled = false) => {
      if (line === told[0] && colour === told[1] && filled === told[2]) return
      told = [line, colour, filled]
      const lines = linesIn(line)
      noNames()
      names = lines.flat().filter(point => point.name !== undefined).map(({ at, name }) => {
        const label = document.createElement('div')
        label.className = 'place', label.textContent = name!
        return new Marker({ element: label, anchor: 'top', offset: [0, 18] }).setLngLat([at.lon, at.lat]).addTo(map)
      })
      styled(() => {
        if (ended) return
        noLine()
        if (!lines.some(points => points.length > 1)) return
        const areas = filled ? areasOf(lines) : []
        if (areas.length > 0) {
          map.addSource(inside, { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: areas } } })
          // Under all ways, so that none is hidden by it.
          map.addLayer({ id: inside, type: 'fill', source: inside, paint: { 'fill-color': colour, 'fill-opacity': 0.16 } }, map.getStyle().layers.find(({ id: other }) => other.startsWith('way-') && !other.endsWith('-inside'))?.id)
        }
        map.addSource(id, { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: lines.filter(points => points.length > 1).map(points => points.map(({ at }) => [at.lon, at.lat])) } } })
        map.addLayer({ id, type: 'line', source: id, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': colour, ...(is === 'known' ? { 'line-width': 2, 'line-dasharray': [2, 2] } : { 'line-width': 1.5, 'line-dasharray': [0.5, 3] }) } })
      })
    },
    takeAway: () => { ended = true; noNames(); styled(noLine) },
  }
}
