// The quarry as the laws run it (@leitbild/workplace): one wheel loader and one tipper truck in one ground. The laws' own opening
// (`openPlace`) begins a place and cannot go on with one that was kept, so this file opens it the same way, piece for piece, and
// takes back what was kept; test/place.test.ts holds the two openings equal, step for step. Nothing here moves a machine or a stone:
// that is the laws'. One thing the laws do not know is put to them from here: that a machine is in the stone's way (outline.ts). This
// file says where the place lies on the earth, what all of its stone weighs, and what there is to keep.
import { deflateRawSync, inflateRawSync } from 'node:zlib'
import type { Data } from '@leitbild/scenario'
import type { Earth, Scene } from '@shared/components'
import {
  anchorAt, type Body, type BodyState, fromGrid, type GroundFile, hauling, type Layout, loading, lonLat, mercator, national, type Place,
  sheet, type Stand, STEPS, toGrid, type Values, type YardState,
} from '@leitbild/workplace'
import { along, outlines } from './outline.ts'

/** A place as the design site's tool writes it (apps/synergon/tools/place-for-engine.ts): its scene, its ground with the hard floor,
 *  and the values each machine's laws are run with, by its component. */
export type PlaceFile = { readonly scene: Scene; readonly ground: GroundFile; readonly values: Readonly<Record<string, Values>> }
const RAD = Math.PI / 180, LOADER = 'wheel-loader', TRUCK = 'tipper-truck'
/** What lands so near the heap has come to the heap, m: as the laws' opening has it. */
const FOOT = 2

/** Where the two stand when the place begins, in its own metres: the loader, and the middle of the truck's body. */
export type Stands = { readonly loader: Stand; readonly truck: Stand }
/** Where the scene itself puts them. */
export const standsOf = (scene: Scene): Stands => {
  const of = (is: string): Stand => {
    const all = Object.values(scene.parts).filter(part => part.is === is)
    if (all.length !== 1) throw new Error(`${scene.id}: one ${is} is needed, there are ${all.length}`)
    const { pos, turn = 0 } = all[0]!.at as { pos: [number, number, number]; turn?: number }
    return { x: pos[0], y: pos[1], yaw: turn * RAD }
  }
  return { loader: of(LOADER), truck: of(TRUCK) }
}

/** All that decides how the place goes on, as the laws hold it. `runs`, `held`: what the truck's body found when its stone last slid,
 *  which the truck reads at its next step and its own record leaves out. */
type Kept = {
  readonly steps: number; readonly loader: loading.State; readonly yard: YardState; readonly truck: hauling.State
  readonly body: BodyState & { readonly runs: number; readonly held: boolean }
}
/** Stone, t: in the heap, on the ground beside it, on its way down, in the bucket and in the truck's body. */
export type Stone = { readonly heap: number; readonly ground: number; readonly air: number; readonly bucket: number; readonly body: number }

export type Quarry = ReturnType<typeof openQuarry>
/** Opens the place as it begins, with the two where `stands` says; and where it was `kept`, sets it to that: then it goes on exactly
 *  as it would have. */
export const openQuarry = (file: PlaceFile, stands: Stands, kept?: Data) => {
  const { scene, ground } = file, earth = scene.place as Earth, values = (is: string): Values => {
    const found = file.values[is]
    if (found === undefined) throw new Error(`${scene.id}: the place's file has no values for a ${is}`)
    return found
  }
  // From here to `truck`: the laws' own opening (laws/packages/place/scene.ts), line for line.
  const l = stands.loader, t = stands.truck, body = values(TRUCK) as Readonly<Record<'long' | 'wide' | 'floor' | 'side' | 'ahead', number>>
  const hard = sheet(ground.hard), loose = sheet(ground.loose), [X, Y] = ground.dig.corner, side = ground.dig.side
  const lies = (x: number, y: number): number => (x >= X && y >= Y && x <= X + side && y <= Y + side ? loose(x, y) ?? 0 : 0)
  const floor = (x: number, y: number): number => {
    const { corner: [a, b], long, heights } = ground.hard
    return hard(Math.max(a, Math.min(a + long - 1, x)), Math.max(b, Math.min(b + heights.length / long - 1, y)))!
  }
  const layout: Layout = {
    corner: ground.dig.corner, floor, loose: lies, heaped: (x, y) => [[0, 0], [FOOT, 0], [-FOOT, 0], [0, FOOT], [0, -FOOT]].some(([a, b]) => lies(x + a!, y + b!) > 0.05),
    lorry: { x: t.x, y: t.y, yaw: t.yaw }, starts: { here: { x: l.x, y: l.y, yaw: l.yaw, as: 'low' } },
    things: ground.walls.map((w, k) => ({ id: `wall ${k}`, is: 'wall', at: { x: w.x, y: w.y, z: 0, yaw: w.turn * RAD, pitch: 0, roll: 0 }, boxes: [{ at: [0, 0, (w.from + w.to) / 2], size: [w.long, w.wide, w.to - w.from] }] })),
  }
  const { v, yard, state } = loading.open({ ...values(LOADER), bodyLong: body.long, bodyWide: body.wide, bodyFloor: body.floor, bodySide: body.floor + body.side }, 'here', undefined, () => layout)
  const loader = loading.machine(loading.given(v as unknown as Values), yard, state, () => {})
  // the truck's own origin lies behind the middle of its body
  const off = body.ahead - body.long / 2, truck = hauling.join(values(TRUCK), yard, { x: t.x - off * Math.cos(t.yaw), y: t.y - off * Math.sin(t.yaw), yaw: t.yaw }, () => loader.boxes!())
  // What stands in the stone's way: the hull of the loader without its boom and its bucket, which dig, as its values have it; and the truck's
  // cab and frame, without its body, which tips, as the laws make them where the place's file puts it, before anything kept is laid back.
  const truckHull = truck.run.boxes!().slice(0, 2).flatMap(({ x, y, a, b, lo, hi }) => { const middle = (x - truck.state.x) * Math.cos(truck.state.yaw) + (y - truck.state.y) * Math.sin(truck.state.yaw); return [middle - a, middle + a, b, lo, hi] })
  const { long, cell, floor: under } = yard.ground
  /** The ground's heights as they differ from how the place began, and back: most of it lies as it lay, and so what is kept is short. */
  const began = yard.ground.heights.slice()
  const above = (row: Int32Array): Int32Array => row.map((height, i) => height - began[i]!), onFloor = (row: Int32Array): Int32Array => row.map((differs, i) => differs + began[i]!)
  let steps = 0, poured = 0
  if (kept !== undefined) {
    // Each record of the laws is set to what was kept, where it is; the yard is then told where the truck stands now. `follow` is what
    // the yard does itself at the end of each of its steps, with what the truck says of itself.
    const was = fromData(kept) as Kept, { ground: lay, load: lorry, ...rest } = was.yard, { load, runs, held, ...more } = was.body
    Object.assign(state, was.loader, { before: was.loader.before && onFloor(was.loader.before) })
    Object.assign(yard.ground.state, lay, { heights: onFloor(lay.heights) }); Object.assign(yard.state.load, lorry); Object.assign(yard.state, rest)
    Object.assign(truck.state, was.truck); Object.assign(truck.body.load.state, load); Object.assign(truck.body.state, more); truck.body.runs = runs; truck.body.held = held
    ;(yard as unknown as { follow(): void }).follow()
    steps = was.steps
  }

  // A machine moves over the ground in small steps: to a twentieth of a metre, half a square, and to a two-hundredth of a radian,
  // some 3 cm at its far end. In between its outline stays as it is, and so it follows from where the machine stands and from nothing else.
  const place = (metres: number): number => Math.round(metres * 20) / 20, turned = (angle: number): number => Math.round(angle * 200) / 200
  const inTheWay = outlines(yard.ground, layout.corner, [
    // The loader is taken as it stands level: on its tyres it trembles without end, by less than a square, and would never stand still.
    { pose: () => [place(state.x), place(state.y), turned(state.yaw), turned(state.bend)], boxes: ([x, y, yaw, bend]) => [...along(v.hullRear as readonly number[], x!, y!, yaw!), ...along(v.hullFront as readonly number[], x!, y!, yaw! + bend!)] },
    { pose: () => [place(truck.state.x), place(truck.state.y), turned(truck.state.yaw)], boxes: ([x, y, yaw]) => along(truckHull, x!, y!, yaw!) },
  ])
  const slide = yard.ground.slide.bind(yard.ground)
  yard.ground.slide = () => inTheWay.around(slide)
  /** Stone that comes down in this step on a machine, and not in the truck's body, comes down beside it. */
  const offMachines = (): void => {
    for (const parcel of yard.state.air) {
      if (parcel.due > yard.state.slides + 1 || truck.body.under({ ...truck.run.place!(), tip: truck.state.tip }, parcel.x, parcel.y) !== undefined) continue
      const beside = inTheWay.beside(parcel.x, parcel.y)
      if (beside !== undefined) [parcel.x, parcel.y] = beside
    }
  }

  const anchor = anchorAt(earth.lon, earth.lat), tonne = yard.ground.volume * v.density / 1000
  /** Which squares of the ground are the heap's: stone that lies there is in the heap, as the laws count what is poured. */
  const heaps = new Uint8Array(under.length)
  for (let i = 0; i < heaps.length; i++) heaps[i] = layout.heaped(X + (i % long + 0.5) * cell, Y + (Math.floor(i / long) + 0.5) * cell) ? 1 : 0
  let counted = -1, heap = 0, beside = 0

  return {
    earth, yard, layout,
    /** The ground's heights as the place's file lays them, in the ground's own units: how it began. */
    began: began as Readonly<Int32Array>,
    /** What one unit of the ground weighs, t. */
    tonne,
    loader: { run: loader, state, controls: loading.controls, settings: loading.simulation.settings },
    truck: { run: truck.run, state: truck.state, body: truck.body as Body, controls: hauling.controls, settings: hauling.simulation.settings },
    get steps(): number { return steps },
    /** On by a sixtieth of a second: each machine, always in this order, and then the ground, once, with the machines in its way. */
    step(): void { const held = state.bucket; loader.go(1 / STEPS); if (state.bucket < held) poured += held - state.bucket; truck.run.go(1 / STEPS); inTheWay.moved(); offMachines(); yard.step(); steps++ },
    /** Stone that has left over an edge since the place was opened, t: out of the bucket over its lip, and out of the truck's body over its
     *  tail, its sides or a shut tailgate. The bucket's is counted here, step by step, as what it holds less; the body's the laws count. */
    left: (): { readonly bucket: number; readonly body: number } => ({ bucket: poured * tonne, body: (truck.body.state.tipped + truck.body.state.spilt) * tonne }),
    /** What the bucket holds, and the truck's body up to its sides, of this stone, t. */
    holds: { bucket: (v as unknown as { bucket: number }).bucket * v.density / 1000, body: body.long * body.wide * body.side * v.density / 1000 },
    /** All of the stone there is, t. Not one unit of it is ever lost: the five add up to what the place began with. */
    stone(): Stone {
      const { heights, changed } = yard.ground
      if (changed !== counted) { counted = changed; heap = 0; beside = 0; for (let i = 0; i < heights.length; i++) { const lies = heights[i]! - under[i]!; if (heaps[i]) heap += lies; else beside += lies } }
      return { heap: heap * tonne, ground: beside * tonne, air: yard.state.air.reduce((sum, parcel) => sum + parcel.units, 0) * tonne, bucket: state.bucket * tonne, body: truck.body.load.total() * tonne }
    },
    /** Lays so many tonnes into the truck's body, at rest, before anything has moved: as the laws begin a truck that is loaded. */
    fills(load: number): void { truck.body.fill(Math.round(load / tonne)) },
    /** How much loose stone lies at a point of the place, m. */
    loose: (x: number, y: number): number => yard.loose(x, y),
    /** A point of the place on the earth: `turn` in degrees counter-clockwise from north, `up` in metres above the ground there as it lies now,
     *  loose stone and all: what stands on the ground tells 0, on the floor and on a heap alike. */
    onEarth({ x, y, z, yaw }: Pick<Place, 'x' | 'y' | 'z' | 'yaw'>): { lon: number; lat: number; up: number; turn: number } {
      const [lon, lat] = lonLat(...mercator(...toGrid(anchor, x, y)))
      return { lon: +lon.toFixed(9), lat: +lat.toFixed(9), up: +(z - yard.high(x, y)).toFixed(3) + 0, turn: +((((yaw / RAD - 90) % 360) + 360) % 360).toFixed(3) % 360 }
    },
    /** All that decides how it goes on, as data. */
    keep: (): Data => asData({
      steps, loader: { ...state, before: state.before && above(state.before) }, truck: truck.state, body: { ...truck.body.state, runs: truck.body.runs, held: truck.body.held },
      yard: { ...yard.state, ground: { ...yard.ground.state, heights: above(yard.ground.heights) } },
    } satisfies Kept),
  }
}
/** A point of the earth in the place's own metres, looking the way `turn` says. */
export const inPlace = (earth: Earth, at: { readonly lon: number; readonly lat: number; readonly turn?: number }): Stand => {
  const [x, y] = fromGrid(anchorAt(earth.lon, earth.lat), ...national(at.lon, at.lat))
  return { x, y, yaw: ((at.turn ?? 0) + 90) * RAD }
}

// What is kept goes into a variable, which is data: numbers, texts, lists. A record of the laws holds long rows of whole numbers as well,
// a number that is not one (a speed of -0, which a list of data would give back as 0), and nothing where something is left out.
const ROWS = { i32: Int32Array, u8: Uint8Array } as const
const bytes = (row: Int32Array | Uint8Array): string => deflateRawSync(new Uint8Array(row.buffer, row.byteOffset, row.byteLength)).toString('base64')
/** A record of the laws as data. */
const asData = (x: unknown): Data => {
  if (x instanceof Int32Array) return { '~': 'i32', is: bytes(x) }
  if (x instanceof Uint8Array) return { '~': 'u8', is: bytes(x) }
  if (typeof x === 'number') return Object.is(x, -0) || !Number.isFinite(x) ? { '~': Object.is(x, -0) ? '-0' : String(x) } : x
  if (Array.isArray(x)) return Array.from(x, asData)
  if (typeof x === 'object' && x !== null) return Object.fromEntries(Object.entries(x).flatMap(([name, value]) => (value === undefined ? [] : [[name, asData(value)]])))
  return (x ?? null) as Data
}
/** And back, exactly. */
const fromData = (x: Data): unknown => {
  if (Array.isArray(x)) return x.map(fromData)
  if (typeof x !== 'object' || x === null) return x
  const kind = (x as { '~'?: string })['~']
  if (kind === undefined) return Object.fromEntries(Object.entries(x).map(([name, value]) => [name, fromData(value as Data)]))
  if (kind === 'i32' || kind === 'u8') {
    const raw = inflateRawSync(Buffer.from((x as unknown as { is: string }).is, 'base64'))
    return new ROWS[kind](raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength))
  }
  return kind === '-0' ? -0 : Number(kind)
}
