// Stone that a machine of a session holds, and stone that falls from it. The session says two numbers of the machine, by the names its "3d" visual
// shows them under: `full`, from 0 to 1, and `falls`, kg a second that leave it over an edge. It says no stone: what is drawn here is this page's own
// heap and its own fall, made from the two numbers and from what the body's card of the library says of its bucket or its tipping body. How the stone
// really lies in the machine the engine knows and does not tell; where it lies on the ground it does tell, and ./ground.ts draws that. In a tipping
// body that is tipped past the slope the card says the stone holds, the page's heap runs to the tail and the front of the floor goes bare.
import * as THREE from "three"; import { Heap } from "../../../shared/ground.ts"; import { Falling } from "../../../packages/place/chips.ts"; import type { Lying } from "../../../packages/place/link.ts"; import { Crushed, Stone } from "../stone.ts"; import type { Vehicle } from "../vehicle.ts";

/** What a card says a simulation of the body runs with. */ export type Values = Readonly<Record<string, unknown>>;
/** m a square of the stone in a tipping body; the part of an edge's width that stone runs over; rad: tipped further than this, a body lets its stone out over its tail. */
const CELL = .1, RUNS = .45, TIPPED = .1;
/** How much higher than a level load of the sides' height the page's heap may lie in a tipping body: as high as its middle lies when the body is full. */
const HEAPED = 1.25;
/** The parts of the library's bodies that hold stone: a loader's bucket and a truck's tipping body, as their cards' joints name them. */
const BUCKET = "C_bucket", BODY = "C_tipper_body";
const number = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x), numbers = (x: unknown): x is number[] => Array.isArray(x) && x.length > 1 && x.every(number);

/** A field of stone in a part of the body, and the edges it can run over: each two points, in the part's own metres (x ahead, y to the left, z up). */
interface Holds { node: THREE.Object3D; lying: Lying; stone: Stone; /** Lays so much of it, 0 to 1, as the part stands now. Whether anything changed. */ lay(full: number): boolean; /** The edge the stone runs over now. */ edge(): readonly [THREE.Vector3, THREE.Vector3] }

let stuff: THREE.Material | undefined;
/** The loose stone of the page's places, with no place around it: its outline and road are for the floor of one, which is not drawn here. */
const loose = () => stuff ??= new Crushed({ outline: [[0, 0], [1, 0], [1, 1], [0, 1]], road: { line: [[0, 0], [1, 0]], half: 1 } } as unknown as ConstructorParameters<typeof Crushed>[0]).loose();
const fieldOn = (node: THREE.Object3D, id: string, long: number, wide: number, cell: number, step: number, heights: Int32Array, at: { x: number; y: number; z: number }): Pick<Holds, "node" | "lying" | "stone"> => {
  const lying: Lying = { head: { id, long, wide, cell, step, at: { ...at, yaw: 0, pitch: 0, roll: 0 } }, heights, floor: new Int32Array(long * wide), fresh: new Set() }, stone = new Stone(lying, true, loose());
  // the stone's own frame has its heights upwards: turned so that they are the part's z
  stone.root.position.set(at.x, at.y, at.z); stone.root.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2); node.add(stone.root); return { node, lying, stone };
};
const all = (lying: Lying) => { for (let i = 0; i < lying.heights.length; i++) lying.fresh.add(i); };
/** How far a part's own x points up, rad: a bucket rolled back, a body tipped. */
const raised = (node: THREE.Object3D, sign = 1) => { node.updateWorldMatrix(true, false); return Math.asin(Math.max(-1, Math.min(1, sign * new THREE.Vector3(1, 0, 0).transformDirection(node.matrixWorld).y))); };

/** A bucket: the stone lies in it as steep as it can at the bucket's tilt, as on the loader's own page (shared/ground.ts Heap), so much as `full` of what it holds. */
function bucket(node: THREE.Object3D, v: Values): Holds | undefined {
  const { sectionX: xs, sectionZ: zs, wide, repose, bucket: holds } = v; if (!numbers(xs) || !numbers(zs) || xs.length !== zs.length || !number(wide) || !number(repose) || !number(holds)) return undefined;
  const outline = xs.map((x, i) => [x, zs[i]!] as const), heap = new Heap(outline, wide, repose), first = heap.lie(0, 0), f = first.field, on = fieldOn(node, "bucket-load", f.long, f.wide, f.cell, f.step, f.heights, first.at); let seen = -1;
  const lip = outline[0]!, back = outline.at(-1)!, side = wide * RUNS, ends = (p: readonly [number, number]) => [new THREE.Vector3(p[0], side, p[1]), new THREE.Vector3(p[0], -side, p[1])] as const;
  return { ...on, lay: (full) => { const { field } = heap.lie(raised(node), full * holds); if (field.changed === seen) return false; seen = field.changed; all(on.lying); return on.stone.show(); },
    // over its lip; over its back where that is the lower of the two
    edge: () => { node.updateWorldMatrix(true, false); const [a, b] = [lip, back].map((p) => new THREE.Vector3(p[0], 0, p[1]).applyMatrix4(node.matrixWorld).y); return ends(a! <= b! ? lip : back); } };
}
/** Lays a low heap into a field of `n` by `m` squares: a quarter higher than `level` in the middle and half as high in the corners, on the whole as
 *  much as a level load of that height. */
export const heapedIn = (heights: Int32Array, n: number, m: number, level: number) => { for (let y = 0; y < m; y++) for (let x = 0; x < n; x++) { const a = (x + .5) / n * 2 - 1, b = (y + .5) / m * 2 - 1; heights[y * n + x] = Math.round(level * (1.25 - .375 * (a * a + b * b))); } };
/** Lays the same heap as it lies in a body that is tipped: from the tail (the first square of a row) towards the front the stone holds at most `climbs`
 *  higher from one square to the next, which is less than nothing once the body is tipped past the slope the stone holds. What lies steeper runs
 *  towards the tail, square by square, and none of it sideways; then it lies against the tail and the front of the floor is bare. None is higher than
 *  `most`: what would be is on its way out and is not laid. Where nothing runs it is `heapedIn`'s heap to the unit. */
export const slidIn = (heights: Int32Array, n: number, m: number, level: number, climbs: number, most: number) => {
  heapedIn(heights, n, m, level); const row = new Float64Array(n);
  for (let y = 0; y < m; y++) {
    let runs = false; for (let x = 0; x < n; x++) { const h = row[x] = heights[y * n + x]!; if (h > most || x > 0 && h - row[x - 1]! > climbs) runs = true; } if (!runs) continue;
    // from the front to the tail, again and again, until none lies steeper than it holds by more than a unit
    for (let again = 0, over = Infinity; again < 4000 && over > 1; again++) { over = 0; for (let x = n - 1; x > 0; x--) { const goes = Math.min(row[x]!, (row[x]! - row[x - 1]! - climbs) / 2); if (goes > 0) { row[x] -= goes; row[x - 1] += goes; if (goes > over) over = goes; } } }
    for (let x = 0; x < n; x++) heights[y * n + x] = Math.round(Math.min(most, row[x]!));
  }
};
/** How far tipped the stone in a body lies: as far as the body has been tipped at the most since stone last came into it, for what has run to the
 *  tail does not run back to the front when the body comes down. Stone that comes in (the body holds more than before), and an empty body, begin anew. */
export const slidAt = (slid: number, tip: number, level: number, was: number) => level > was || level === 0 ? tip : Math.max(slid, tip);
/** A tipping body: the stone lies in it as a low heap of this page's own, highest in the middle, that holds `full` of the body up to its sides, and
 *  runs to the tail as the body tips past the slope the stone holds (`slidIn`), and stays there when the body comes down (`slidAt`). Where its box is on the part that tips stands on the card: as long,
 *  wide and high at the sides, its front so far ahead, its floor so high, its hinge so far behind and up; and the slope the stone holds, in degrees. */
function body(node: THREE.Object3D, v: Values): Holds | undefined {
  const { long, wide, side, ahead, floor, hingeX, hingeZ, repose } = v; if (!number(long) || !number(wide) || !number(side) || !number(ahead) || !number(floor) || !number(hingeX) || !number(hingeZ) || !number(repose)) return undefined;
  const n = Math.round(long / CELL), m = Math.round(wide / CELL), step = 1e-5, heights = new Int32Array(n * m), x0 = ahead - long + hingeX, y0 = -m * CELL / 2, z0 = floor - hingeZ, on = fieldOn(node, "body-load", n, m, CELL, step, heights, { x: x0, y: y0, z: z0 }); let seen = "", slid = 0, was = 0;
  const holds = Math.tan(repose * Math.PI / 180), most = HEAPED * side / step;
  const half = wide * RUNS, tail = [new THREE.Vector3(x0, half, z0), new THREE.Vector3(x0, -half, z0)] as const, rim = (y: number) => [new THREE.Vector3(x0 + long * .2, y, z0 + side), new THREE.Vector3(x0 + long * .8, y, z0 + side)] as const;
  return { ...on, lay: (full) => {
      // to a hundredth of a radian of its tilt: the heap is laid anew some fifty times while a body rises
      const level = Math.round(Math.max(0, Math.min(1, full)) * side / step), tip = slid = slidAt(slid, Math.round(Math.max(0, raised(node)) * 100) / 100, level, was), now = `${level} ${tip}`; was = level; if (now === seen) return false; seen = now;
      slidIn(heights, n, m, level, (holds - Math.tan(tip)) * CELL / step, most); all(on.lying); return on.stone.show();
    },
    // tipped, over its tail; else over the side that is the lower
    edge: () => { if (raised(node) > TIPPED) return tail; const left = rim(wide / 2), right = rim(-wide / 2); return left[0].clone().applyMatrix4(node.matrixWorld).y <= right[0].clone().applyMatrix4(node.matrixWorld).y ? left : right; } };
}

export class Carried {
  private readonly falling = new Falling(); private was = 0;
  private constructor(private readonly holds: Holds, into: THREE.Object3D) { into.add(this.falling.mesh); }
  /** For a body of the library whose card says a bucket or a tipping body, and whose model has that part; nothing for any other. `into`: the scene, or what lies in it unturned. */
  static of(v: Vehicle, values: Values | undefined, into: THREE.Object3D): Carried | undefined {
    if (!values) return undefined; const scoop = v.part(BUCKET)[0], tips = v.part(BODY)[0], holds = scoop ? bucket(scoop, values) : tips ? body(tips, values) : undefined; return holds && new Carried(holds, into);
  }
  /** For whoever measures: how many squares of it hold stone in the picture. */
  get squares() { const { heights } = this.holds.lying; let n = 0; for (let i = 0; i < heights.length; i++) if (heights[i]! > 1500) n++; return n; }
  /** One picture: so full, and so many kg a second on their way down to `floor`, which says how high the ground is at a point of the scene. Whether anything moved. */
  show(full: number, falls: number, seconds: number, floor: (x: number, z: number) => number | undefined): boolean {
    let moved = this.holds.lay(Number.isFinite(full) ? full : 0); const rate = Number.isFinite(falls) && falls > 0 ? falls : 0;
    if (rate > 0) {
      const { node } = this.holds; node.updateWorldMatrix(true, false); const [a, b] = this.holds.edge().map((p) => p.clone().applyMatrix4(node.matrixWorld)), down = floor((a!.x + b!.x) / 2, (a!.z + b!.z) / 2);
      // the falling stone's own frame has its heights third, and the scene's z the other way round
      this.falling.follow(down === undefined ? [] : [{ from: [a!.x, -a!.z, a!.y], to: [b!.x, -b!.z, b!.y], floor: down, rate }], seconds);
    } else this.falling.follow([], seconds);
    if (rate > 0 || this.was > 0 || this.falling.mesh.count > 0) moved = true; this.was = rate; return moved;
  }
  gone() { this.holds.stone.gone(); this.falling.mesh.removeFromParent(); this.falling.dispose(); }
}
