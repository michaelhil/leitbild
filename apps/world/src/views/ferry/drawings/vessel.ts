// A vessel on the map: the plain mark with a pointer that follows `heading`, and its way with the berths, which follows `line`:
// data with `points`, each with `at`, and `berth` with `name` where the vessel lies.
import { Marker } from '@shared/map'
import type { Data } from '@leitbild/scenario'
import { type DrawingCode, type LonLat, isLonLat } from '../map.ts'
import { markOn } from './mark.ts'

type Point = { readonly at: LonLat; readonly berth?: { readonly name?: string } }
const pointsOf = (line: Data | undefined): readonly Point[] => {
  const points = typeof line === 'object' && line !== null && 'points' in line ? line.points : undefined
  return Array.isArray(points) ? (points as unknown as Point[]).filter(point => isLonLat(point?.at)) : []
}

export const draw: DrawingCode = (ground, chosen) => {
  const { map } = ground, { mark, ...plain } = markOn(ground, chosen), pointer = document.createElement('i'), id = `way-${crypto.getRandomValues(new Uint32Array(1))[0]}`
  pointer.className = 'pointer', mark.append(pointer)
  let told: Data | undefined, berths: Marker[] = [], ended = false
  const noLine = (): void => { if (map.getLayer(id) !== undefined) map.removeLayer(id); if (map.getSource(id) !== undefined) map.removeSource(id) }
  const way = (points: readonly Point[], colour: string): void => {
    for (const berth of berths) berth.remove()
    berths = points.filter(point => typeof point.berth?.name === 'string').map(({ at, berth }) => {
      const label = document.createElement('div')
      label.className = 'berth', label.textContent = berth!.name!
      return new Marker({ element: label, anchor: 'top', offset: [0, 18] }).setLngLat([at.lon, at.lat]).addTo(map)
    })
    ground.styled(() => {
      if (ended) return
      noLine()
      map.addSource(id, { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: points.map(({ at }) => [at.lon, at.lat]) } } })
      map.addLayer({ id, type: 'line', source: id, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': colour, 'line-width': 2, 'line-dasharray': [2, 2] } })
    })
  }
  return {
    show: shown => {
      const { heading, line } = shown.follows
      plain.show(shown)
      pointer.hidden = typeof heading !== 'number'
      if (typeof heading === 'number') pointer.style.transform = `rotate(${heading}deg)`
      if (JSON.stringify(line) !== JSON.stringify(told)) told = line, way(pointsOf(line), typeof shown.visual.colour === 'string' ? shown.visual.colour : '#1f6f8b')
    },
    takeAway: () => { ended = true; plain.takeAway(); for (const berth of berths) berth.remove(); ground.styled(noLine) },
  }
}
