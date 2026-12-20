// The cage. It stands on one of the small triangles of a ball made from an icosahedron; a knot with six rods lies dead ahead and another dead behind: both are left out,
// so that the camera sees out in front and the battery comes out behind. One rod is drawn once and set at every place.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import { type Vec2, type Vec3, add, cross, dot, len, norm, sub } from "../../../generator/math.ts";
import { aim, pictured } from "../../../generator/skin.ts";

const GOLD = (1 + Math.sqrt(5)) / 2, SIGNS = [1, -1];

/** Where the knots lie on a ball of radius 1 [ahead, left, up]: the twelve corners, whose neighbours are 2 apart before they are pushed to the ball, and the middles of their thirty edges. */
function ball(): Vec3[] {
  const corners = SIGNS.flatMap((s) => SIGNS.flatMap((t): Vec3[] => [[0, s, t * GOLD], [s, t * GOLD, 0], [t * GOLD, 0, s]])), middles = corners.flatMap((a, i) => corners.slice(i + 1).filter((b) => len(sub(a, b)) < 3).map((b) => add(a, b)));
  const up = norm([1, 1, 1]), front = norm([GOLD, -1, -1 / GOLD]), left = cross(up, front);
  return [...corners, ...middles].map(norm).map((p) => [dot(p, front), dot(p, left), dot(p, up)]);
}

function cage(c: Ctx): Part {
  const k = c.kit, knots = ball(), open = (p: Vec3) => Math.abs(p[0]) > 1 - 1e-6, near = (a: Vec3, b: Vec3) => len(sub(a, b)) < 3 / 4;   // neighbours are 0.55 or 0.62 apart, all others 0.9 and more
  const r = c.p("cage.knot"), [thin, thick] = c.arr("cage.rod") as Vec2, segments = c.p("cage.corners");
  const kept = knots.filter((p) => !open(p)), gaps = knots.filter(open), high = c.p("cage.high");
  // drawn out or pressed each way, until the outer sides of its outermost knots are as far apart as stated
  const [fx, fy, fz] = [c.p("cage.long"), c.p("cage.wide"), high].map((size, i) => (size / 2 - r) / Math.max(...kept.map((p) => p[i]!))) as Vec3, at = ([x, y, z]: Vec3): Vec3 => [x * fx, y * fy, high / 2 + z * fz];
  const [usual, heavy] = [thin, thick].map((q) => k.cylinder(q, 1, { segments })), knot = k.sphere(r, { segments });
  const rods = kept.flatMap((a, i) => kept.slice(i + 1).filter((b) => near(a, b)).map((b) => { const way = sub(at(b), at(a)); return aim(k, k.scale(gaps.some((g) => near(g, a) && near(g, b)) ? heavy! : usual!, [1, 1, len(way)]), at(a), way); }));
  const [more, from, to] = c.arr("cage.sleeve") as Vec3, [tr, tl] = c.arr("cage.tie") as Vec2, [slim, wide] = [thin, thick].map((q) => k.translate(k.cylinder(q + more, to - from, { segments }), [0, 0, from])), up: Vec3 = [0, 0, 1];
  const sleeves = kept.flatMap((a) => kept.filter((b) => b !== a && near(a, b)).map((b) => aim(k, gaps.some((g) => near(g, a) && near(g, b)) ? wide! : slim!, at(a), sub(at(b), at(a)))));
  // along the ball and a little into it, every other one the other way round
  const ties = kept.filter((_, i) => i % 3 === 0).map((p, i) => { const side = norm(cross(up, p)), way = i % 2 ? side : sub([0, 0, 0], side); return aim(k, k.cylinder(tr, tl, { segments: segments / 2 }), at(p), sub(way, p)); });
  // in their picture: from the right side to the left, not quite straight, so that the smear on the left is patchy; and by how far each place faces up
  const across = c.p("cage.wide"), [sway, along, rise] = c.arr("cage.smear") as Vec3, soiled = (m: Mesh) => pictured(m, ([x, y, z], [, , faces]) => [y / across + 1 / 2 - sway * (1 + Math.sin(x * along + z * rise)), (1 - faces) / 2]);
  return k.part("cage_used", ...[...rods, ...sleeves, ...ties, ...kept.map((p) => k.translate(knot, at(p)))].map(soiled));
}

export const components: GroupModule["components"] = { C_cage: cage };
