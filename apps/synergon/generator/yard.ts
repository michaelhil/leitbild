// What stands in a yard for high voltage, drawn from numbers: insulators with their sheds, rings that spread the field, tanks with ribs.
import type { Ctx } from "./assemble.ts";
import type { Kit, Mesh, Part } from "./kit.ts";
import type { Vec2, Vec3 } from "./math.ts";

export interface Insulator { core: number; shed: number; sheds: number; sides: number }
/** An insulator standing on z = 0: a round core with sheds, wide below and thin at the rim; its last tenth at both ends is bare. */
export function insulator(k: Kit, { core, shed, sheds, sides }: Insulator, high: number): Mesh {
  const step = high * 4 / 5 / sheds, low = high / 10, profile: Vec2[] = [[0, 0], [core, 0]];
  for (let i = 0; i < sheds; i++) { const z = low + i * step; profile.push([core, z], [shed, z + step / 5], [shed, z + step / 4], [core, z + step * 4 / 5]); }
  return k.revolve([...profile, [core, high], [0, high]], { segments: sides });
}
/** A ring round the axis z at the height z, its tube `thin` in radius. */
export const ringAt = (k: Kit, r: number, thin: number, z: number, sides: number): Mesh => k.revolve([...Array.from({ length: 9 }, (_, i): Vec2 => [r + thin * Math.cos(i * Math.PI / 4), z + thin * Math.sin(i * Math.PI / 4)])], { segments: sides });
/** Upright ribs on the two long sides (y) of a box from a to b, `count` on each. */
export function ribs(k: Kit, a: Vec3, b: Vec3, count: number, [thick, deep]: Vec2): Mesh[] {
  const step = (b[0] - a[0]) / count;
  return Array.from({ length: count }, (_, i) => a[0] + (i + 1 / 2) * step).flatMap((x) => [[a[1] - deep, a[1]], [b[1], b[1] + deep]].map(([y0, y1]) => k.translate(k.box(thick, y1! - y0!, b[2] - a[2]), [x, (y0! + y1!) / 2, a[2]])));
}
/** A drum lying along x with its middle at the origin, hollow, closed at both ends. */
export const drum = (k: Kit, r: number, long: number, wall: number, sides: number): Mesh =>
  k.rotate(k.revolve([[0, -long / 2], [r, -long / 2], [r, long / 2], [0, long / 2], [0, long / 2 - wall], [r - wall, long / 2 - wall], [r - wall, wall - long / 2], [0, wall - long / 2]], { segments: sides }), [0, 1, 0], Math.PI / 2);

// ---- one row of a yard: three breakers between two busbars. x runs along the row, y across it. Drawing and test read the same list of conductors.
export type Kind = "arrester" | "voltage" | "disconnector" | "breaker" | "current" | "post";
export interface Pole { kind: Kind; x: number; y: number; id: string }
/** Something live: its middle line and radius. `id` is that of the switch or busbar it belongs to; a switch that is open is left out of the list. */
export interface Conductor { id: string; phase: number; line: Vec3[]; r: number }
export interface Row { phases: number[]; poles: Pole[]; bars: { id: string; x: number; phase: number }[]; live: Conductor[]; strings: { from: Vec3; to: Vec3 }[]; portals: number[] }
type Read = { p(name: string): number; arr(name: string): any };
/** The row from its numbers: every pole, every conductor, every string of insulators, and where the portals stand. */
export function row(c: Read): Row {
  const phases = c.arr("row.phases") as number[], z = c.p("row.live"), up = c.p("row.over"), bar = c.p("row.bar"), wire = c.p("row.wire"), tube = c.p("row.tube"), half = c.p("row.half"), sag = c.p("row.sag"), portals = c.arr("row.portals") as number[], hang = c.p("row.hang"), string = c.p("row.string");
  const reach: Record<Kind, number> = { arrester: 0, voltage: 0, disconnector: c.p("reach.disconnector"), breaker: c.p("reach.breaker"), current: c.p("reach.current"), post: 0 };
  const line = (["arrester", "voltage", "disconnector", "breaker", "current"] as const).flatMap((kind) => (c.arr("at." + kind) as number[]).map((x, i) => ({ kind, x, id: `${kind} ${i + 1}` }))).sort((a, b) => a.x - b.x);
  const bars = (c.arr("at.bars") as number[]).map((x, i) => ({ id: `bar ${i < phases.length ? 1 : 2}`, x, phase: i < phases.length ? i : 2 * phases.length - 1 - i }));
  const poles = [...line.flatMap((l) => phases.map((y): Pole => ({ kind: l.kind, x: l.x, y, id: l.id }))), ...bars.map((b): Pole => ({ kind: "post", x: b.x, y: phases[b.phase]!, id: b.id }))];
  const live: Conductor[] = bars.map((b) => ({ id: b.id, phase: b.phase, line: [[b.x, -half, bar], [b.x, half, bar]], r: tube })), strings: Row["strings"] = [];
  for (const [phase, y] of phases.entries()) {
    const add = (id: string, line: Vec3[]) => live.push({ id, phase, line, r: wire });
    for (const l of line) if (reach[l.kind]) add(l.id, [[l.x - reach[l.kind], y, z], [l.x + reach[l.kind], y, z]]);
    // along the ground from one apparatus to the next; between the outer disconnectors and the busbars nothing runs down here
    for (const [i, a] of line.slice(0, -1).entries()) { const b = line[i + 1]!, from = a.x + reach[a.kind], to = b.x - reach[b.kind]; if (!bars.some((q) => q.x > from && q.x < to)) add("wire", [[from, y, z], [to, y, z]]); }
    // down from a busbar to its post, and on to the disconnector beside it
    for (const b of bars.filter((q) => q.phase === phase)) { const inner = b.x < 0 ? Math.min(...line.filter((l) => l.kind === "disconnector" && l.x > b.x).map((l) => l.x)) - reach.disconnector : Math.max(...line.filter((l) => l.kind === "disconnector" && l.x < b.x).map((l) => l.x)) + reach.disconnector; add("wire", [[b.x, y, bar], [b.x, y, z], [inner, y, z]]); }
    // over the busbars, from the circuit's disconnector to the node between two breakers
    for (const [a, b] of [[portals[0]!, portals[1]!], [portals[2]!, portals[3]!]]) {
      const x0 = a + hang, x1 = b - hang, high = (x: number) => up - 4 * sag * (x - x0) * (x1 - x) / (x1 - x0) ** 2, discs = line.filter((l) => l.kind === "disconnector"), outer = a < 0 ? [Math.min(...discs.map((d) => d.x)) + reach.disconnector, discs.filter((d) => d.x < b).at(-1)!.x + reach.disconnector] : [discs.find((d) => d.x > a)!.x - reach.disconnector, Math.max(...discs.map((d) => d.x)) - reach.disconnector];
      const top = outer.map((x) => Math.min(Math.max(x, x0), x1)), xs = [...new Set([x0, ...top, ...Array.from({ length: 9 }, (_, i) => x0 + (i + 1) * (x1 - x0) / 10), x1])].sort((p, q) => p - q);
      add("wire", xs.map((x): Vec3 => [x, y, high(x)])); for (const [i, x] of outer.entries()) add("wire", [[top[i]!, y, high(top[i]!)], [x, y, z]]);
      strings.push({ from: [x0 - string, y, up], to: [x0, y, up] }, { from: [x1 + string, y, up], to: [x1, y, up] });
    }
  }
  return { phases, poles, bars, live, strings, portals };
}
/** An overhead line from the portal at x = -line.long to its last tower at x = 0: three phases, each from the string at the tower to the string at the portal and
 *  down to the row's first apparatus, and two earth wires from the tower's peaks to the legs of the portal. */
export function span(c: Read): { live: Conductor[]; strings: Row["strings"]; earth: Conductor[] } {
  const long = c.p("line.long"), far = c.arr("line.phases") as number[], near = c.arr("line.portal_phases") as number[], [zt, zp] = c.arr("line.heights") as Vec2, sag = c.p("line.sag"), [ht, hp] = c.arr("line.hang") as Vec2, string = c.p("line.string"), [dx, dz] = c.arr("line.down") as Vec2, r = c.p("line.wire"), peaks = c.arr("line.peaks") as Vec2, legs = c.arr("line.portal_legs") as Vec2, live: Conductor[] = [], strings: Row["strings"] = [], n = 24;
  const hung = (a: Vec3, b: Vec3, by: number): Vec3[] => Array.from({ length: n + 1 }, (_, i) => i / n).map((t): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t - 4 * by * t * (1 - t)]);
  for (const [phase, y1] of far.entries()) {
    const y0 = near[phase]!, on = (x: number): number => y1 + (y0 - y1) * (-x / long), a: Vec3 = [-ht, on(-ht), zt], b: Vec3 = [hp - long, y0, zp];
    live.push({ id: "wire", phase, line: hung(a, b, sag), r }, { id: "wire", phase, line: [b, [dx - long, y0, dz]], r }); strings.push({ from: [string - ht, on(string - ht), zt], to: a }, { from: [hp - long - string, y0, zp], to: b });
  }
  return { live, strings, earth: [-1, 1].map((s) => ({ id: "earth", phase: -1, r: r * 3 / 4, line: hung([0, s * peaks[0], peaks[1]], [-long, s * legs[0], legs[1]], sag * 3 / 4) })) };
}
/** The shortest way between two stretches of conductor, middle to middle. */
export function apart(p: Vec3, q: Vec3, a: Vec3, b: Vec3): number {
  const d1 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], d2 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], r = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], dot = (u: number[], v: number[]) => u[0]! * v[0]! + u[1]! * v[1]! + u[2]! * v[2]!, one = (v: number) => Math.min(1, Math.max(0, v));
  const A = dot(d1, d1), E = dot(d2, d2), F = dot(d2, r), C = dot(d1, r), B = dot(d1, d2), den = A * E - B * B; let s = A && den > 1e-12 ? one((B * F - C * E) / den) : 0, t = E ? (B * s + F) / E : 0;
  if (t < 0 || t > 1) { t = one(t); s = A ? one((B * t - C) / A) : 0; }
  return Math.hypot(...[0, 1, 2].map((i) => r[i]! + d1[i]! * s - d2[i]! * t));
}
/** The same between two conductors, over their whole length. */
export const between = (a: Conductor, b: Conductor): number => Math.min(...a.line.slice(1).flatMap((q, i) => b.line.slice(1).map((v, j) => apart(a.line[i]!, q, b.line[j]!, v))));

/** Straight bars that make a lattice mast or beam: four chords from end to end and a slanting bar in every field of every side. */
export function truss(k: Kit, from: Vec3, to: Vec3, [wide0, wide1]: Vec2, fields: number, [chord, brace]: Vec2): Mesh[] {
  const along = [0, 1, 2].reduce((m, i) => Math.abs(to[i]! - from[i]!) > Math.abs(to[m]! - from[m]!) ? i : m, 0), [u, v] = [0, 1, 2].filter((i) => i !== along) as [number, number], signs: Vec2[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const at = (s: number, corner: number): Vec3 => { const w = (wide0 + (wide1 - wide0) * s) / 2, p = [0, 1, 2].map((i) => from[i]! + (to[i]! - from[i]!) * s) as Vec3, [a, b] = signs[corner % 4]!; p[u] += a * w; p[v] += b * w; return p; };
  const bar = (p: Vec3, q: Vec3, r: number) => k.tubePath([p, q], r, { segments: 4 });
  return signs.flatMap((_, i) => [bar(at(0, i), at(1, i), chord), ...Array.from({ length: fields }, (_, f) => bar(at(f / fields, i + f % 2), at((f + 1) / fields, i + 1 - f % 2), brace))]);
}

// ---- what the components of a yard draw alike, from numbers of the same names: [post] and [portal].
/** An insulator from its four numbers: core, sheds, how many, sides. */
export const porcelain = (c: Ctx, name: string, high: number, stout = 1): Mesh => { const [core, shed, sheds, sides] = c.arr(name) as [number, number, number, number]; return insulator(c.kit, { core: core * stout, shed: shed * stout, sheds, sides }, high); };
/** Foot and stand of a pole up to `high`, with a plate on top. */
export function stand(c: Ctx, side: number, high: number): Part[] {
  const k = c.kit, [foot, up] = c.arr("post.foot") as Vec2, [plate, t] = c.arr("post.plate") as Vec2;
  return [k.part("concrete", k.box(foot, foot, up)), k.part("galvanized", k.translate(k.box(side, side, high - up - t), [0, 0, up]), k.translate(k.box(plate, plate, t), [0, 0, high - t]))];
}
/** Insulator and head on a stand, for the numbers [post]. */
export function post(c: Ctx, side: number, high: number, stout = 1): Part[] {
  const k = c.kit, long = c.p("post.high"), [r, up] = c.arr("post.head") as Vec2;
  return [...stand(c, side, high), k.part("porcelain", k.translate(porcelain(c, "post.insulator", long, stout), [0, 0, high])), k.part("aluminium_bright", k.translate(k.cylinder(r, up, { segments: 10 }), [0, 0, high + long]))];
}
export const lifted = (c: Ctx, parts: Part[], by: Vec3) => c.kit.mapParts(parts, (m) => c.kit.translate(m, by));
export const wires = (c: Ctx, live: Conductor[], segments: number): Part => c.kit.part("aluminium_bright", ...live.map((w) => c.kit.tubePath(w.line, w.r, { segments })));
/** Strings of insulators, each held by a rod that goes on straight to the steel behind it; the lengths in `rods` are taken in turn. */
export function strung(c: Ctx, strings: Row["strings"], rods: number[]): Part[] {
  const k = c.kit, r = c.arr("portal.bars")[1]!;
  return [k.part("porcelain", ...strings.map(({ from, to }) => { const d = [to[0] - from[0], to[1] - from[1]], long = Math.hypot(d[0]!, d[1]!); return k.translate(k.rotate(k.rotate(porcelain(c, "post.insulator", long), [0, 1, 0], Math.PI / 2), [0, 0, 1], Math.atan2(d[1]!, d[0]!)), from); })),
    k.part("galvanized", ...strings.map(({ from, to }, i) => { const long = Math.hypot(to[0] - from[0], to[1] - from[1]), rod = rods[i % rods.length]!; return k.tubePath([from, [from[0] - rod * (to[0] - from[0]) / long, from[1] - rod * (to[1] - from[1]) / long, from[2]]], r, { segments: 6 }); }))];
}
/** A portal across x: a lattice leg on either side, y = -half and half, each with a lightning rod, and a lattice beam whose underside is at `over`. */
export function portal(c: Ctx, x: number, half: number, over: number): Part[] {
  const k = c.kit, [w0, w1] = c.arr("portal.leg") as Vec2, beam = c.p("portal.beam"), [fl, fb] = c.arr("portal.fields") as Vec2, bars = c.arr("portal.bars") as Vec2, [tip, r] = c.arr("portal.tip") as Vec2, [foot, up] = c.arr("portal.foot") as Vec2, both = [-half, half];
  return [k.part("concrete", ...both.map((y) => k.translate(k.box(foot, foot, up), [x, y, 0]))),
    k.part("galvanized", ...truss(k, [x, half - w1 / 2, over + beam / 2], [x, w1 / 2 - half, over + beam / 2], [beam, beam], fb, bars), ...both.flatMap((y) => [...truss(k, [x, y, up], [x, y, over + beam], [w0, w1], fl, bars), k.translate(k.box(w1, w1, r), [x, y, over + beam]), k.translate(k.cylinder(r, tip - over - beam - r, { segments: 6, radiusTop: r / 4 }), [x, y, over + beam + r])]))];
}

// ---- how a power station's unit is joined to its yard: x runs from the hall to the yard, y to the left; the middle transformer stands over the origin.
export interface Unit { tubes: Conductor[]; taps: Conductor[]; star: Conductor[]; high: Conductor[]; strings: Row["strings"]; earth: Conductor[] }
/** The bus from the hall with its taps, the star point, and the wires over the portal to the yard. One earth wire, on the left: on the right those of
 *  the line beside it do that work, and a second one would come too near its phases. The low side of the three transformers makes a ring: each winding
 *  lies between two phases of the bus. The terminals of the transformer are read from its own numbers, `t`. */
export function unit(c: Read, t: Read): Unit {
  const cells = c.arr("cell.at") as number[], [r, rt] = c.arr("bus.radii") as Vec2, along = c.arr("bus.at") as number[], z = c.p("bus.high"), low = c.p("bus.tap"), [y0, y1] = c.arr("bus.ends") as Vec2, [hx, hz] = c.arr("bus.hall") as Vec2, hy = c.arr("bus.hall_phases") as number[];
  const lv = t.arr("low.at") as Vec2, lz = t.p("cover.top") + t.p("low.long") + t.arr("low.cap")[1]! / 2, nz = t.p("cover.top") + t.p("neutral.long") + t.arr("neutral.cap")[1]! / 2, [nx, ny] = t.arr("neutral.at") as Vec2, [gx, gy] = t.arr("high.at") as Vec2, gz = t.p("cover.top") + t.arr("cover.neck")[2]! + t.p("high.long") + t.arr("high.cap")[1]! / 2;
  const tubes = along.flatMap((x, phase): Conductor[] => [{ id: "bus", phase, r, line: [[x, y0, z], [x, y1, z]] }, { id: "bus", phase, r, line: [[hx, hy[phase]!, hz], [x, hy[phase]!, hz], [x, hy[phase]!, z]] }]);
  const tap = (phase: number, x: number, y: number, end: number): Conductor => ({ id: "tap", phase, r: rt, line: [[along[phase]!, y, z], [along[phase]!, y, low], [x, y, low], [x, y, end]] });
  const [ax, step, az] = c.arr("house.terminals") as Vec3, taps = [...cells.flatMap((y, i) => [tap(i, lv[0], y + lv[1], lz), tap((i + 1) % 3, lv[0], y - lv[1], lz)]), ...(c.arr("house.at") as number[]).flatMap((y) => [0, 1, 2].map((phase) => tap(phase, ax, y + (1 - phase) * step, az)))];
  const [sx, sz] = c.arr("star.at") as Vec2, rs = c.p("star.radius"), star = [...cells.map((y): Conductor => ({ id: "star", phase: -1, r: rs, line: [[nx, y + ny, nz], [nx, y + ny, sz], [sx, y + ny, sz]] })), { id: "star", phase: -1, r: rs, line: [[sx, cells[0]! + ny, sz], [sx, cells.at(-1)! + ny, sz]] as Vec3[] }, { id: "earth", phase: -1, r: rs, line: [[sx, c.p("star.earth"), sz], [sx, c.p("star.earth"), 0]] as Vec3[] }];
  const px = c.arr("gate.at")[0]!, [ox, oz] = c.arr("gate.arrester") as Vec2, turned = (v: Vec3): Vec3 => [px - v[0], -v[1], v[2]], line = span(c), wire = c.p("line.wire");
  const high = [...cells.map((y, phase): Conductor => ({ id: "wire", phase, r: wire, line: [[gx, y + gy, gz], [ox, y, oz], turned(line.live[2 * phase]!.line[0]!)] })), ...line.live.map((w) => ({ ...w, line: w.line.map(turned) }))];
  return { tubes, taps, star, high, strings: line.strings.map((s) => ({ from: turned(s.from), to: turned(s.to) })), earth: line.earth.map((w) => ({ ...w, line: w.line.map(turned) })).filter((w) => w.line[0]![1] > 0) };
}
