// The loose stone on a session's ground, as its engine tells it. A component whose "3d" visual names a file with its checksum, and no body, is a
// ground: the page asks its own site for the file of that checksum and lays the ground out as the file has it, with the design site's own law of loose
// ground, so that it begins to the unit as the engine's began. A component whose visual follows `heights` is a part of that ground where stone lies
// otherwise since: from the part's place on, row by row to where its `turn` points, the depth of loose stone over the hard floor in metres. Laid over
// the file's ground, the parts are the ground as it lies now, for everybody who looks alike. Nothing is decided here; the stone is drawn as the page
// draws the stone of a place that is worked in (../stone.ts), and what stands on it stands on its top (`onStone`).
import * as THREE from "three"; import { anchorAt, fromGrid, wayToGrid, type Anchor } from "../../../packages/ground/anchor.ts";
import { read, type GroundFile } from "../../../packages/place/ground.ts"; import type { Lying } from "../../../packages/place/link.ts"; import { Ground } from "../../../shared/ground.ts"; import { CELL, SIDE } from "../../../simulations/wheel-loading/yard.ts";
import { Crushed, Stone } from "../stone.ts"; import type { World } from "../world.ts"; import type { Data, Held, Visuals } from "./line.ts"; import { placeOf, type Place } from "./place.ts";

/** A place's file as its engine reads it (packages/place/for-engine.ts), as far as the page reads it. */
export interface PlaceFile { scene: { place?: { lon: number; lat: number; up?: number } }; ground: GroundFile }
/** The ground of a place as its file lays it, in the law's own squares and units, its corner where the ground that can be dug begins. The same steps as
 *  the laws take when they open a place (packages/place/scene.ts): loose stone only inside the square that can be dug, and the hard floor held at the
 *  edge of its sheet beyond it. */
export function laidOut({ ground }: PlaceFile): Lying {
  const hard = read(ground.hard), loose = read(ground.loose), [X, Y] = ground.dig.corner, side = ground.dig.side;
  const lies = (x: number, y: number) => x >= X && y >= Y && x <= X + side && y <= Y + side ? loose(x, y) ?? 0 : 0;
  const floor = (x: number, y: number) => { const { corner: [a, b], long, heights } = ground.hard; return hard(Math.max(a, Math.min(a + long - 1, x)), Math.max(b, Math.min(b + heights.length / long - 1, y)))!; };
  // how steep it comes to rest is the engine's to know: nothing slides here
  const g = new Ground(SIDE, SIDE, CELL, 35, 0, undefined, (x, y) => floor(X + x, Y + y)).lay((x, y) => lies(X + x, Y + y));
  return { head: { id: "ground", long: SIDE, wide: SIDE, cell: CELL, step: g.step, at: { x: X, y: Y, z: 0, yaw: 0, pitch: 0, roll: 0 } }, heights: g.heights, floor: g.floor, fresh: new Set() };
}
/** A part laid over the ground: `depths` of loose stone in m, row by row from the square in `column` and `row`, as many squares a row as there are rows.
 *  Whether it lies on the ground at all: one that does not changes nothing. */
export function layPart(lying: Lying, column: number, row: number, depths: readonly Data[]): boolean {
  const { head: { long, wide, step }, heights, floor, fresh } = lying, across = Math.round(Math.sqrt(depths.length)), per = Math.round(1 / step);
  if (across * across !== depths.length || column < 0 || row < 0 || column + across > long || row + across > wide || depths.some((deep) => typeof deep !== "number")) return false;
  for (let k = 0; k < depths.length; k++) { const i = (row + Math.floor(k / across)) * long + column + k % across, h = floor[i]! + Math.round(depths[k] as number * per); if (heights[i] !== h) { heights[i] = h; fresh.add(i); } }
  return true;
}
/** The ground at a place with the loose stone that lies on it there, m above the sea: what stands on a ground stands on its top. */
export function onStone(world: World, { east, north }: Pick<Place, "east" | "north">, ground: number | undefined): number | undefined {
  if (ground === undefined) return undefined; const stone = world.lies?.(...world.country.into(east, north)); return stone === undefined ? ground : Math.max(ground, stone);
}
/** Where this site keeps the file of a checksum; nothing for a checksum that is no SHA-256. */
export const fileOf = (checksum: string): string | undefined => { const hex = /^sha256:([0-9a-f]{64})$/.exec(checksum)?.[1]; return hex && `session-grounds/${hex}.json`; };

const NOT_HERE = "The ground of this session is of a file this page does not have: its loose stone is not drawn.", OFF = "A part of this session's ground does not lie on the squares of the ground this page has: it is not drawn.";
interface Field { lying: Lying; stone: Stone; stuff: THREE.Material; anchor: Anchor; up: number; swing: number }

export class Laid {
  private readonly root = new THREE.Group(); private field?: Field; /** The checksum that is asked for now, and those this site has no ground of. */ private asked?: string; private readonly none = new Set<string>(); private missed = false; private last?: ReadonlyMap<string, Held>; private readonly told = new Map<string, Data>(); private world?: World; private before?: World["lies"]; private mine?: World["lies"];
  /** What the page could not draw of it, in a sentence; said once by whoever shows notes. */ note = "";
  /** For whoever measures: whether the ground is laid out, how many parts were laid over it, and how many of its squares hold loose stone. */
  get figures() { const l = this.field?.lying; let squares = 0; if (l) for (let i = 0; i < l.heights.length; i++) if (l.heights[i]! > l.floor[i]!) squares++; return { laid: !!l, parts: this.told.size, squares }; }
  /** What a look holds now. `visuals`: those of a definition, once they have come; nothing while they are still asked for, and null where it has none. */
  hear(world: World, held: ReadonlyMap<string, Held> | undefined, visuals: (of: string) => Visuals | null | undefined) {
    if (!held || held === this.last) return; this.world = world; let waits = false, parts = false;
    for (const c of held.values()) {
      if (c.of === undefined) continue; const all = visuals(c.of); if (all === undefined) { waits = true; continue; } const v = all?.["3d"]; if (!v) continue;
      // a visual may name a file that is no ground: one this site has none of is left, and the next is asked for
      if (!this.field && this.asked === undefined && typeof v.file === "string" && typeof v.checksum === "string" && v.body === undefined && !this.none.has(v.checksum)) this.ask(v.checksum);
      const follows = (v.shows as { readonly [name: string]: Data } | undefined)?.heights; if (typeof follows !== "string") continue; if (this.field) this.part(c, follows); else { parts = true; if (this.asked !== undefined) waits = true; }
    }
    // parts are told and no ground they could lie on: said once
    if (parts && !this.field && this.asked === undefined && this.none.size && !this.missed) { this.missed = true; this.note = NOT_HERE; }
    // what could not be laid yet is looked at again with the next picture
    if (!waits) this.last = held;
  }
  private part(c: Held, follows: string) {
    const depths = c.variables?.[follows], f = this.field!; if (!Array.isArray(depths) || this.told.get(c.name) === depths) return; this.told.set(c.name, depths); const at = placeOf(c.at); if (!at) return;
    const { cell, at: { x: X, y: Y } } = f.lying.head, [x, y] = fromGrid(f.anchor, at.east, at.north), column = Math.round((x - X) / cell), row = Math.round((y - Y) / cell); let turned = at.yaw - f.swing; turned -= Math.round(turned / (2 * Math.PI)) * 2 * Math.PI;
    if (Math.abs(turned) > .002 || Math.abs(x - X - column * cell) > .01 || Math.abs(y - Y - row * cell) > .01 || !layPart(f.lying, column, row, depths)) this.note = OFF;
  }
  private ask(checksum: string) {
    this.asked = checksum; const at = fileOf(checksum), world = this.world!, not = () => { if (this.asked !== checksum) return; this.none.add(checksum); this.asked = undefined; this.last = undefined; }; if (!at) return not();
    void (async () => {
      const r = await fetch(at); if (!r.ok) return undefined; const bytes = await r.arrayBuffer();
      // where the browser can work a checksum out (not on a page shown without a lock), the file is held to it
      if (globalThis.crypto?.subtle) { const hex = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((v) => v.toString(16).padStart(2, "0")).join(""); if (`sha256:${hex}` !== checksum) return undefined; }
      return JSON.parse(new TextDecoder().decode(bytes)) as PlaceFile;
    })().then((file) => {
      if (this.asked !== checksum) return; const earth = file?.scene?.place; if (!file || !earth || !file.ground?.loose || !file.ground.hard || !file.ground.dig) return not();
      const lying = laidOut(file), { x: X, y: Y } = lying.head.at, side = lying.head.long * lying.head.cell, anchor = anchorAt(earth.lon, earth.lat), [de, dn] = wayToGrid(anchor, 0, 0, 1, 0);
      const stuff = new Crushed({ outline: [[X, Y], [X + side, Y], [X + side, Y + side], [X, Y + side]], road: file.ground.road }).loose(), stone = new Stone(lying, false, stuff); stone.root.position.set(X, 0, -Y); this.root.add(stone.root);
      this.field = { lying, stone, stuff, anchor, up: earth.up ?? 0, swing: Math.atan2(dn, de) }; this.last = undefined; this.put(world); world.scene.add(this.root); world.compile(this.root);
      this.before = world.lies; this.mine = world.lies = (x, z) => this.high(x, z) ?? this.before?.(x, z); world.moved = true;
    }).catch(not);
  }
  private put(world: World) { const f = this.field!, [x, z] = world.country.into(f.anchor.east, f.anchor.north); this.root.position.set(x, f.up, z); this.root.rotation.y = f.swing; this.root.updateMatrixWorld(); }
  /** How high the loose stone lies at a point of the scene, m above the sea; nothing where none does. */
  private high(x: number, z: number): number | undefined {
    const f = this.field; if (!f) return undefined; const { head: { long, wide, cell, step, at }, heights, floor } = f.lying, p = this.root.worldToLocal(new THREE.Vector3(x, 0, z)), i = Math.floor((p.x - at.x) / cell), j = Math.floor((-p.z - at.y) / cell), k = j * long + i;
    return i >= 0 && j >= 0 && i < long && j < wide && heights[k]! > floor[k]! ? f.up + heights[k]! * step : undefined;
  }
  /** One picture: the ground where the country has it now, and the stone redrawn where it changed. */
  show(world: World) { if (!this.field) return; this.put(world); if (this.field.stone.show()) world.moved = true; }
  clear() {
    const w = this.world; if (w && this.mine && w.lies === this.mine) { if (this.before) w.lies = this.before; else delete w.lies; } if (this.field) { this.field.stone.gone(); this.field.stuff.dispose(); } this.root.removeFromParent();
    this.field = this.asked = this.last = this.before = this.mine = undefined; this.told.clear(); this.none.clear(); this.missed = false; this.note = "";
  }
}
