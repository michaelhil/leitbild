// A house from what the maps say of it: its kind, height, roof and paint by rule (./character.ts), then measured as if it had been surveyed,
// so that the drawing reads the same numbers whether a rule or a survey gave them.
import { inside, measured, shapeOf } from "./boxes.ts"; import { CLASS, HOUSES, registerKind, type Cls } from "./character.ts"; import type { House, P } from "./data.ts"; import { SIDE, type HouseFact } from "./facts.ts"; import { hash, type Frame } from "./region.ts";
const OF: Record<string, string> = { church: "church", chapel: "church", cathedral: "church", barn: "barn", farm_auxiliary: "barn", cowshed: "barn", stable: "barn", sty: "barn", farm: "farmhouse", apartments: "flats3", dormitory: "flats3", boathouse: "boathouse", cabin: "cabin", static_caravan: "cabin", shed: "shed", garage: "shed", garages: "shed", carport: "shed", hut: "shed", roof: "shed", kiosk: "shed", greenhouse: "greenhouse", industrial: "hall", warehouse: "hall", manufacture: "hall", factory: "hall", hangar: "hall", service: "hall", sports_hall: "hall", commercial: "work", retail: "work", office: "work", hotel: "work", civic: "work", public: "work", school: "work", hospital: "work", kindergarten: "work", university: "work", college: "work", government: "work", train_station: "work", fire_station: "work", house: "house", detached: "house", semidetached_house: "house", terrace: "house", bungalow: "house" };
const VAGUE = new Set(["yes", "residential", "house", "detached", "semidetached_house", "commercial", "public", "civic"]), DRAWN: Record<string, string> = { church: "church", flats2: "apartments", flats3: "apartments", flats5: "apartments", house: "house", farmhouse: "farm", barn: "barn", shed: "shed", hall: "industrial", cabin: "cabin", boathouse: "boathouse", greenhouse: "greenhouse", fishery: "industrial" };
export interface Told { kind: string; eave: number; pitch: number; flat: boolean; paint?: string }
/** What a house is and how high: the map's own facts first, then the register's type, then the class of the place. `e`, `n`: its middle, national cm. */
export function rule(h: HouseFact, area: number, depth: number, cls: Cls, e: number, n: number): Told {
  const C = CLASS[cls], r = (k: number) => hash(e, n, k), reg = h.register ? registerKind(h.register) : undefined, own = OF[h.kind];
  let kind = (h.worship && area > 80 ? "church" : own) ?? reg ?? (h.kind === "residential" ? area < 250 ? "house" : "flats3" : area < 250 ? "house" : "work");
  if (reg && (h.kind === "yes" || h.kind === "residential" || !own || kind.startsWith("flats") && reg.startsWith("flats"))) kind = reg; else if (kind === "flats3" && h.kind === "apartments") kind = "flats";
  const homeLike = ["house", "farmhouse", "cabin", "boathouse", "church", "flats", "flats2", "flats3", "flats5"].includes(kind); if (area < HOUSES.alwaysShedBelow && kind !== "boathouse" || area < HOUSES.shedBelow && !homeLike && kind !== "fishery" && kind !== "greenhouse") kind = "shed";
  const of = (a: [number, number], k: number) => a[0] + Math.floor(r(k) * (a[1] - a[0] + 1 - 1e-9)), storeys = (l: number) => l * HOUSES.storeyBig + HOUSES.plinth, pitched = depth <= C.pitchedDepth && r(3) < C.pitchedShare, pitchIn = C.pitch[0] + (C.pitch[1] - C.pitch[0]) * r(4);
  let eave = 4, pitch = 30, flat = false, paint: string | undefined;
  switch (kind) {
    case "shed": eave = 2.3 + .4 * r(5); pitch = 15 + 10 * r(6); flat = area > 60 && r(7) < .6; break;
    case "cabin": eave = 2.9; pitch = 25 + 7 * r(4); break;
    case "boathouse": eave = HOUSES.boathouse.eave; pitch = HOUSES.boathouse.pitch; paint = r(8) < HOUSES.boathouse.red ? "#7a2e24" : r(9) < .6 ? "#e4e1d8" : "#c49a4a"; break;
    case "house": eave = area < 110 && r(5) < .55 ? 4 : 5.8; pitch = pitchIn; break;
    case "farmhouse": eave = 5.8; pitch = 33 + 7 * r(4); paint = r(8) < HOUSES.farmhouseWhite ? "#e4e1d8" : undefined; break;
    case "barn": eave = area > 300 ? 6 : 4.5; pitch = depth <= 24 ? 25 + 7 * r(4) : 12; paint = r(8) < HOUSES.barnRed ? "#7a2e24" : r(8) < HOUSES.barnRed + HOUSES.barnWhite ? "#e4e1d8" : "#8a8a86"; break;
    case "greenhouse": eave = 2.6; pitch = 25; paint = "#d9dedc"; break;
    case "church": eave = 7 + 2 * r(5); pitch = 45; paint = r(8) < (HOUSES.churchWhite[C.kind] ?? .8) ? "#eceae4" : "#9a958c"; break;
    case "hall": eave = 7 + 2 * r(5); pitch = 8; flat = depth > 25; break;
    case "fishery": eave = 6; pitch = 18; paint = r(8) < .5 ? "#7a2e24" : "#e4e1d8"; break;
    case "flats2": eave = storeys(2); pitch = 22 + 10 * r(4); flat = !pitched; break;
    case "flats3": eave = storeys(3 + (r(2) < .5 ? 1 : 0)); pitch = 20 + 8 * r(4); flat = !pitched; break;
    case "flats": eave = storeys(Math.max(3, of(C.flats, 2))); pitch = 20 + 8 * r(4); flat = !pitched; break;
    case "flats5": eave = storeys(of([5, Math.max(6, C.flats[1])], 2)); pitch = 20; flat = !pitched || r(6) < .5; break;
    default: eave = storeys(of(area < 120 ? [Math.min(2, C.work[0]), Math.min(3, C.work[1])] : C.work, 2)); pitch = pitchIn; flat = !pitched; }
  if (kind.startsWith("flats") && area < 250 && eave > storeys(3)) eave = storeys(3);   // flats on a plot of a house's size keep a walk-up's three storeys
  if (h.levels > 0) eave = h.levels * (area > 250 ? HOUSES.storeyBig : HOUSES.storey) + HOUSES.plinth; else if (h.height > 0) eave = h.roof === "flat" || flat ? h.height : h.height * .72;
  if (h.roof) { flat = h.roof === "flat"; if (!flat && h.roof !== "skillion") pitch = Math.max(pitch, 25); }
  return { kind, eave, pitch, flat, paint };
}
export interface Built extends House { rule: string; cls: Cls; mid2: P; size: number; paint?: string; posts?: number; halo?: 1 }
const nth = (a: number[], p: number) => a[Math.min(a.length - 1, Math.floor(p * a.length))]!;
/** `height`: metres above the sea at a national place. All is reckoned from the house's own first corner, so that every square that sees it gets the same house to the last bit. */
export function house(h: HouseFact, i: number, j: number, f: Frame, cls: (p: P) => Cls, height: (e: number, n: number) => number): Built | undefined {
  const E = h.ring[0]! + i * SIDE * 100, N = h.ring[1]! + j * SIDE * 100, ring: P[] = []; for (let k = 0; k < h.ring.length; k += 2) ring.push([(h.ring[k]! - h.ring[0]!) / 100, (h.ring[1]! - h.ring[k + 1]!) / 100]);
  let twice = 0, long = 0, ux = 1, uz = 0, mx = 0, mz = 0; ring.forEach((a, k) => { const b = ring[(k + 1) % ring.length]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]); twice += a[0] * b[1] - b[0] * a[1]; mx += a[0] / ring.length; mz += a[1] / ring.length; if (l > long) { long = l; ux = (b[0] - a[0]) / l; uz = (b[1] - a[1]) / l; } }); if (twice < 0) ring.reverse(); const size = Math.abs(twice) / 2; if (size < 1) return undefined;
  const vs = ring.map((p) => -p[0] * uz + p[1] * ux), lo = Math.min(...vs), hi = Math.max(...vs), ridgeAt = (lo + hi) / 2, half = (hi - lo) / 2, to = (p: P): P => [p[0] + E / 100 - f.e, p[1] + f.n - N / 100], e = Math.round(E + mx * 100), n = Math.round(N - mz * 100), class_ = cls(to([mx, mz])), told = rule(h, size, 2 * half, class_, e, n);
  const low = (x: number, z: number) => height(E / 100 + x, N / 100 - z), xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]), spots: P[] = [], step = Math.max(1, Math.sqrt(size / 4000)); for (let z = Math.floor(Math.min(...zs)) + .5; z < Math.max(...zs); z += step) for (let x = Math.floor(Math.min(...xs)) + .5; x < Math.max(...xs); x += step) if (inside(ring, x, z)) spots.push([x, z]); if (!spots.length) spots.push([mx, mz]);
  const under = spots.map((p) => low(...p)).sort((a, b) => a - b), base = nth(under, .1), tan = Math.tan(told.pitch * Math.PI / 180), top = (x: number, z: number) => { const g = low(x, z); if (!inside(ring, x, z)) return g; return Math.max(g, base + told.eave + (told.flat ? .25 : Math.min(9, Math.max(0, half - Math.abs(-x * uz + z * ux - ridgeAt)) * tan))); };
  const high = spots.map((p) => top(...p)).sort((a, b) => a - b), rise = spots.map((p) => top(...p) - low(...p)).sort((a, b) => a - b), stand = nth(rise, .5); let all = 0, steep = 0, sum = 0, cs = 0, sn = 0;
  for (const [x, z] of spots) { if (![[1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]].every(([a, b]) => inside(ring, x + a!, z + b!))) continue; const gx = (top(x + 1, z) - top(x - 1, z)) / 2, gz = (top(x, z + 1) - top(x, z - 1)) / 2, s = Math.hypot(gx, gz); all++; if (s > .2 && s < 1.6) { steep++; sum += s; const a = 2 * Math.atan2(gz, gx); cs += Math.cos(a) * s; sn += Math.sin(a) * s; } }
  const r2 = (v: number) => +v.toFixed(2), ground = r2(base), out: Built = { ring, kind: (VAGUE.has(h.kind) || told.kind === "church") && DRAWN[told.kind] ? DRAWN[told.kind]! : h.kind, rule: told.kind, no: Math.floor(hash(e, n, 77) * 1000), paint: told.paint, cls: class_, levels: h.levels || undefined, ground, stand: r2(stand), eave: r2(Math.max(nth(high, .12), stand > 1.5 ? nth(under, .5) + Math.min(2.3, .8 * stand) : -1e9) - base), ridge: r2(nth(high, .95) - base), mid: r2(nth(high, .5) - base), pitch: all > 5 && steep / all > .5 ? r2(sum / steep) : 0, down: all > 5 ? +(Math.atan2(sn, cs) / 2).toFixed(3) : undefined, sure: all > 5 ? r2(Math.hypot(cs, sn) / (sum || 1)) : 0, mid2: [e / 100 - f.e, f.n - n / 100], size };
  const shape = measured(shapeOf(ring), out, top, low), move = <T extends { at: P }>(p: T): T => ({ ...p, at: to(p.at) }); out.ring = ring.map(to); out.shape = { ...move(shape), wings: shape.wings?.map((w) => ({ ...move(w), body: move(w.body) })) };
  if (Math.abs(out.mid2[0]) > SIDE / 2 || Math.abs(out.mid2[1]) > SIDE / 2) out.halo = 1; return out;
}
