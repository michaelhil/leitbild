import { farBetween, type CountryNetwork, type Station } from './network.ts'

export type StationFound =
  | { readonly is: 'one'; readonly station: Station }
  | { readonly is: 'several'; readonly stations: ReadonlyArray<Station> }
  | { readonly is: 'none'; readonly like: ReadonlyArray<string> }

const plain = (text: string): string => text.normalize('NFC').toLowerCase().replace(/[\s.\-–]+/g, ' ').trim()
/** Without a last word that says only what it is; the map has a few such names. */
const bare = (text: string): string => plain(text).replace(/ (stasjon|station|holdeplass|haldeplass)$/, '')
/** Places where trains stop come before places that only have a name on the railway. */
const isStop = (station: Station): boolean => station.kind === 'station' || station.kind === 'halt'

/** Finds a station by its name, by another name of it or by its code; a name that fits several is answered with all of them. */
export const findStation = (net: CountryNetwork, name: string): StationFound => {
  const asked = plain(name), on = net.stations.filter(station => station.spots.length > 0 && station.name !== undefined)
  const rounds: ReadonlyArray<(station: Station) => boolean> = [
    s => isStop(s) && plain(s.name!) === asked, s => isStop(s) && s.names.some(other => plain(other) === asked), s => s.code !== undefined && plain(s.code) === asked, s => plain(s.name!) === asked,
    s => isStop(s) && bare(s.name!) === bare(name),
  ]
  for (const fits of asked === '' ? [] : rounds) {
    const found = on.filter(fits)
    // The same station may stand twice in the map, as a point and as an area.
    const apart = found.filter((s, k) => !found.slice(0, k).some(other => farBetween(s.lon, s.lat, other.lon, other.lat) < 1_000))
    if (apart.length === 1) return { is: 'one', station: apart[0]! }
    if (apart.length > 1) return { is: 'several', stations: apart }
  }
  const like = [...new Set(on.filter(s => asked !== '' && (plain(s.name!).includes(asked) || asked.includes(plain(s.name!)))).map(s => s.name!))].sort((a, b) => a.length - b.length || (a < b ? -1 : 1))
  return { is: 'none', like: like.slice(0, 8) }
}
