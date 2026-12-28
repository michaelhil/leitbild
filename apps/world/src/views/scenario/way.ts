// Ways on the map: a dashed line through the points of each, and the names of those that have one. A way that is not worked out yet is thin
// and dotted.
import { Marker } from '@shared/map'
import type { Data } from '@leitbild/scenario'
import type { Ground } from '../drawing.ts'
import { linesIn } from './shown.ts'

export const wayOn = ({ map, styled }: Ground, is: 'known' | 'not worked out' = 'known'): { show(line: Data | undefined, colour: string): void; takeAway(): void } => {
  const id = `way-${crypto.getRandomValues(new Uint32Array(1))[0]}`
  let told: readonly unknown[] = [], names: readonly Marker[] = [], ended = false
  const noLine = (): void => { if (map.getLayer(id) !== undefined) map.removeLayer(id); if (map.getSource(id) !== undefined) map.removeSource(id) }
  const noNames = (): void => { for (const name of names) name.remove() }
  return {
    show: (line, colour) => {
      if (line === told[0] && colour === told[1]) return
      told = [line, colour]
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
        map.addSource(id, { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: lines.filter(points => points.length > 1).map(points => points.map(({ at }) => [at.lon, at.lat])) } } })
        map.addLayer({ id, type: 'line', source: id, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': colour, ...(is === 'known' ? { 'line-width': 2, 'line-dasharray': [2, 2] } : { 'line-width': 1.5, 'line-dasharray': [0.5, 3] }) } })
      })
    },
    takeAway: () => { ended = true; noNames(); styled(noLine) },
  }
}
