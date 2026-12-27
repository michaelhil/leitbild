// A way on the map: a dashed line through the points of data as `{"points": [{"at": {"lon", "lat"}, "berth": {"name"}}]}`, and the names of its berths.
import { Marker } from '@shared/map'
import type { Data } from '@leitbild/scenario'
import { type LonLat, isLonLat } from '../visuals.ts'
import type { Ground } from './map.ts'

type Point = { readonly at: LonLat; readonly berth?: { readonly name?: string } }
const pointsOf = (line: Data | undefined): readonly Point[] => {
  const points = typeof line === 'object' && line !== null && 'points' in line ? line.points : undefined
  return Array.isArray(points) ? (points as unknown as Point[]).filter(point => isLonLat(point?.at)) : []
}
export const wayOn = ({ map, styled }: Ground): { show(line: Data | undefined, colour: string): void; takeAway(): void } => {
  const id = `way-${crypto.getRandomValues(new Uint32Array(1))[0]}`
  let told = '', berths: readonly Marker[] = [], ended = false
  const noLine = (): void => { if (map.getLayer(id) !== undefined) map.removeLayer(id); if (map.getSource(id) !== undefined) map.removeSource(id) }
  const noBerths = (): void => { for (const berth of berths) berth.remove() }
  return {
    show: (line, colour) => {
      const now = JSON.stringify([line, colour]), points = pointsOf(line)
      if (now === told) return
      told = now
      noBerths()
      berths = points.filter(point => typeof point.berth?.name === 'string').map(({ at, berth }) => {
        const label = document.createElement('div')
        label.className = 'berth', label.textContent = berth!.name!
        return new Marker({ element: label, anchor: 'top', offset: [0, 18] }).setLngLat([at.lon, at.lat]).addTo(map)
      })
      styled(() => {
        if (ended) return
        noLine()
        if (points.length < 2) return
        map.addSource(id, { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: points.map(({ at }) => [at.lon, at.lat]) } } })
        map.addLayer({ id, type: 'line', source: id, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': colour, 'line-width': 2, 'line-dasharray': [2, 2] } })
      })
    },
    takeAway: () => { ended = true; noBerths(); styled(noLine) },
  }
}
