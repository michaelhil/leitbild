// Decks, hatches and the closed forecastle.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { lines, sectionAt, type Lines } from "./lib/lines.ts";
import { at, block, blocks, pair, sixes, wide, type Six } from "./lib/plain.ts";

/** The deck's plate between two places, as wide as the hull there. */
const plate = (c: Ctx, l: Lines, [from, to, z]: number[]): Mesh => {
  const k = c.kit, port = [from!, ...l.s.filter((s) => s > from! && s < to!), to!].map((s) => [s - l.mid, sectionAt(l, s).edge - c.p("deck.inset")] as Vec2);
  return k.translate(k.extrude([...port, ...port.slice().reverse().map(([x, y]) => [x, -y] as Vec2)], c.p("deck.thick")), [0, 0, z!]);
};
/** The same where the deck slopes from one height to another. */
const slope = (c: Ctx, l: Lines, [from, to, z0, z1]: number[]): Mesh => { const t = c.p("deck.thick"), half = Math.min(sectionAt(l, from!).edge, sectionAt(l, to!).edge) - c.p("deck.inset"); return wide(c, [[from!, z0!], [to!, z1!], [to!, z1! + t], [from!, z0! + t]], -half, half); };
/** A cover in panels, with the joints between them open. */
const panels = (c: Ctx, [a, b, p, q, e, f]: Six, n: number): Mesh[] => { const gap = c.p("hatch.gap"), each = (b - a + gap) / n; return Array.from({ length: n }, (_, i) => block(c, [a + i * each, a + (i + 1) * each - gap, p, q, e, f])); };
/** The posts at the ship's side under the ends of every bay of boxes. */
const frames = (c: Ctx, l: Lines): Mesh[] => { const [long, broad] = c.arr("deck.post") as number[], [length] = c.arr("cargo.box") as number[];
  return (c.arr("cargo.bays") as number[][]).flatMap(([s, base]) => [s!, s! + length! - long!].flatMap((a) => { const q = sectionAt(l, a + long! / 2); return q.deck < base! ? pair(c.kit, block(c, [a, a + long!, q.edge - broad!, q.edge, q.deck, base!])) : []; })); };

export const components: GroupModule["components"] = {
  C_deck: (c) => { const l = lines(c); return c.kit.part("deck_green", ...(c.arr("deck.plates") as number[][]).map((r) => plate(c, l, r)), ...(c.arr("deck.slopes") as number[][]).map((r) => slope(c, l, r)), ...blocks(c, "deck.stools"), ...frames(c, l)); },
  C_hatch_covers: (c) => c.kit.part("hatch_grey", ...sixes(c, "hatch.covers").flatMap((s, i) => panels(c, s, (c.arr("hatch.panels") as number[])[i]!))),
  C_forecastle(c) {
    const k = c.kit, l = lines(c), e = 2 / c.p("fore.full"), n = c.p("fore.steps"), rise = c.arr("fore.rise") as number[], pow = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
    const shell = k.loft((c.arr("fore.s") as number[]).map((s, i) => { const q = sectionAt(l, s), half = q.edge - c.p("fore.inset"); return Array.from({ length: n + 1 }, (_, j) => { const a = Math.PI * j / n; return [s - l.mid, half * pow(Math.cos(a)), q.deck + rise[i]! * pow(Math.sin(a))] as Vec3; }); }));
    const [long, high, out] = c.arr("fore.port") as number[], stations = c.arr("fore.s") as number[];
    /** How far to port the shell is at a place: its section there, between the two stations it lies between. */
    const shellAt = (s: number, z: number) => { let i = 0; while (i + 2 < stations.length && stations[i + 1]! <= s) i++; const f = Math.min(Math.max((s - stations[i]!) / (stations[i + 1]! - stations[i]!), 0), 1), q = sectionAt(l, s);
      const up = Math.min(Math.max((z - q.deck) / (rise[i]! + (rise[i + 1]! - rise[i]!) * f), 0), 1), a = Math.asin(Math.pow(up, 1 / e)); return (q.edge - c.p("fore.inset")) * pow(Math.cos(a)); };
    // a port is a thin plate that leans and turns with the shell
    const ports = (c.arr("fore.ports") as number[][]).flatMap(([s, z]) => { const y = shellAt(s! + long! / 2, z! + high! / 2), lean = Math.atan2(shellAt(s! + long! / 2, z!) - shellAt(s! + long! / 2, z! + high!), high!), turn = Math.atan2(shellAt(s! + long!, z! + high! / 2) - shellAt(s!, z! + high! / 2), long!);
      return pair(k, k.translate(k.rotate(k.rotate(k.translate(k.box(long!, out! * 2, high!), [0, 0, -high! / 2]), [1, 0, 0], lean), [0, 0, 1], turn), at(c, s! + long! / 2, y, z! + high! / 2))); });
    return [k.part("paint_white", shell), k.part("glass_dark", ...ports)];
  },
};
