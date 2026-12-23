// The scene's own vehicles as the traffic meets them. Another plugin moves them, on its own line of the road and heard of about once a
// second; between two words they go on along their way at the speed they had, so that nobody brakes for a jump.
import { toUtm, type Box, type XY } from '@leitbild/street'
import { ZONE } from '@leitbild/street/map'
import type { OperationalObject } from '../../core/model/index.ts'

/** s: how long one is thought on along its way after it was last heard of. */
const ON = 3
/** m: how much of its way ahead the engine is told. */
const TOLD = 120
/** m: how long a scene's vehicle is taken to be; the common ones are 5 to 8. */
const LONG = 6

interface Heard { readonly at: XY; readonly speed: number; readonly blue: boolean; readonly atMs: number; readonly way: ReadonlyArray<XY>; readonly next: number; readonly yaw: number }

export interface Units {
  readonly hear: (object: OperationalObject, atMs: number) => void
  readonly forget: (id: string) => void
  readonly boxes: (atMs: number) => Box[]
}

export const createUnits = (area: { readonly at: XY; readonly radius: number }): Units => {
  const heard = new Map<string, Heard>(), ways = new Map<string, { readonly key: string; readonly way: ReadonlyArray<XY> }>(), flown = new Set<string>()
  const wayOf = (id: string, line: ReadonlyArray<ReadonlyArray<number>>): ReadonlyArray<XY> => {
    const key = `${line.length} ${line[0]} ${line.at(-1)}`, had = ways.get(id)
    if (had?.key === key) return had.way
    const way = line.map(([lon, lat]) => toUtm(lon!, lat!, ZONE)); ways.set(id, { key, way }); return way
  }
  return {
    hear: (object, atMs) => {
      const { position, route } = object.spatial, id = object.id, planned = route?.planned?.coordinates
      if (object.kind !== 'mobile_entity' || object.lifecycle !== 'active' || position === undefined) { heard.delete(id); return }
      // One whose way is a single straight line flies, and still does not stand on the road when it has landed.
      if (planned !== undefined) { if (planned.length > 2) flown.delete(id); else flown.add(id) }
      if (flown.has(id)) { heard.delete(id); return }
      const at = toUtm(position.point.coordinates[0]!, position.point.coordinates[1]!, ZONE), was = heard.get(id), speed = position.speedMps ?? 0
      if (Math.hypot(at[0] - area.at[0], at[1] - area.at[1]) > area.radius + 200) { heard.delete(id); return }
      const way = planned === undefined || route?.progress === undefined ? [] : wayOf(id, planned), next = way.length === 0 ? 0 : Math.min(way.length - 1, route!.progress!.segmentIndex)
      const towards = way.slice(next).find(point => Math.hypot(point[0] - at[0], point[1] - at[1]) > 1), moved = was === undefined ? 0 : Math.hypot(at[0] - was.at[0], at[1] - was.at[1])
      const yaw = towards !== undefined ? Math.atan2(towards[1] - at[1], towards[0] - at[0]) : was !== undefined && moved > 1 ? Math.atan2(at[1] - was.at[1], at[0] - was.at[0]) : was?.yaw ?? 0
      // On its way to a call it drives with blue lights; back from one, or standing, it is a vehicle like any other.
      heard.set(id, { at, speed, blue: object.tasking?.currentTaskId !== undefined && speed > 1, atMs, way, next, yaw })
    },
    forget: id => { heard.delete(id); ways.delete(id); flown.delete(id) },
    boxes: atMs => [...heard.values()].map(({ at: [x, y], speed, blue, atMs: since, way, next, yaw }): Box => {
      let left = speed * Math.max(0, Math.min(ON, (atMs - since) / 1_000)), east = x, north = y, facing = yaw, k = next
      for (; left > 0 && k < way.length; k++) {
        const [tx, ty] = way[k]!, d = Math.hypot(tx - east, ty - north)
        if (d > 0.1) facing = Math.atan2(ty - north, tx - east)
        if (d > left) { east += (tx - east) * left / d; north += (ty - north) * left / d; left = 0; break }
        east = tx; north = ty; left -= d
      }
      const ahead: XY[] = [[east, north]]
      for (let far = 0; k < way.length && far < TOLD; k++) { const p = ahead.at(-1)!, q = way[k]!; far += Math.hypot(q[0] - p[0], q[1] - p[1]); ahead.push(q) }
      return { at: { east, north, yaw: facing }, long: LONG, speed, road: { ...(blue ? { blue: true } : {}), ...(ahead.length > 1 ? { way: ahead } : {}) } }
    }),
  }
}
