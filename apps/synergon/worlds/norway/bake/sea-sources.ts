// What each download of the sea says, as rows of the sea file's form (packages/sea/src/file/form.ts). Pure: text and objects in, rows out;
// ./sea.ts reads the files and cuts the areas into cells. Only what a source says: what it does not say is absent from a row, a value
// this script cannot read is counted in `notRead`, a row it leaves out is counted in `leftOut`. Fields that name who owns, runs or entered
// something are not taken.
import { seaFile } from "@leitbild/sea";
import type { Grid } from "./tiff.ts";
type At = seaFile.At; type Run = seaFile.Run; type Colour = seaFile.Colour;

/** The national grid (UTM 33 on GRS 80, EPSG:25833; the coastal administration's EPSG:32633 is the same to within a metre) to longitude
 * and latitude in degrees: Krüger's series the other way, good to a millimetre over the whole country. The shared `fromUtm` of
 * packages/street is metres off far from the zone's middle. */
export function degrees(e: number, n: number): [lon: number, lat: number] {
  const f = 1 / 298.257222101, m = f / (2 - f), A = 6378137 / (1 + m) * (1 + m ** 2 / 4 + m ** 4 / 64), xi = n / (0.9996 * A), eta = (e - 500000) / (0.9996 * A);
  const b = [m / 2 - 2 * m ** 2 / 3 + 37 * m ** 3 / 96, m ** 2 / 48 + m ** 3 / 15, 17 * m ** 3 / 480], d = [2 * m - 2 * m ** 2 / 3 - 2 * m ** 3, 7 * m ** 2 / 3 - 8 * m ** 3 / 5, 56 * m ** 3 / 15];
  let x = xi, y = eta; b.forEach((v, i) => { const k = 2 * (i + 1); x -= v * Math.sin(k * xi) * Math.cosh(k * eta); y -= v * Math.cos(k * xi) * Math.sinh(k * eta); });
  const chi = Math.asin(Math.sin(x) / Math.cosh(y)); let lat = chi; d.forEach((v, i) => { lat += v * Math.sin(2 * (i + 1) * chi); });
  return [15 + Math.atan2(Math.sinh(y), Math.cos(x)) * 180 / Math.PI, lat * 180 / Math.PI];
}
export const stepsAt = seaFile.stepsOf;
/** Points of the national grid (e, n, e, n, …) as a run in steps: each rounded once, a point that falls on the one before it left out,
 * and of a ring the point that only shuts it. */
export function runOf(grid: ArrayLike<number>, ring: boolean): Run {
  const out: Run = []; for (let k = 0; k < grid.length; k += 2) { const [lon, lat] = degrees(grid[k]!, grid[k + 1]!), x = Math.round(lon * seaFile.UNIT), y = Math.round(lat * seaFile.UNIT), m = out.length; if (m && out[m - 2] === x && out[m - 1] === y) continue; out.push(x, y); }
  if (ring) while (out.length > 2 && out[0] === out[out.length - 2] && out[1] === out[out.length - 1]) out.length -= 2; return out;
}

/** What the making counts. */
export class Tally {
  readonly in: Record<string, number> = {}; readonly stored: Record<string, number> = {}; readonly leftOut: Record<string, number | string> = {}; readonly notes: Record<string, number | string> = {}; private readonly no = new Map<string, number>();
  add(where: "in" | "stored" | "leftOut", what: string, n = 1) { const o = this[where] as Record<string, number>; o[what] = (o[what] ?? 0) + n; }
  notRead(field: string, value: unknown): undefined { const key = field + "\n" + String(value); this.no.set(key, (this.no.get(key) ?? 0) + 1); return undefined; }
  says(): seaFile.Says { const sort = <T>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)); return { in: sort(this.in), stored: sort(this.stored), leftOut: sort(this.leftOut), notRead: [...this.no].map(([k, n]): [string, string, number] => [k.split("\n")[0]!, k.split("\n")[1]!, n]).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0), notes: sort(this.notes) }; }
}
/** Without what the source does not say. */
const only = <T extends object>(row: T): T => Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined && v !== "" && !(Array.isArray(v) && !v.length) && !(typeof v === "object" && v !== null && !Array.isArray(v) && !Object.keys(v).length))) as T;
const word = (v: unknown): string | undefined => { if (typeof v !== "string") return undefined; const s = v.trim(); return s && s !== "Udefinert" ? s : undefined; };
const num = (v: unknown): number | undefined => typeof v === "number" && Number.isFinite(v) ? v : undefined;
const byPlace = (a: { at: At }, b: { at: At }) => a.at[1] - b.at[1] || a.at[0] - b.at[0];

// ---- GML, as the mapping authority's download service and the coastal administration's feature service write it
export interface Feature { type: string; props: Record<string, string>; /** Lines or rings on the national grid: e, n, e, n, … */ runs: number[][]; point?: [number, number] }
export function* features(gml: string): Generator<Feature> {
  for (const m of gml.matchAll(/<gml:featureMember>([\s\S]*?)<\/gml:featureMember>/g)) { const s = m[1]!, props: Record<string, string> = {};
    for (const p of s.matchAll(/<(?:ms|app):(\w+)>([^<]*)<\/(?:ms|app):\1>/g)) if (p[2]!.trim()) props[p[1]!] = p[2]!.trim().replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'");
    const numbers = (t: string) => t.trim().split(/\s+/).map(Number), runs = [...s.matchAll(/<gml:posList[^>]*>([^<]*)</g)].map((p) => numbers(p[1]!)), pos = /<gml:pos>([^<]*)</.exec(s);
    for (const r of runs) if (r.length % 2 || r.some((v) => !Number.isFinite(v))) throw new Error("a GML feature whose points are no pairs of numbers");
    yield { type: /<(?:ms|app):(\w+)[\s>]/.exec(s)?.[1] ?? "", props, runs, ...(pos ? { point: numbers(pos[1]!) as [number, number] } : {}) }; }
}
const ringsOf = (f: Feature) => f.runs.map((r) => runOf(r, true)).filter((r) => r.length >= 6), linesOf = (f: Feature) => f.runs.map((r) => runOf(r, false)).filter((r) => r.length >= 4);

// ---- fairways, traffic areas (the coastal administration)
export function fairways(gml: string, t: Tally): seaFile.Fairway[] {
  const out: seaFile.Fairway[] = []; for (const f of features(gml)) { t.add("in", "fairway lines"); const nr = Number(f.props.farlednummer), kind = f.props.farledtype === "Hovedled" ? "main" : f.props.farledtype === "Biled" ? "side" : t.notRead("farledtype", f.props.farledtype), lines = linesOf(f);
    if (!kind || !Number.isInteger(nr) || !lines.length) { t.add("leftOut", "fairway lines without number, kind or line"); continue; } out.push(only({ nr, name: f.props.farlednavn, kind, lines })); t.add("stored", "fairway lines"); }
  return out.sort((a, b) => a.nr - b.nr || a.lines[0]![1]! - b.lines[0]![1]! || a.lines[0]![0]! - b.lines[0]![0]!);
}
const byRing = (a: seaFile.Area, b: seaFile.Area) => (a.name ?? "") < (b.name ?? "") ? -1 : (a.name ?? "") > (b.name ?? "") ? 1 : a.rings[0]![1]! - b.rings[0]![1]! || a.rings[0]![0]! - b.rings[0]![0]! || a.rings[0]!.length - b.rings[0]!.length;
/** The parts of the traffic separation schemes, with each lane's flow (see `flowOf`). */
export function schemes(gml: string, t: Tally): { lanes: seaFile.Lane[]; separations: seaFile.Scheme[]; precaution: seaFile.Area[] } {
  const all = [...features(gml)].map((f) => ({ f, kind: f.props.objekttype, scheme: f.props.tss_navn ?? "" })), lanes: seaFile.Lane[] = [], separations: seaFile.Scheme[] = [], precaution: seaFile.Area[] = [];
  for (const { f, kind, scheme } of all) { t.add("in", "separation scheme parts"); const rings = ringsOf(f); if (!rings.length) { t.add("leftOut", "separation scheme parts without an area"); continue; }
    if (kind === "Seilingsled") { const others = (k: string) => all.filter((o) => o.f !== f && o.scheme === scheme && o.kind === k).map((o) => o.f.runs), flow = flowOf(f.runs, others("Separasjonssone"), others("Seilingsled")); if (typeof flow === "string") t.add("leftOut", `lanes without a flow: ${flow}`);
      lanes.push(only({ scheme, rings, ...(typeof flow === "string" ? {} : { flow: flow.map((l) => runOf(l, false)) }) })); t.add("stored", "lanes"); }
    else if (kind === "Separasjonssone") { separations.push({ scheme, rings }); t.add("stored", "separation zones"); } else if (kind === "Aktsomhetsområde") { precaution.push({ name: scheme, rings }); t.add("stored", "precautionary areas"); } else { t.notRead("objekttype", kind); t.add("leftOut", "separation scheme parts of a kind not read"); } }
  const order = (a: seaFile.Scheme, b: seaFile.Scheme) => a.scheme < b.scheme ? -1 : a.scheme > b.scheme ? 1 : byRing(a, b); return { lanes: lanes.sort(order), separations: separations.sort(order), precaution };
}
/** A lane's border with what separates it from the opposite traffic, directed the way traffic runs: DERIVED from the rule that traffic
 * keeps the separation on its port side (COLREG rule 10: a scheme's lanes run so). The border is the lane's longest run of corners that
 * lie on the outline of a separation zone of its scheme or, where the scheme has a line and no zone, of another lane. All on the national
 * grid, in metres. A sentence instead where it cannot be told: the lane touches neither, or more than one. */
export function flowOf(lane: number[][], zones: number[][][], lanes: number[][][], reach = 1): number[][] | string {
  const ring = lane[0]!, n = ring.length / 2 - (ring[0] === ring[ring.length - 2] && ring[1] === ring[ring.length - 1] ? 1 : 0); if (lane.length !== 1 || n < 3) return "its area is not one plain ring";
  const off = (x: number, y: number, r: number[]) => { let best = Infinity; for (let k = 0; k + 3 < r.length; k += 2) { const ax = r[k]!, ay = r[k + 1]!, dx = r[k + 2]! - ax, dy = r[k + 3]! - ay, len = dx * dx + dy * dy, u = len ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len)) : 0, d = Math.hypot(x - ax - dx * u, y - ay - dy * u); if (d < best) best = d; } return best; };
  const touching = (others: number[][][]) => others.filter((o) => { let c = 0; for (let k = 0; k < n; k++) if (o.some((r) => off(ring[k * 2]!, ring[k * 2 + 1]!, r) <= reach)) c++; return c >= 2; });
  let beside = touching(zones); if (!beside.length) beside = touching(lanes); if (!beside.length) return "it touches no separation zone and no other lane"; if (beside.length > 1) return "it touches more than one";
  const on = Array.from({ length: n }, (_, k) => beside[0]!.some((r) => off(ring[k * 2]!, ring[k * 2 + 1]!, r) <= reach)); if (on.every(Boolean)) return "all of it lies on the other";
  // the longest run of corners on the border, round the ring
  let best: number[] = []; for (let s = 0; s < n; s++) { if (!on[s] || on[(s + n - 1) % n]) continue; const l: number[] = []; for (let k = s; on[k % n] && l.length < n; k++) l.push(k % n); if (l.length > best.length) best = l; } if (best.length < 2) return "it meets the other at single points only";
  let area = 0; for (let k = 0, j = n - 1; k < n; j = k++) area += ring[j * 2]! * ring[k * 2 + 1]! - ring[k * 2]! * ring[j * 2 + 1]!;
  // the lane lies to starboard of its border as traffic runs along it: round the lane clockwise
  if (area > 0) best.reverse(); return [best.flatMap((k) => [ring[k * 2]!, ring[k * 2 + 1]!])];
}
/** How the publisher's own reference routes run through the lanes: of the lanes with a flow, how many a route follows and how many a
 * route runs against. A leg counts, every 400 m of it, for the lane it lies in there. */
export function flowsAgainstRoutes(lanes: seaFile.Lane[], routes: seaFile.Route[], t: Tally) {
  const boxes = lanes.map((l) => seaFile.boxOf(l.rings)), votes = lanes.map(() => [0, 0] as [number, number]);
  for (const r of routes) for (const l of r.lines) for (let k = 0; k + 3 < l.length; k += 2) { const a: At = [l[k]!, l[k + 1]!], b: At = [l[k + 2]!, l[k + 3]!], pieces = Math.max(1, Math.ceil(seaFile.metres(a, b) / 400)), course = seaFile.bearing(a, b);
    for (let s = 0; s < pieces; s++) { const u = (s + .5) / pieces, mid: At = [Math.round(a[0] + (b[0] - a[0]) * u), Math.round(a[1] + (b[1] - a[1]) * u)]; lanes.forEach((lane, q) => { const box = boxes[q]!; if (!lane.flow || mid[0] < box[0] || mid[0] > box[2] || mid[1] < box[1] || mid[1] > box[3] || !seaFile.inside(lane.rings, mid)) return; const flow = seaFile.flowAt(lane, mid)!, d = Math.abs(((course - flow + 540) % 360) - 180); if (d < 45) votes[q]![0]++; else if (d > 135) votes[q]![1]++; }); } }
  const withFlow = lanes.filter((l) => l.flow).length; t.notes["lanes with a derived flow"] = withFlow; t.notes["lanes with a derived flow that a reference route follows"] = votes.filter((v) => v[0] > v[1]).length; t.notes["lanes with a derived flow that a reference route runs against"] = votes.filter((v) => v[1] > 0 && v[1] >= v[0]).length; t.notes["lanes with a derived flow that no reference route passes"] = votes.filter((v, q) => lanes[q]!.flow && !v[0] && !v[1]).length;
  return votes;
}
/** Areas with a name and, where the source gives one, the section of the regulation: service areas, two-way fairways, precautionary areas, anchorages. */
export function areas(gml: string, what: string, t: Tally, name: string, extra: Record<string, string> = {}): (seaFile.Ruled & seaFile.Area)[] {
  const out: seaFile.Ruled[] = []; for (const f of features(gml)) { t.add("in", what); const rings = ringsOf(f); if (!rings.length) { t.add("leftOut", `${what} without an area`); continue; }
    const words = only(Object.fromEntries(Object.entries(extra).map(([to, from]) => [to, /^-?\d+(\.\d+)?$/.test(f.props[from] ?? "") ? Number(f.props[from]) : f.props[from]]))) as Record<string, string | number>; out.push(only({ name: f.props[name], rule: f.props.forskriftsreferanse ?? f.props.forskrifts, rings, words })); t.add("stored", what); }
  return out.sort(byRing);
}
export function recommended(gml: string, t: Tally): seaFile.Line[] {
  const out: seaFile.Line[] = []; for (const f of features(gml)) { t.add("in", "recommended routes"); const lines = linesOf(f); if (!lines.length) { t.add("leftOut", "recommended routes without a line"); continue; } out.push(only({ name: f.props.omraadenav, lines, words: only({ scheme: f.props.tss_navn, rule: f.props.forskrifts }) as Record<string, string> })); t.add("stored", "recommended routes"); }
  return out.sort((a, b) => (a.name ?? "") < (b.name ?? "") ? -1 : (a.name ?? "") > (b.name ?? "") ? 1 : a.lines[0]![1]! - b.lines[0]![1]!);
}
export function pilot(gml: string, t: Tally): seaFile.Point[] {
  const out: seaFile.Point[] = []; for (const f of features(gml)) { t.add("in", "pilot boarding places"); if (!f.point) { t.add("leftOut", "pilot boarding places without a position"); continue; } out.push(only({ at: stepsAt(...degrees(f.point[0], f.point[1])), name: f.props.losbordingsfelt, words: only({ limit: f.props.merknad_begrensning, note: f.props.merknad2, area: f.props.sjotrafikkomraade }) as Record<string, string> })); t.add("stored", "pilot boarding places"); }
  return out.sort(byPlace);
}
/** The coastal administration's reference routes: way points, validity, the limits it words. Legs' widths and way points' names are left. */
export function routes(list: { routenumber: string; fullname?: string; validityperiodstart?: string; validityperiodstop?: string; otherRouteLimitations?: string | null }[], bodies: { waypoints?: { waypoint?: { position?: { lat?: number; lon?: number } }[] }; extensions?: { any?: { routeNumber?: string }[] }; routeInfo?: { vesselVoyage?: string } }[], t: Tally): seaFile.Route[] {
  const body = new Map(bodies.map((b) => [b.routeInfo?.vesselVoyage ?? b.extensions?.any?.[0]?.routeNumber ?? "", b])), out: seaFile.Route[] = [];
  for (const r of list) { t.add("in", "reference routes"); const points = (body.get(r.routenumber)?.waypoints?.waypoint ?? []).map((w) => w.position).filter((p): p is { lat: number; lon: number } => typeof p?.lat === "number" && typeof p.lon === "number"); if (points.length < 2) { t.add("leftOut", "reference routes without way points"); continue; }
    const line: Run = []; for (const p of points) { const [x, y] = stepsAt(p.lon, p.lat), m = line.length; if (!m || line[m - 2] !== x || line[m - 1] !== y) line.push(x, y); }
    out.push(only({ nr: r.routenumber, name: r.fullname, from: r.validityperiodstart?.slice(0, 10), to: r.validityperiodstop?.slice(0, 10), limits: r.otherRouteLimitations ?? undefined, lines: [line] })); t.add("stored", "reference routes"); }
  return out.sort((a, b) => a.nr < b.nr ? -1 : a.nr > b.nr ? 1 : 0);
}

// ---- marks and lights (the coastal administration's register of aids to navigation)
type Props = Record<string, unknown>; interface Geo { geometry: { type: string; coordinates: unknown } | null; properties: Props }
const COLOUR: Record<string, Colour> = { Hvit: "white", Rød: "red", Grønn: "green", Gul: "yellow", Svart: "black", Sort: "black", Oransje: "orange", Blå: "blue" };
const ROLE: [RegExp, NonNullable<seaFile.Mark["role"]>][] = [[/^Styrbord/, "starboard"], [/^Babord/, "port"], [/^Nordkardinal/, "north"], [/^Østkardinal/, "east"], [/^Sørkardinal/, "south"], [/^Vestkardinal/, "west"], [/^(Isolert Fare|Frittliggende)/, "isolated danger"], [/^Spesial/, "special"], [/^Senterled/, "safe water"], [/^Andre/, "other"]];
const SECTOR: Record<string, "white" | "red" | "green"> = { W: "white", R: "red", G: "green" };
/** The four sets of marks as one list, each light with its sectors. `sets`: the service's layers by the names ./sea-fetch.ts gives them. */
export function marks(sets: { lights: Geo[]; floodlit: Geo[]; fixed: Geo[]; floating: Geo[]; sectors: Geo[] }, t: Tally): seaFile.Mark[] {
  const out: seaFile.Mark[] = [], byId = new Map<string, seaFile.Mark>(), colour = (field: string, v: unknown) => { const w = word(v); return w === undefined ? undefined : COLOUR[w] ?? t.notRead(field, w); };
  const one = (g: Geo, what: string, set: seaFile.Mark["set"]) => { const floating = set === "floating", lit = set === "light" || set === "floodlit"; t.add("in", what); const p = g.properties, c = g.geometry?.type === "Point" ? g.geometry.coordinates as number[] : undefined;
    if (!c || typeof c[0] !== "number" || typeof c[1] !== "number") { t.add("leftOut", `${what} without a position`); return; } if (/Slukket|Slettet/.test(String(p.s57_status ?? ""))) { t.add("leftOut", `${what} the register marks as put out or removed`); return; }
    const kinds = [word(p.sjomerke_type), word(p.type_id)].filter((w): w is string => !!w && w !== "Lyktefundament"), role = kinds.map((w) => ROLE.find(([re]) => re.test(w))?.[1]).find((r) => r) ?? (kinds.length ? t.notRead("type_id", kinds[0]) : undefined);
    const top = word(p.toppmerke_type) === "Ingen" ? undefined : word(p.toppmerke_type), range = only({ white: num(p.rekkevidde_hvit) || undefined, red: num(p.rekkevidde_rod) || undefined, green: num(p.rekkevidde_gronn) || undefined, yellow: num(p.rekkevidde_gul) || undefined });
    const light: seaFile.Light | undefined = lit ? only({ says: word(p.karakter) ?? word(p.lys_karakter) ?? "", type: word(p.lys_type), colour: colour("lys_farge", p.lys_farge), height: num(p.lys_hoyde), range, direction: num(p.retningslys_retning) }) : undefined; if (light && !light.says) { t.notRead("karakter", p.karakter); light.says = ""; }
    const mark: seaFile.Mark = only({ at: stepsAt(c[0], c[1]), nr: word(p.sjomerke_nr), name: word(p.navn), place: word(p.sted), set, kind: word(p.klasse)?.split(" - ")[0], role, shape: floating ? word(p.boye_form) : undefined,
      colours: [colour("farge_1", p.farge_1), colour("farge_2", p.farge_2), colour("farge_3", p.farge_3)].filter((v): v is Colour => !!v), top, pointer: top && /viser/i.test(top) ? num(p.toppmerke_retning) : undefined, reflector: colour("refleks_farge", p.refleks_farge), radar: p.radar_reflektor === "Ja" ? true as const : undefined, light });
    out.push(mark); t.add("stored", what); if (typeof p.globalid === "string") byId.set(p.globalid, mark); };
  for (const g of sets.lights) one(g, "lights", "light"); for (const g of sets.floodlit) one(g, "floodlit marks", "floodlit"); for (const g of sets.fixed) one(g, "fixed marks", "fixed"); for (const g of sets.floating) one(g, "floating marks", "floating");
  // sectors: bearings of the light as seen from the ship, as the register gives them; its drawn sector areas serve as a check only
  let unlike = 0; const worst: string[] = [];
  for (const g of sets.sectors) { t.add("in", "light sectors"); const p = g.properties, mark = byId.get(String(p.fknavinst)), c = SECTOR[String(p.sektor_tekst)], from = num(p.retning_sektorlinje_1), to = num(p.retning_sektorlinje_2);
    if (!mark?.light) { t.add("leftOut", "light sectors whose light is not in the list"); continue; } if (!c) { t.notRead("sektor_tekst", p.sektor_tekst); t.add("leftOut", "light sectors of a colour not read"); continue; } if (from === undefined || to === undefined) { t.add("leftOut", "light sectors without both bearings"); continue; }
    const sector: [typeof c, number, number] = [c, Math.round(from * 100) / 100 % 360, Math.round(to * 100) / 100 % 360]; (mark.light.sectors ??= []).push(sector); t.add("stored", "light sectors");
    const ring = g.geometry?.type === "Polygon" ? (g.geometry.coordinates as number[][][])[0] ?? [] : [], far = ring.map((q) => stepsAt(q[0]!, q[1]!)).filter((q) => seaFile.metres(q, mark.at) > 50);
    if (far.length && far.some((q) => { const b = seaFile.bearing(q, mark.at); return !seaFile.inArc(b, sector[1] - 1.5, sector[2] + 1.5) && sector[1] !== sector[2]; })) { unlike++; if (worst.length < 12) worst.push(`${mark.nr ?? "?"} ${mark.name ?? ""} ${c} ${sector[1]}-${sector[2]}`); } }
  for (const m of out) m.light?.sectors?.sort((a, b) => a[1] - b[1] || a[2] - b[2]);
  t.notes["light sectors whose drawn area does not fit their bearings within 1.5 degrees"] = unlike; if (worst.length) t.notes["light sectors whose drawn area does not fit: the first of them"] = worst.join("; ");
  t.notes["lights with sectors"] = out.filter((m) => m.light?.sectors).length; t.notes["lights without sectors"] = out.filter((m) => m.light && !m.light.sectors).length; t.notes["lights without sectors and without a colour"] = out.filter((m) => m.light && !m.light.sectors && !m.light.colour).length;
  return out.sort((a, b) => byPlace(a, b) || (a.nr ?? "").localeCompare(b.nr ?? "") || a.set.localeCompare(b.set) || (a.kind ?? "").localeCompare(b.kind ?? ""));
}
export function racons(set: Geo[], t: Tally): seaFile.Point[] {
  const out: seaFile.Point[] = []; for (const g of set) { t.add("in", "racons"); const p = g.properties, c = g.geometry?.coordinates as number[] | undefined; if (!c) { t.add("leftOut", "racons without a position"); continue; } out.push(only({ at: stepsAt(c[0]!, c[1]!), name: word(p.navn), words: only({ nr: word(p.sjomerke_nr), morse: word(p.morsetegn)?.replace(/^Morsetegn /, ""), band: word(p.frekvens_band), every: word(p.responsintervall) }) as Record<string, string> })); t.add("stored", "racons"); } return out.sort(byPlace);
}
export function leading(sets: Geo[][], t: Tally): seaFile.Line[] {
  const out: seaFile.Line[] = []; for (const g of sets.flat()) { t.add("in", "leading lines"); const c = g.geometry?.type === "LineString" ? g.geometry.coordinates as number[][] : undefined; if (!c || c.length < 2) { t.add("leftOut", "leading lines without a line"); continue; } out.push(only({ lines: [c.flatMap((q) => [...stepsAt(q[0]!, q[1]!)])], words: only({ bearing: num(g.properties.retning_verdi) === undefined ? undefined : Math.round(num(g.properties.retning_verdi)! * 100) / 100, text: word(g.properties.beskrivelse) }) as Record<string, string | number> })); t.add("stored", "leading lines"); }
  return out.sort((a, b) => a.lines[0]![1]! - b.lines[0]![1]! || a.lines[0]![0]! - b.lines[0]![0]!);
}

// ---- ferry quays, ramps and links (the road authority's national road database; its grid is the national one)
interface RoadObject { id: number; egenskaper?: { navn: string; verdi: unknown }[]; geometri?: { wkt?: string }; relasjoner?: { foreldre?: { type: { id: number }; vegobjekter: number[] }[]; barn?: { type: { id: number }; vegobjekter: number[] }[] } }
const wkt = (s: string | undefined) => (s ?? "").match(/\(([^()]+)\)/g)?.map((part) => part.slice(1, -1).split(",").flatMap((p) => p.trim().split(/\s+/).slice(0, 2).map(Number))) ?? [];
const STATE: Record<string, string> = { Trafikkeres: "in use", Beredskapskai: "reserve", Nedlagt: "closed", "Ordinær drift": "in use", Reserveferjelem: "reserve" }, ROAD: Record<string, string> = { Riksvegferjesamband: "national road", Fylkesferjesamband: "county road", Kommuneferjesamband: "municipal road", "Privat ferjesamband": "private" }, SEASON: Record<string, string> = { Helårssamband: "all year", Sommersamband: "summer" };
export function ferries(quayObjects: RoadObject[], linkObjects: RoadObject[], rampObjects: RoadObject[], t: Tally): { quays: seaFile.Quay[]; ramps: seaFile.Ramp[]; links: seaFile.Link[] } {
  const field = (o: RoadObject, name: string) => o.egenskaper?.find((e) => e.navn === name)?.verdi, read = (table: Record<string, string>, f: string, v: unknown) => typeof v !== "string" ? undefined : table[v] ?? (/sambandsutvidelse/.test(v) ? "all year, more in summer" : t.notRead(f, v));
  const middle = (r: number[]): [number, number] => { let e = 0, n = 0; for (let k = 0; k < r.length; k += 2) { e += r[k]!; n += r[k + 1]!; } return [e / (r.length / 2), n / (r.length / 2)]; };
  const quays: seaFile.Quay[] = [], ramps: seaFile.Ramp[] = [], links: seaFile.Link[] = [];
  for (const o of quayObjects) { t.add("in", "ferry quays"); const point = wkt(field(o, "Geometri, punkt") as string | undefined)[0], area = wkt(field(o, "Geometri, flate") as string | undefined), any = wkt(o.geometri?.wkt)[0], at = point ?? (area[0] ? middle(area[0]) : any ? middle(any) : undefined);
    if (!at) { t.add("leftOut", "ferry quays without a position"); continue; } quays.push(only({ id: o.id, at: stepsAt(...degrees(at[0]!, at[1]!)), name: word(field(o, "Navn")), state: read(STATE, "Driftsstatus", field(o, "Driftsstatus")), ramps: num(field(o, "Antall ferjelemmer")), stop: word(field(o, "NSR_Stopplace_ID")), rings: area.map((r) => runOf(r, true)).filter((r) => r.length >= 6) })); t.add("stored", "ferry quays"); }
  const have = new Set(quays.map((q) => q.id));
  for (const o of rampObjects) { t.add("in", "ferry ramps"); const at = wkt(field(o, "Geometri, punkt") as string | undefined)[0] ?? wkt(o.geometri?.wkt)[0], quay = o.relasjoner?.foreldre?.find((r) => r.type.id === 64)?.vegobjekter.find((id) => have.has(id));
    if (!at || quay === undefined) { t.add("leftOut", !at ? "ferry ramps without a position" : "ferry ramps whose quay is not in the list"); continue; } ramps.push(only({ id: o.id, quay, at: stepsAt(...degrees(at[0]!, at[1]!)), state: read(STATE, "Driftsstatus", field(o, "Driftsstatus")), stop: word(field(o, "NSR_Quay_ID")), to: word(field(o, "Ferje til")) })); t.add("stored", "ferry ramps"); }
  for (const o of linkObjects) { t.add("in", "ferry links"); const lines = wkt(o.geometri?.wkt).map((l) => runOf(l, false)).filter((l) => l.length >= 4), named = o.relasjoner?.barn?.find((r) => r.type.id === 64)?.vegobjekter ?? [], known = named.filter((id) => have.has(id)).sort((a, b) => a - b);
    if (!lines.length) { t.add("leftOut", "ferry links without a line"); continue; } if (known.length < named.length) t.add("leftOut", "quays a ferry link names that are not in the list", named.length - known.length);
    links.push(only({ id: o.id, nr: num(field(o, "FDB_Ferjesambands_Id")), name: word(field(o, "Navn")), kind: read(ROAD, "Sambandstype", field(o, "Sambandstype")), season: read(SEASON, "Driftsstatus", field(o, "Driftsstatus")), quays: known, lines, words: only({ line: word(field(o, "NeTEx_id")) }) as Record<string, string> })); t.add("stored", "ferry links"); }
  const byId = (a: { id: number }, b: { id: number }) => a.id - b.id; return { quays: quays.sort(byId), ramps: ramps.sort(byId), links: links.sort(byId) };
}

// ---- the two level grids (the mapping authority)
/** A grid of metres over chart zero as the form's rows of centimetres: every value the grid has, none made. The file's own two other
 * layers (how sure a value is, and a flag) are left. */
export function levelsOf(g: Grid, what: string, t: Tally): seaFile.Levels {
  if (!g.points) throw new Error(`${what}: a grid whose values stand for areas, not points; this script reads the other kind`); const rows: number[][] = []; let n = 0, least = Infinity, most = -Infinity;
  for (let j = 0; j < g.down; j++) { let row: number[] | undefined; for (let i = 0; i < g.across; i++) { const v = g.at(i, j); if (v === undefined) { row = undefined; continue; } if (!row) rows.push(row = [j, i]); row.push(Math.round(v * 100)); n++; if (v < least) least = v; if (v > most) most = v; } }
  t.add("in", `${what}: places in the grid`, g.across * g.down); t.add("stored", `${what}: values`, n); t.notes[`${what}: from, to (metres over chart zero)`] = `${least.toFixed(2)}, ${most.toFixed(2)}`; t.notes[`${what}: the grid says of itself`] = `${g.says.Name ?? ""}; ${g.says.Description ?? ""}; ${g.says.Version ?? ""}`;
  // the grid's values stand at its lines of longitude and latitude (the file says its values are points), the first at its corner
  return { west: Math.round(g.west * seaFile.UNIT), north: Math.round(g.north * seaFile.UNIT), dLon: Math.round(g.dLon * seaFile.UNIT), dLat: Math.round(g.dLat * seaFile.UNIT), rows };
}
