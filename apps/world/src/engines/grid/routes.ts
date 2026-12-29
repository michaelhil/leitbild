// Which way the lines and links of a grid go over the ground. The routes lie beside the law's own model, in files that were made from the map together with it:
// those of real lines are simplified to within 50 m, and those of lines that a scenario adds were laid along the corridors that are there. The page reads them once and keeps
// them. No step of the grid tells one, and the grid is worked out without them. Pure, but for `readRoutes`.
import type { Shown } from '../../views/drawing.ts'
import type { LonLat } from '../../views/visuals.ts'
import { nameOf } from './names.ts'

type Point = readonly [lon: number, lat: number]
/** By the name of its component in the grid, as "lines/osm-1": the way from its first end to its last. */
export type Routes = ReadonlyMap<string, readonly Point[]>
type Part = { readonly id: string; readonly path: readonly (readonly number[])[] }
/** The files as the law has them. */
export type RoutesFile = { readonly branches: readonly Part[]; readonly hvdcLinks: readonly Part[]; readonly boundaryBuses: readonly { readonly id: string; readonly location: readonly number[] }[] }

/** What the data of the routes asks for, wherever they are drawn. */
export const CREDIT = 'Lines of the grid: © OpenStreetMap contributors (ODbL)'

/** What stands between two places or stands for no line has no way: its two ends are all there is. */
const hasWay = ({ id }: Part): boolean => !id.startsWith('branch:transformer') && !id.endsWith('-equivalent')
export const routesIn = (files: readonly RoutesFile[]): Routes => new Map(files.flatMap(({ branches, hvdcLinks }) => ([['lines', branches], ['links', hvdcLinks]] as const)
  .flatMap(([group, parts]) => parts.filter(hasWay).map(({ id, path }) => [`${group}/${nameOf(id)}`, path as readonly Point[]] as const))))

let read: Promise<Routes> | undefined
/** Read once for the page. What could not be read is asked for again by the next picture. */
export const readRoutes = (): Promise<Routes> => (read ??= Promise.all([
  import('../../plugins/electric-grid/models/norway-transmission.geometry.json'), import('../../plugins/electric-grid/models/halden-four-unit.geometry.json'),
]).then(files => routesIn(files.map(file => file.default as unknown as RoutesFile))).catch((fault: unknown) => { read = undefined; throw fault }))

/** How far two places lie apart, in metres, as near as a drawing needs it. */
export const apart = ([lon, lat]: Point, to: LonLat): number => Math.hypot((lon - to.lon) * Math.cos(((lat + to.lat) * Math.PI) / 360), lat - to.lat) * 111_200
/** A route that does not begin where its component does is of another grid with the same names. */
const BEGINS = 1000
/** Nearer than this it ends where it should. */
export const ENDS = 100
/** The way of one line, from its first end to its last. Undefined: none is known, and it is drawn straight. Where the route ends before the line does, as at a
 *  border, the rest is straight, and its component says so. */
export const wayOf = (routes: Routes | undefined, { name }: Pick<Shown, 'name'>, first: LonLat, last: LonLat): readonly Point[] | undefined => {
  const way = routes?.get(name.split('/').slice(-2).join('/')), begins = way?.[0], ends = way?.at(-1)
  if (way === undefined || begins === undefined || ends === undefined || apart(begins, first) > BEGINS) return undefined
  return apart(ends, last) > ENDS ? [...way, [last.lon, last.lat]] : way
}
