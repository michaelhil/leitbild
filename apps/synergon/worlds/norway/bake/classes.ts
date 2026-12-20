// What kind of place every 100 m cell is, by one rule for the whole country, from the map alone. Four numbers of a cell and its eight neighbours
// decide: how much is built over, how many main buildings there are, how many of them are large, and how many people live in the settlement
// they belong to (buildings with at most 50 m between them, as the national statistics draw it). A cabin is nobody's home: it counts as a
// building, not as people, and where most main buildings are cabins it is cabin country, whatever lies beside it. No place name is read anywhere.
import { BUILDINGS } from "../facts.ts"; import { CLASSES } from "../character.ts";
export const RULE = {
  notMain: ["garage", "garages", "shed", "roof", "carport"], yesUnder: 25 /* m2 */, big: 400 /* m2 */,
  stock: ["barn", "farm_auxiliary", "cowshed", "stable", "sty", "silo", "greenhouse"],   // for animals, crops and machines: nobody lives there
  gap: 50, gapWide: 200, wideOver: 1500, wide: ["apartments", "residential", "industrial", "warehouse", "commercial", "office", "retail", "school", "hospital", "university", "college", "public", "civic", "kindergarten", "dormitory", "hotel"], persons: 2.2,
  city: { cover: .35, people: 50000 }, town: { cover: .20, people: 1500 }, industry: { big: .5, cover: .15, share: .5 }, suburbDense: { cover: .10, n: 6 }, suburb: { n: 2, edge: .5, people: 1500 }, village: { people: 200, n: 1 }, fishing: { shore: 10, near: 8 /* m */, share: .20 }, fields: { most: .5, some: .3 },
  farm: ["barn", "farm_auxiliary", "farm", "cowshed", "stable", "sty", "silo", "greenhouse"], cabin: ["cabin", "hut", "static_caravan"], industryKinds: ["industrial", "warehouse", "manufacture", "factory", "hangar", "storage_tank", "silo", "service", "transformer_tower"],
};
const flags = (list: string[]) => Uint8Array.from(BUILDINGS, (k) => list.includes(k) ? 1 : 0), NOT = flags([...RULE.notMain, ...RULE.stock]), WIDE = flags(RULE.wide), FARM = flags(RULE.farm), CABIN = flags(RULE.cabin), IND = flags(RULE.industryKinds);
/** All buildings of the country: middles in metres, footprints, kinds; `main` the ones that count, `home` the settlement each main one belongs to, `people` by settlement. */
export interface Built { n: number; e: Float64Array; north: Float64Array; area: Float32Array; kind: Uint8Array; main: Uint8Array; home: Int32Array; size: Int32Array; /** Of a settlement: its main buildings that are homes or work, cabins left out. */ lived: Int32Array; near: (e: number, n: number, reach: number) => number }
export function settle(raw: Int32Array): Built {
  const n = raw.length / 4, e = new Float64Array(n), north = new Float64Array(n), area = new Float32Array(n), kind = new Uint8Array(n), main = new Uint8Array(n), home = new Int32Array(n); for (let k = 0; k < n; k++) { e[k] = raw[k * 4]! / 100; north[k] = raw[k * 4 + 1]! / 100; area[k] = raw[k * 4 + 2]! / 10; kind[k] = raw[k * 4 + 3]!; main[k] = NOT[kind[k]!] || kind[k] === 0 && area[k]! < RULE.yesUnder ? 0 : 1; home[k] = k; }
  // main buildings by hundred-metre cell, as lists in one array
  const cell = (x: number, y: number) => Math.floor(y / 100) * 20000 + Math.floor(x / 100) + 2000, keys = new Float64Array(n), idx = new Uint32Array(n); let m = 0; for (let k = 0; k < n; k++) if (main[k]) idx[m++] = k; const list = idx.subarray(0, m); for (const k of list) keys[k] = cell(e[k]!, north[k]!); list.sort((a, b) => keys[a]! - keys[b]! || a - b); const at = new Map<number, number>(); for (let i = m - 1; i >= 0; i--) at.set(keys[list[i]!]!, i);
  const root = (k: number) => { while (home[k] !== k) k = home[k] = home[home[k]!]!; return k; }, round = (k: number) => Math.sqrt(area[k]! / Math.PI), far = (k: number) => WIDE[kind[k]!] || area[k]! > RULE.wideOver;
  const each = (x: number, y: number, reach: number, f: (k: number) => void) => { const c = cell(x, y); for (let b = -reach; b <= reach; b++) for (let a = -reach; a <= reach; a++) { const key = c + b * 20000 + a; for (let i = at.get(key) ?? m; i < m && keys[list[i]!] === key; i++) f(list[i]!); } };
  for (const k of list) each(e[k]!, north[k]!, 3, (o) => { if (o <= k) return; const gap = far(k) || far(o) ? RULE.gapWide : RULE.gap; if (Math.hypot(e[k]! - e[o]!, north[k]! - north[o]!) - round(k) - round(o) <= gap) { const p = root(k), q = root(o); if (p !== q) home[Math.max(p, q)] = Math.min(p, q); } });
  const size = new Int32Array(n), lived = new Int32Array(n); for (const k of list) { home[k] = root(k); size[home[k]!]!++; if (!CABIN[kind[k]!]) lived[home[k]!]!++; } for (let k = 0; k < n; k++) if (!main[k]) home[k] = -1;
  return { n, e, north, area, kind, main, home, size, lived, near: (x, y, reach) => { let best = -1, d = reach; each(x, y, Math.ceil((reach + 100) / 100), (o) => { const l = Math.hypot(e[o]! - x, north[o]! - y) - round(o); if (l < d || l === d && o < best) { d = l; best = o; } }); return best; } };
}
/** What lies round a settlement: anchors (a church, a school, a shop), buildings at the water, quays. */
export interface Round { anchors: Int32Array; shore: Int32Array; quays: Int32Array }
/** The classes of a field of cells: `i0`, `j0` its south-west cell (hundreds of metres), `w` x `h` cells. `fields` is the share of worked land in a cell and its neighbours; `folk`, if given, gets the people of the settlement each cell belongs to. */
export function classesOf(b: Built, inside: Uint32Array | number[], around: Round, i0: number, j0: number, w: number, h: number, fields: (c: number) => number, folk?: Float64Array): Uint8Array {
  const N = w * h, of = () => new Float64Array(N), cover = of(), count = of(), big = of(), industry = of(), people = of(), farm = of(), cabin = of(), any = of(), home = new Int32Array(N).fill(-1), homeSize = new Int32Array(N);
  for (const k of inside) { const i = Math.floor(b.e[k]! / 100) - i0, j = Math.floor(b.north[k]! / 100) - j0; if (i < -1 || j < -1 || i > w || j > h) continue; const c = j * w + i, own = i >= 0 && j >= 0 && i < w && j < h, K = b.kind[k]!; if (own) { cover[c] += b.area[k]!; any[c]++; if (FARM[K]) farm[c]++; if (CABIN[K]) cabin[c]++; } if (!b.main[k]) continue; const s = b.size[b.home[k]!]!; if (own) { count[c]++; if (b.area[k]! > RULE.big) { big[c]++; if (IND[K]) industry[c]++; } people[c] = Math.max(people[c]!, b.lived[b.home[k]!]! * RULE.persons); } for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const I = i + x, J = j + y; if (I < 0 || J < 0 || I >= w || J >= h) continue; const d = J * w + I; if (s > homeSize[d]! || s === homeSize[d] && b.home[k]! < home[d]!) { homeSize[d] = s; home[d] = b.home[k]!; } } }
  const round = (a: Float64Array, i: number, j: number, most = false) => { let s = 0; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const I = i + x, J = j + y; if (I < 0 || J < 0 || I >= w || J >= h) continue; const v = a[J * w + I]!; s = most ? Math.max(s, v) : s + v; } return s; }, out = new Uint8Array(N), no = (k: typeof CLASSES[number]) => CLASSES.indexOf(k);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { if (!round(any, i, j)) continue; const c = j * w + i, cv = round(cover, i, j) / 9 / 1e4, all = round(count, i, j), n = all / 9, large = round(big, i, j), p = round(people, i, j, true), f = fields(c), q = home[c]!, fa = round(farm, i, j), ca = round(cabin, i, j); let k: typeof CLASSES[number]; if (folk) folk[c] = p;
    if (all && large / all >= RULE.industry.big && cv >= RULE.industry.cover && round(industry, i, j) / large >= RULE.industry.share) k = "industry";
    else if (cv >= RULE.city.cover && p >= RULE.city.people) k = "city"; else if (cv >= RULE.town.cover && p >= RULE.town.people) k = "town";
    else if (f > RULE.fields.most && n < RULE.suburb.n) k = "farm";   // where most land is worked and homes are few it is farmland, whatever settlement it touches
    else if (ca > all / 2) k = "cabin";
    else if (p >= RULE.suburb.people && n >= RULE.suburb.n) k = cv >= RULE.suburbDense.cover && n >= RULE.suburbDense.n ? "suburb_dense" : "suburb_sparse"; else if (p >= RULE.suburb.people && n >= RULE.suburb.edge) k = "suburb_sparse";
    else if (p >= RULE.village.people && p < RULE.suburb.people && n >= RULE.village.n) k = q >= 0 && around.shore[q]! >= RULE.fishing.shore && around.shore[q]! >= RULE.fishing.share * b.size[q]! && around.quays[q]! > 0 ? "fishing_village" : q >= 0 && around.anchors[q]! > 0 ? "village" : "hamlet";
    else if (ca > 0 && ca >= fa) k = "cabin"; else k = fa > 0 || f >= RULE.fields.some ? "farm" : "rural"; out[c] = no(k); }
  return out;
}
export const PLACES = ["city", "town", "village", "fishing village", "farmland", "cabin area", "open country"] as const;
/** How many cells are of each kind of place. A suburb or an industrial cell belongs to its settlement, by the people in it; wild land and scattered houses count as none. */
export function countsOf(classes: ArrayLike<number>, folk: ArrayLike<number>, cells: Iterable<number>): number[] {
  const n = new Array<number>(PLACES.length - 1).fill(0); for (const c of cells) { const k = CLASSES[classes[c]!]!, p = folk[c]!, at = k === "city" ? 0 : k === "town" ? 1 : k === "industry" || k === "suburb_dense" || k === "suburb_sparse" ? p >= RULE.city.people ? 0 : p >= RULE.town.people ? 1 : 2 : k === "village" || k === "hamlet" ? 2 : k === "fishing_village" ? 3 : k === "farm" ? 4 : k === "cabin" ? 5 : -1; if (at >= 0) n[at]!++; } return n;
}
/** What kind of place a piece of land is: the kind most of its cells have. Where none has any nobody lives close together, and it is open country. */
export const placeOf = (counts: number[]): typeof PLACES[number] => { const most = Math.max(...counts); return most ? PLACES[counts.indexOf(most)]! : "open country"; };
