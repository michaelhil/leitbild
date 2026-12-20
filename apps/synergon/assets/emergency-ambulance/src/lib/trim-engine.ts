// The drive train in outline: engine with its belt side, gearbox, axle drive, radiator, brake servo. Each is one solid with the section
// of the real thing, so that the side cut through the middle reads; the bores are hollows, which the cut leaves open. No hoses, no wires.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh } from "../../../../generator/kit.ts";
import { hollow } from "../../../../generator/lattice.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { block, both, circle, of, range } from "./trim-fit.ts";

/** The smallest outline round some points (monotone chain), counter-clockwise. */
function hull(p: Vec2[]): Vec2[] {
  const s = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1]), turn = (o: Vec2, a: Vec2, b: Vec2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (q: Vec2[]) => q.reduce<Vec2[]>((h, v) => { while (h.length > 1 && turn(h[h.length - 2]!, h[h.length - 1]!, v) <= 0) h.pop(); h.push(v); return h; }, []);
  const lo = half(s), hi = half(s.reverse()); return [...lo.slice(0, -1), ...hi.slice(0, -1)];
}

/** Gearbox, axle drive and radiator: what is seen from below. */
function drivetrainBelow(c: Ctx, along: (m: Mesh, at: Vec3) => Mesh): { dark: Mesh[] } {
  const k = c.kit, { a, l } = of(c, "under"), dark: Mesh[] = [], [gearFaces, axleFaces] = a("drive_faces") as [number, number, number];
  // gearbox: from the bell at the engine down to the flange of the propeller shaft
  const [gx0, gx1, gz] = a("gearbox_at") as Vec3; dark.push(k.loft((l("gearbox") as Vec3[]).map(([t, w, h]) => k.ring(k.ellipseOutline(w, h, gearFaces), [gx0 + (gx1 - gx0) * t, 0, gz], { rpy: [Math.PI / 2, 0, Math.PI / 2] }))));
  // axle drive: round, its cover to the rear, the pinion's neck forward; radii as shares of the largest
  const [, , ball, ballZ] = a("rear_axle"); dark.push(k.loft((l("axle_drive") as Vec2[]).map(([x, s]) => k.ring(k.circleOutline(ball! * s, axleFaces), [x, 0, ballZ!], { rpy: [Math.PI / 2, 0, Math.PI / 2] }))));
  // radiator: the core from top to bottom, a tank on each side; dark, as its underside shows below the bumper
  const [rx, rt, rHalf, r0, r1, tank, tankT] = a("radiator") as [number, number, number, number, number, number, number];
  dark.push(block(k, [rx - rt, rx + rt], [tank - rHalf, rHalf - tank], [r0, r1]), both(k, block(k, [rx - tankT, rx + tankT], [rHalf - tank, rHalf], [r0, r1])));
  return { dark };
}

export function driveTrain(c: Ctx): { dark: Mesh[]; bright: Mesh[] } {
  const k = c.kit, { n, a, l } = of(c, "under"), dark: Mesh[] = [], bright: Mesh[] = [], [, , roundFaces] = a("drive_faces") as [number, number, number];
  const along = (m: Mesh, at: Vec3) => k.place(m, at, [Math.PI / 2, 0, Math.PI / 2]);   // what is drawn about z, turned to lie along x
  // engine: block and head one solid, from the sump up, dark as it is seen from below between the wheels; a narrower cam cover on it; four
  // bores, two pistons up and two down
  const corner = n("engine_corner"), station = ([z, x0, x1, w]: number[]) => k.roundedRectOutline(x1! - x0!, 2 * w!, corner, 1).map(([x, y]): Vec3 => [(x0! + x1!) / 2 + x, y, z!]);
  dark.push(k.loft(l("engine").map(station)));
  // what lies on and in the block is seen only under the bonnet: not drawn without what is hidden (body.hidden)
  if (!c.p("body.hidden")) return { dark: [...dark, ...drivetrainBelow(c, along).dark], bright };
  dark.push(k.loft(l("engine_cover").map(station)));
  const [count, first, pitch, bore, top, up, down] = a("bores") as [number, number, number, number, number, number, number];
  bright.push(...range(count).map((i) => { const z = i === 0 || i === count - 1 ? up : down; return hollow(k.place(k.cylinder(bore, top - z, { segments: roundFaces / 2 }), [first + i * pitch, 0, z], [0, 0, Math.PI / roundFaces])); }));
  // belt side: the belt with the cover between its pulleys, the pulleys standing proud of it, the alternator; the exhaust manifold
  const [bx, bt, grow, proud] = a("belt") as [number, number, number, number], pulleys = l("pulleys") as Vec3[], [ay, az, ar, a0] = a("alternator") as [number, number, number, number];
  dark.push(along(k.extrude(hull(pulleys.flatMap(([y, z, r]) => circle(y, z, r + grow, roundFaces))), bt), [bx, 0, 0]), block(k, ...(l("manifold") as [number[], number[], number[]])));
  bright.push(...pulleys.map(([y, z, r]) => along(k.cylinder(r, bt + 2 * proud, { segments: roundFaces }), [bx - proud, y, z])), along(k.cylinder(ar, bx - a0, { segments: roundFaces }), [a0, ay, az]));
  dark.push(...drivetrainBelow(c, along).dark);
  // brake servo and master cylinder on the bulkhead, on the driver's side
  const [sy, sz, sr, sl, mr, ml] = a("brake_servo") as [number, number, number, number, number, number], [wx, wt] = a("bulkhead");
  bright.push(along(k.cylinder(sr, sl, { segments: roundFaces }), [wx! + wt!, sy, sz]), along(k.cylinder(mr, ml, { segments: roundFaces / 2 }), [wx! + wt! + sl, sy, sz]));
  return { dark, bright };
}
