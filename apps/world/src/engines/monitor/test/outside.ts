// An outside for tests: made-up answers in the forms of the four public sources of the prepared scenario, and an hour that the test
// moves. Nothing is read from a network.
import type { Gave, Outside } from '../outside.ts'

export const MORNING = Date.parse('2027-01-12T06:00:00.000Z')
export const hour = (hours: number): string => new Date(MORNING + hours * 3_600_000).toISOString()
type Point = readonly [number, number]
const collection = (features: readonly { readonly at?: Point; readonly geometry?: unknown; readonly when?: unknown; readonly properties: object }[]): string =>
  JSON.stringify({ type: 'FeatureCollection', totalFeatures: features.length, features: features.map(({ at, geometry, ...more }) => ({ type: 'Feature', geometry: geometry ?? { type: 'Point', coordinates: at }, ...more })) })

export const cameras = (ids: readonly string[]): string => collection(ids.map((id, i) => ({
  at: [10 + i, 60], properties: { cameraId: id, description: `Camera ${id}`, roadNumber: 'E1', lastUpdateTime: hour(-0.1), stillImageUrl: `https://example.org/${id}.jpg`, 'status.stillImageAvailability': 'videoOrImagesAvailable' },
})))
export const stations = (wind: number, measured = -0.2): string => collection([{ at: [10.7, 59.9], properties: { REFERENCE_ID: 'one', LOCATION_DESCRIPTION: 'The pass', MEASUREMENT_TIME: hour(measured), AIR_TEMPERATURE: 0, WIND_SPEED: wind } }])
export const works = collection([{ at: [10.5, 59.5], properties: { SITUATION_ID: 's', RECORD_ID: 'r', LOCATION_DESCRIPTION: 'The bridge', DESCRIPTION: 'Works on the road.', SITUATION_TYPE: 'MaintenanceWorks', SEVERITY: 'high', START_TIME: hour(5), END_TIME: hour(50), COORDINATES_FOR_DISPLAY_LONGITUDE: 10.5, COORDINATES_FOR_DISPLAY_LATITUDE: 59.5 } }])
export const warnings = collection([{
  geometry: { type: 'Polygon', coordinates: [[[5, 58], [7, 58], [7, 60], [5, 58]]] }, when: { interval: [hour(2), hour(20)] },
  properties: { id: 'gale', title: 'Gale warning', description: 'A gale comes in the night.', web: 'https://example.org/gale', event: 'gale', severity: 'Moderate', instruction: 'Keep small boats in the harbour.' },
}])

/** Which of the answers an address of the prepared scenario gets. */
const listOf = (address: string): string => (address.includes('metalerts') ? 'warnings' : address.includes('Cctv') ? 'cameras' : address.includes('Weather') ? 'road-weather' : address.includes('Situation') ? 'traffic' : address)
export type Made = Outside & { hours: number; readonly gives: Map<string, string | Error>; readonly asked: string[] }
/** Answers by the name of the list, or by the address. An error is a source that cannot be read. */
export const madeUp = (more: Readonly<Record<string, string | Error>> = {}): Made => {
  const made: Made = {
    hours: 0, asked: [], gives: new Map(Object.entries({ cameras: cameras(['a', 'b']), 'road-weather': stations(4), traffic: works, warnings, ...more })),
    now: () => MORNING + made.hours * 3_600_000,
    read: async (address, least): Promise<Gave> => {
      const at = made.now(), list = listOf(address), gives = made.gives.get(list) ?? new Error(`nothing is made up for ${address}`)
      made.asked.push(list)
      return { at, 'not before': at + least * 1000, ...(gives instanceof Error ? { why: gives.message } : { text: gives }) }
    },
  }
  return made
}
