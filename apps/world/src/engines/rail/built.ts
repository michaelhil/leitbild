// What stands on a line: its signals, sections, points and crossings, and what is known of each train at the desk, as the components
// the engine takes into the line when it begins.
import type { Named, Use } from '@leitbild/scenario'
import type { Network } from '../../plugins/railway/engine/network.ts'
import { headingAt, lonLatAt } from '../../plugins/railway/line/places.ts'
import type { Train } from './trains.ts'

export const rounded = (x: number, places: number): number => +x.toFixed(places)
/** Where a train or a signal on a track points, in degrees from true north; `back`: against the way the track is measured. */
export const headingOf = (net: Network, track: string, at: number, back: boolean): number =>
  (headingAt(net, { track, at }) + (back ? 180 : 0) + 360) % 360
type Placed = { readonly lon: number; readonly lat: number; readonly turn: number }
/** Where something lies on a track. A heading counts clockwise from north, and `turn` the other way round from there. */
export const placed = (net: Network, track: string, at: number, back: boolean): Placed => {
  const [lon, lat] = lonLatAt(net, { track, at })
  return { lon: rounded(lon, 7), lat: rounded(lat, 7), turn: rounded(360 - headingOf(net, track, at, back), 1) % 360 }
}
export const lastOf = (name: string): string => name.slice(name.lastIndexOf('/') + 1)
/** The component in the line that says what the desk knows of a train. */
export const atTheDesk = (engine: string, train: Train): string => `${engine}/trains/${lastOf(train.name)}`

type Groups = Named<Use & { readonly contains: Named<Use> }>
const group = (label: string, items: readonly (readonly [string, Use])[]): Groups[string] =>
  ({ of: 'rail/group', parameters: { label }, contains: Object.fromEntries(items) })
export const builtOn = (net: Network, trains: readonly Train[]): Groups => {
  const { signals, sections, points, crossings, stations } = net.line
  const station = (id: string): string => stations.find(one => one.id === id)?.label ?? id
  return {
    signals: group('Signals', signals.map(one => [one.id, {
      of: 'rail/signal', at: placed(net, one.track, one.at, one.direction === 'up'),
      parameters: { label: one.label, stands: one.kind, station: station(one.station), direction: one.direction },
    }])),
    sections: group('Sections', sections.map(({ id, label, kind }) => [id, { of: 'rail/section', parameters: { label, lies: kind } }])),
    points: group('Points', points.map(one => [one.id, { of: 'rail/points', parameters: { label: one.label, station: station(one.station) } }])),
    crossings: group('Level crossings', crossings.map(({ id, label, track, at }) =>
      [id, { of: 'rail/crossing', at: placed(net, track, at, false), parameters: { label } }])),
    trains: group('Trains', trains.map(train => [lastOf(train.name), {
      of: 'rail/train at the desk', parameters: { label: train.label, direction: train.settings.direction, train: train.name },
    }])),
  }
}
