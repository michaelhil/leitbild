// The hull under its shell, the door and the packs behind it, what stands on the deck, the cassette and the loudspeaker in the shell's sides, the case.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { lamp, lens } from "../../../generator/lens.ts";
import { softBox } from "../../../generator/panels.ts";
import { aim, bends, pierced, Skin, turned } from "../../../generator/skin.ts";
import { about, aside, block, lay, pair, wide } from "./lib/plain.ts";

const SHELL = "shell_paint", BLACK = "hull_black", GLOSS = "gloss_black", HAND = "hand_orange";
type Four = [number, number, number, number]; type Five = [number, number, number, number, number];

/** Where the hull ends and the shell begins. */
const seam = (c: Ctx) => c.p("whole.clearance") + (c.arr("hull.line") as Vec2[]).at(-1)![1];
/** The shell seen from above, counter-clockwise from its rear right corner. */
function plan(c: Ctx): Vec2[] {
  const a = c.p("hull.rear"), b = c.p("shell.front"), w = c.p("whole.width") / 2, s = c.p("shell.corner");
  return [[a, s - w], [a + s, -w], [b - s, -w], [b, s - w], [b, w - s], [b - s, w], [a + s, w], [a, w - s]];
}

/** A tub, open behind and above; on it the shell: a floor over the belts, walls that leave room for the cassette and the loudspeaker, a lid the mast comes through. */
function hull(c: Ctx): Part[] {
  const k = c.kit, edge = c.p("fine.edge"), low = c.p("whole.clearance"), rear = c.p("hull.rear"), half = c.p("hull.half"), t = c.p("hull.plate"), bow = (c.arr("hull.line") as Vec2[]).map(([x, z]): Vec2 => [x, low + z]), top = seam(c), side: Vec2[] = [[rear, low], ...bow, [rear, top]], into = k.offsetOutline(side, t).slice(0, -1);
  const tub: Vec2[] = [...side.slice(0, -1), [into.at(-1)![0], top], ...into.slice(1, -1).reverse(), [rear, into[0]![1]]];
  const wall = c.p("shell.wall"), outer = plan(c), inner = k.offsetOutline(outer, wall), w = c.p("whole.width") / 2, [from, to] = c.arr("shell.opening") as Vec2, deck = c.p("whole.deck"), rim = c.p("shell.rim"), high = deck - rim - top, up = (line: Vec2[], z: number, h: number) => k.translate(k.extrude(line, h), [0, 0, z]);
  const front: Vec2[] = [[to, -w], ...outer.slice(2, 6), [to, w], [to, w - wall], ...inner.slice(2, 6).reverse(), [to, wall - w]], behind: Vec2[] = [[from, w], ...outer.slice(6), ...outer.slice(0, 2), [from, -w], [from, wall - w], ...inner.slice(0, 2).reverse(), ...inner.slice(6).reverse(), [from, w - wall]];
  const nose = bow.at(-1)![0], open: Vec2[] = [[rear + 2 * wall, -half], [nose, -half], [nose, half], [rear + 2 * wall, half]], floor = k.translate(pierced(k, inner, [open], wall), [0, 0, top - wall]);
  const [, , round] = c.arr("fine.corners") as Vec3, [x, z] = c.arr("stop.at") as Vec2, [r, out] = c.arr("stop.ring") as Vec2, both = (m: Mesh) => pair(k, aim(k, m, [x, w, z], [0, 1, 0]));
  return [k.part(BLACK, ...pair(k, wide(k, side, half - t, half, edge)), wide(k, tub, t - half, half - t), floor), k.part(SHELL, up(front, top, high), up(behind, top, high), lid(c, outer)),
    k.part("estop_yellow", ...both(k.cylinder(r, out, { segments: round, bevel: edge }))), k.part("estop_red", ...both(turned(k, c.arr("stop.cap") as Vec2[], round)))];
}
/** The shell's lid with its rim cut off all round, and the round hole for the mast. */
function lid(c: Ctx, outer: Vec2[]): Mesh {
  const k = c.kit, s = new Skin(), deck = c.p("whole.deck"), rim = c.p("shell.rim"), t = c.p("shell.wall"), x = c.p("mast.at"), [, , , corners] = c.arr("fine.corners") as Four, hole = k.circleOutline((c.arr("mast.radii") as number[])[0]! + c.p("track.play"), corners).map(([a, b]): Vec2 => [a + x, b]);
  const at = (line: Vec2[], z: number) => s.loop(line.map(([a, b]) => [a, b, z])), about = (p: Vec3) => Math.atan2(p[1], p[0] - x), cut = k.offsetOutline(outer, rim);
  const a = at(outer, deck - rim), b = at(cut, deck), up = at(hole, deck), down = at(hole, deck - t), d = at(cut, deck - t), e = at(k.offsetOutline(outer, t), deck - rim);
  s.strip(a, b); s.zip(up, b, about); s.strip(up, down); s.zip(down, d, about); s.strip(d, e); s.strip(e, a);
  return s.solid(k, 30);
}

/** Drawn from its hinge at the left edge. */
function door(c: Ctx): Part[] {
  const k = c.kit, edge = c.p("fine.edge"), [w, high, t] = c.arr("door.size") as Vec3, [z, lw, lh, lt] = c.arr("door.latch") as Four;
  return [k.part(BLACK, block(k, [-t, 0], [-w, 0], [-high / 2, high / 2], edge)), k.part(HAND, ...[-z, z].map((up) => about(k, [-t - lt / 2, lw - w, up], [lt, lw, lh], edge)))];
}
/** From their rear faces' lower edge. */
function packs(c: Ctx): Part[] {
  const k = c.kit, [deep, w, high] = c.arr("pack.size") as Vec3, [, y] = c.arr("pack.at") as Vec3, [l, out, r, bend, z] = c.arr("pack.handle") as Five, [steps, rod] = c.arr("fine.corners") as Vec2;
  const handle = k.tubePath(bends([[0, y - l / 2, z], [-out, y - l / 2, z], [-out, y + l / 2, z], [0, y + l / 2, z]], bend, steps), r, { segments: rod });
  return [k.part("battery_dark", ...pair(k, k.translate(k.roundedBox(deep, w, high, c.p("pack.corner"), { segments: steps, bevel: 2 * c.p("fine.edge") }), [deep / 2, y, 0]))), k.part(HAND, ...pair(k, handle))];
}

function rails(c: Ctx): Part[] {
  const k = c.kit, edge = c.p("fine.edge"), deck = c.p("whole.deck"), y = c.p("rails.aside"), line = (c.arr("rails.line") as Vec2[]).map(([x, z]): Vec3 => [x, y, deck + z]), [r, bend] = c.arr("rails.tube") as Vec2, [fr, fh] = c.arr("rails.foot") as Vec2, [steps, rod, round] = c.arr("fine.corners") as Vec3;
  const [ly, lz, lr, lh] = c.arr("rails.lamp") as Four, light = lamp(k, lr, lh, round), front = (m: Mesh) => pair(k, aim(k, m, [c.p("shell.front"), ly, lz], [1, 0, 0])), behind = (m: Mesh) => pair(k, aim(k, m, [c.p("hull.rear"), ly, lz], [-1, 0, 0]));
  const [ey, ez, el, eh, et, er] = c.arr("rails.eye") as [...Five, number], bow = (c.arr("hull.line") as Vec2[]).at(-1)![0], eye = k.translate(aside(k, pierced(k, k.obroundOutline(el, eh, steps), [k.circleOutline(er, rod).map(([x, z]): Vec2 => [x + (el - eh) / 2, z])], et, edge), ey + et / 2), [bow + el / 2, 0, ez]);
  return [k.part(BLACK, ...pair(k, k.tubePath(bends(line, bend, steps), r, { segments: rod }), ...[line[0]!, line.at(-1)!].map((p) => k.translate(k.cylinder(fr, fh, { segments: round, bevel: 2 * edge }), p)), eye), ...front(light.rings), ...behind(light.rings)), k.part("lamp_white", ...front(light.glass)), k.part("lamp_red", ...behind(light.glass))];
}

/** Each block is drawn looking ahead, its face at nought, and then turned its own way. */
function cameras(c: Ctx): Part {
  const k = c.kit, [deep, w, high] = c.arr("low_cameras.size") as Vec3, [radius, out, rim, down, glass, dome] = c.arr("low_cameras.lens") as [...Four, number, number], [, , corners] = c.arr("fine.corners") as Vec3, eye = lens(k, { radius, high: out, rim, deep: down, steps: 2, glass, dome, corners });
  const one = k.merge(about(k, [-deep / 2, 0, 0], [deep, w, high], c.p("fine.edge")), lay(k, eye.rings), lay(k, eye.glass)), turned = (a: number, p: Vec3) => k.translate(k.rotate(one, [0, 0, 1], a), p), [ahead, behind] = c.arr("low_cameras.out") as Vec2, [x, y, z] = c.arr("low_cameras.side") as Vec3;
  return k.part(GLOSS, turned(0, [ahead, 0, c.p("low_cameras.height")]), turned(Math.PI, [behind, 0, c.p("low_cameras.behind")]), turned(Math.PI / 2, [x, y, z]), turned(-Math.PI / 2, [x, -y, z]));
}

function aerials(c: Ctx): Part {
  const k = c.kit, deck = c.p("whole.deck"), edge = c.p("fine.edge"), [long, fr, fh, r0, r1] = c.arr("aerials.rod") as Five, [, rod, round] = c.arr("fine.corners") as Vec3, [px, py, pr, ph] = c.arr("aerials.puck") as Four;
  return k.part(BLACK, ...(c.arr("aerials.rods") as Four[]).flatMap(([x, y, dx, dy]) => [k.translate(k.cylinder(fr, fh, { segments: round, bevel: edge }), [x, y, deck]), k.tubePath([[x, y, deck + fh - edge], [x + dx, y + dy, deck + long]], [r0, r1], { segments: rod })]), k.translate(k.cylinder(pr, ph, { segments: round, bevel: 2 * edge }), [px, py, deck]));
}

/** Both fill the openings in the shell's walls; the cassette is drawn from the middle of its opening's lower edge, where it slides out. */
const room = (c: Ctx) => { const [from, to] = c.arr("shell.opening") as Vec2; return { half: (to - from) / 2 - c.p("cassette.back"), x: (from + to) / 2, high: c.p("cassette.high"), back: c.p("cassette.back"), deep: c.arr("cassette.deep") as Vec2 }; };
function loudspeaker(c: Ctx): Part { const k = c.kit, { half, x, high, back, deep } = room(c), y = c.p("whole.width") / 2 - back, z = seam(c); return k.part(BLACK, block(k, [x - half, x + half], [y - deep[1], y], [z, z + high], c.p("fine.edge"))); }
function cassette(c: Ctx): Part[] {
  const k = c.kit, edge = c.p("fine.edge"), { half, high, back, deep } = room(c), [l, h, out] = c.arr("cassette.lever") as Vec3;
  return [k.part(BLACK, block(k, [-half, half], [back, back + deep[0]], [0, high], edge)), k.part(HAND, about(k, [0, back - out / 2, high / 2], [l, out, h], edge))];
}

function box(c: Ctx): Part[] {
  const k = c.kit, [l, w, h] = c.arr("case.size") as Vec3, [r, n] = c.arr("case.corner") as Vec2, [y, lw, lh, t, z] = c.arr("case.latch") as Five;
  return [k.part("case_dull", softBox(l, w, h, r, n)), k.part(HAND, ...pair(k, about(k, [(l + t) / 2, y, z], [t, lw, lh], c.p("fine.edge"))))];
}

export const components: GroupModule["components"] = { C_hull: hull, C_door: door, C_battery_pack: packs, C_rails: rails, C_driving_camera: cameras, C_aerials: aerials, C_loudspeaker: loudspeaker, C_cassette: cassette, C_load_case: box };
