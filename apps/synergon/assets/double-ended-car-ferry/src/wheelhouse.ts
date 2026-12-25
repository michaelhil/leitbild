// The wheelhouse: a shell of twelve sides that leans outward all the way up, with windows all round and a door in each side; its floor
// slab, roof and dark ceiling; on the roof the centre mast with its stays and yards, the radar's post, a dome and aerials.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import { lattice } from "../../../generator/lattice.ts";
import { block, post, sides, type Vec3 } from "./lib/plain.ts";

type Vec2 = [number, number];
/** An upright line of the wall: its place at the sill, the way it goes as the wall leans, and what begins there: a pane, the door's. */
interface Column { p: Vec2; m: Vec2; glass: boolean; door: boolean }

/** The plan of the glass at the sill, all the way round and anticlockwise, from the quarter that is given. */
function planOf(c: Ctx): Vec2[] {
  const [hx, hy] = c.arr("pod.box") as number[], [aside, cx, cy, along] = c.arr("pod.cut") as number[], q: Vec2[] = [[hx!, aside!], [cx!, cy!], [along!, hy!]], back = [...q].reverse();
  return [...q, ...back.map(([x, y]): Vec2 => [-x, y]), ...q.map(([x, y]): Vec2 => [-x, -y]), ...back.map(([x, y]): Vec2 => [x, -y])];
}
/** How far outside the sill's plan the wall's outer face is at a height: it leans outward all the way up. */
const lean = (c: Ctx, z: number): number => { const [sill, head] = c.arr("pod.glass") as Vec2; return c.p("pod.lean") * (z - sill) / (head - sill); };
/** The plan at a height, `inset` inside the wall's outer face: for the slabs, and for what lies and hangs inside. */
export const planAt = (c: Ctx, z: number, inset = 0): Vec2[] => c.kit.offsetOutline(planOf(c), inset - lean(c, z));
/** The wall's upright lines round the plan: one at every corner, and one at each edge of every pane. A side that runs along the ship has
 *  the door in its middle bay. */
function columns(c: Ctx): Column[] {
  const plan = planOf(c), wide = c.kit.offsetOutline(plan, -1), [corner, bar, pitch] = c.arr("pod.posts") as number[];
  return plan.flatMap((a, f): Column[] => {
    const b = plan[(f + 1) % plan.length]!, long = Math.hypot(b[0] - a[0], b[1] - a[1]), u: Vec2 = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
    const n = Math.max(1, Math.round(long / pitch!)), pane = (long - 2 * corner! - (n - 1) * bar!) / n, edges = Array.from({ length: n }, (_, i) => corner! + i * (pane + bar!)).flatMap((d) => [d, d + pane]);
    return [{ p: a, m: [wide[f]![0] - a[0], wide[f]![1] - a[1]], glass: false, door: false },
      ...edges.map((d, i): Column => ({ p: [a[0] + u[0] * d, a[1] + u[1] * d], m: [u[1], -u[0]], glass: i % 2 === 0, door: !u[1] && i === n - 1 }))];
  });
}

export const components: GroupModule["components"] = {
  C_wheelhouse: (c) => {
    const k = c.kit, [, , floor, roof] = c.arr("pod.box") as number[], t = c.p("pod.wall"), [sill, head] = c.arr("pod.glass") as Vec2, [doorTop, transom] = c.arr("pod.door") as Vec2;
    const [pane, leaf] = c.arr("pod.pane") as Vec2[], [thick, over, lining, edge] = c.arr("pod.roof") as number[], [w0, w1, hang, off] = c.arr("pod.wiper") as number[];
    const cols = columns(c), top = roof! - thick!, rows = [floor!, sill, doorTop, doorTop + transom, head, top];
    // a point of the wall: on an upright line or between two, at a height, a part of the wall's thickness inside its outer face
    const pin = (i: number, z: number, s: number): Vec3 => { const { p, m } = cols[i % cols.length]!, d = lean(c, z) - s * t; return [p[0] + m[0] * d, p[1] + m[1] * d, z]; };
    const at = (i: number, z: number, s: number): Vec3 => { const a = Math.floor(i), f = i - a, p = pin(a, z, s), q = pin(a + 1, z, s); return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, z]; };
    const slab = (i0: number, i1: number, z0: number, z1: number, [s0, s1]: number[]): Mesh => lattice(1, 1, (a, b, s) => at(a ? i1 : i0, b ? z1 : z0, s ? s1! : s0!));
    const flat = (outline: Vec2[], from: number, to: number, bevelTop = 0): Mesh => k.translate(k.extrude(outline, to - from, { bevelTop }), [0, 0, from]);
    // the shell: openings from sill to head in every bay; a door's bay is open from the floor, with a bar over the door
    const open = (i: number, j: number): boolean => { const col = cols[i]!; return col.glass && j < rows.length - 2 && (col.door ? j !== 2 : j > 0); };
    const shell = lattice(cols.length, rows.length - 1, (i, j, s) => pin(i, rows[j]!, s), { wrap: true, open });
    const glass: Mesh[] = [], grey: Mesh[] = [], dark: Mesh[] = [flat(planAt(c, top - lining!, t), top - lining!, top)];
    cols.forEach((col, i) => {
      if (!col.glass) return;
      if (col.door) { glass.push(slab(i, i + 1, sill, doorTop, pane!), slab(i, i + 1, doorTop + transom, head, pane!)); grey.push(slab(i, i + 1, floor!, sill, leaf!)); }
      else { glass.push(slab(i, i + 1, sill, head, pane!)); dark.push(slab(i + w0!, i + w1!, head - hang! * (head - sill), head + transom, [-off!, 0])); }
    });
    // on the roof: the mast with a stay to each side and its yards, the radar's post with its gear box, the dome on its pole, aerials
    const [r, m0, m1] = c.arr("centre.mast") as number[], n = c.p("centre.sides"), thin = Math.ceil(n / 2), [out, high, stay] = c.arr("centre.stays") as number[];
    const [rx, ry, rz] = c.arr("radar.at") as number[], [pr, gl, gw, gh] = c.arr("radar.post") as number[], [dx, dy, dr, pole] = c.arr("top.dome") as number[];
    const white = [shell, flat(planAt(c, floor!), floor! - t, floor!), flat(planAt(c, top, -over!), top, roof!, edge),
      post(k, r!, m0!, m1!, n), ...sides(k, k.tubePath([[0, out!, roof!], [0, r! / 2, high!]], stay!, { segments: thin })),
      post(k, pr!, roof!, rz! - gh!, n, [rx!, ry!]), block(k, [rx! - gl! / 2, rx! + gl! / 2, ry! - gw! / 2, ry! + gw! / 2, rz! - gh!, rz!]),
      post(k, dr! / 4, roof!, roof! + pole! + dr!, n, [dx!, dy!]), k.translate(k.sphere(dr!, { segments: n }), [dx!, dy!, roof! + pole! + dr!])];
    for (const [z, half, round, stub] of c.arr("centre.yards") as number[][])
      grey.push(k.tubePath([[0, -half!, z!], [0, half!, z!]], round!, { segments: thin }), ...sides(k, post(k, round!, z!, z! + stub!, thin, [0, half! - round!])));
    for (const [x, y, tall, round] of c.arr("top.aerials") as number[][]) grey.push(post(k, round!, roof!, roof! + tall!, thin, [x!, y!]));
    return [k.part("hull_white", ...white), k.part("glass_bridge", ...glass), k.part("rail_grey", ...grey), k.part("steel_dark", ...dark)];
  },
  // the bar scanner about its joint: a neck, and the bar across the ship with tapering ends
  C_radar_scanner: (c) => {
    const k = c.kit, [wide, long, high] = c.arr("radar.bar") as number[], [neck, foot, taper, tip] = c.arr("radar.neck") as number[], mid = (foot! + high!) / 2;
    const ring = (y: number, s: number): Vec3[] => { const w = s * wide! / 2, h = s * (high! - foot!) / 2; return [[-w, y, mid - h], [w, y, mid - h], [w, y, mid + h], [-w, y, mid + h]]; };
    return k.part("hull_white", k.cylinder(neck!, foot!, { segments: c.p("centre.sides") }), k.loft([ring(-long! / 2, tip!), ring(taper! - long! / 2, 1), ring(long! / 2 - taper!, 1), ring(long! / 2, tip!)]));
  },
};
