// P4b: what each settlement class looks like, as tables. Numbers only; no place names. Every number is an estimate unless it says "measured".
// The class of a spot comes from the class field (class.ts, revised rule); the region from latitude and longitude bands.
export const CLASSES = ["none", "city", "town", "industry", "suburb_dense", "suburb_sparse", "village", "fishing_village", "hamlet", "farm", "cabin", "rural"] as const;
export type Cls = typeof CLASSES[number];
export interface Street { treeShare?: number /* share of streets that have street trees (whole street, by rule) */; pavement: number /* m each side, 0 none */; kerb: "granite" | "soft"; borders: [string, number][] /* plot fronts: fence, hedge, wall, open */; streetTrees: number /* m between street trees, 0 none */; poles: "wood" | "steel" | "none"; parkMin: number /* street width (m) from which cars stand at the kerb; 0 never */ }
export interface Class { kind: "city" | "town" | "village" | "fishing" | "farm" | "other"; flats: [number, number]; work: [number, number]; pitchedDepth: number; pitchedShare: number; pitch: [number, number]; street: Street; trees: number /* per ha outside forest, measured on the 1 m surface (Halden, Aurland) */; hedge: number /* share of small houses with a hedge along the front */; bushes: number /* per small house */ }
const S = (pavement: number, kerb: Street["kerb"], borders: [string, number][], streetTrees: number, poles: Street["poles"], parkMin: number): Street => ({ pavement, kerb, borders, streetTrees, poles, parkMin });
export const CLASS: Record<Cls, Class> = {
  //                kind       flats      work    pitched if depth <= ; share ; pitch     street: pavement kerb  plot fronts                                                    trees poles  kerb parking from        trees/ha hedge bushes
  city:            { kind: "city", flats: [4, 7], work: [4, 7], pitchedDepth: 20, pitchedShare: .55, pitch: [35, 48], street: { ...S(2.5, "granite", [["open", 1]], 12, "steel", 7.5), treeShare: .45 }, trees: 25, hedge: 0, bushes: 0 },
  town:            { kind: "town", flats: [2, 3], work: [2, 3], pitchedDepth: 20, pitchedShare: 1, pitch: [35, 45], street: { ...S(2, "granite", [["open", 55], ["fence", 20], ["hedge", 15], ["wall", 10]], 12, "steel", 7), treeShare: .25 }, trees: 36, hedge: .35, bushes: 2 },
  industry:        { kind: "other", flats: [3, 4], work: [1, 2], pitchedDepth: 0, pitchedShare: 0, pitch: [8, 12], street: S(0, "granite", [["open", 70], ["fence", 30]], 0, "steel", 0), trees: 15, hedge: 0, bushes: 0 },
  suburb_dense:    { kind: "town", flats: [3, 4], work: [2, 3], pitchedDepth: 16, pitchedShare: 1, pitch: [25, 38], street: S(0, "granite", [["hedge", 45], ["fence", 25], ["wall", 8], ["open", 22]], 0, "wood", 6.5), trees: 50, hedge: .55, bushes: 4 },
  suburb_sparse:   { kind: "town", flats: [2, 3], work: [2, 2], pitchedDepth: 16, pitchedShare: 1, pitch: [25, 38], street: S(0, "granite", [["hedge", 45], ["fence", 25], ["wall", 5], ["open", 25]], 0, "wood", 0), trees: 39, hedge: .5, bushes: 4 },
  village:         { kind: "village", flats: [2, 3], work: [2, 2], pitchedDepth: 18, pitchedShare: 1, pitch: [30, 42], street: S(0, "soft", [["fence", 30], ["open", 60], ["wall", 10]], 0, "wood", 0), trees: 29, hedge: .2, bushes: 2 },
  fishing_village: { kind: "fishing", flats: [2, 2], work: [2, 2], pitchedDepth: 16, pitchedShare: 1, pitch: [32, 42], street: S(0, "soft", [["open", 1]], 0, "wood", 0), trees: 3, hedge: 0, bushes: .5 },
  hamlet:          { kind: "village", flats: [2, 2], work: [1, 2], pitchedDepth: 18, pitchedShare: 1, pitch: [30, 42], street: S(0, "soft", [["open", 70], ["fence", 30]], 0, "wood", 0), trees: 20, hedge: .1, bushes: 2 },
  farm:            { kind: "farm", flats: [2, 2], work: [1, 2], pitchedDepth: 24, pitchedShare: 1, pitch: [28, 38], street: S(0, "soft", [["open", 1]], 0, "wood", 0), trees: 12, hedge: 0, bushes: 1 },
  cabin:           { kind: "other", flats: [2, 2], work: [1, 1], pitchedDepth: 14, pitchedShare: 1, pitch: [25, 32], street: S(0, "soft", [["open", 1]], 0, "wood", 0), trees: 20, hedge: 0, bushes: 1 },
  rural:           { kind: "other", flats: [2, 2], work: [1, 2], pitchedDepth: 22, pitchedShare: 1, pitch: [28, 38], street: S(0, "soft", [["open", 1]], 0, "wood", 0), trees: 12, hedge: 0, bushes: 1 },
  none:            { kind: "other", flats: [2, 3], work: [1, 2], pitchedDepth: 16, pitchedShare: 1, pitch: [28, 38], street: S(0, "soft", [["open", 1]], 0, "wood", 0), trees: 8, hedge: 0, bushes: 0 },
};
/** A cell's kind for the views: a suburb or industrial cell belongs to its settlement (city from 50,000 people in its cluster, else town). */
export const KIND_POP = { city: 50000, town: 1500, village: 200 };   // village: SSB's tettsted, 200 residents (class.ts RULE.village); below it a farmyard belongs to no settlement
/** Regions from latitude and longitude bands only. */
export const region = (lat: number, lon: number): "north" | "west" | "south" => lat >= 65 ? "north" : lon < 8.3 && lat < 65 ? "west" : "south";
// wall colours of small houses (sRGB, weight), roofs, and of big buildings, by region (paint sales and the trade's accounts, read loosely; the shares are guesses)
export const PALETTE = {
  north: { walls: [["#d8d4c8", 26], ["#7a2e24", 24], ["#c49a4a", 14], ["#cfc9b8", 8], ["#8c979b", 7], ["#5c6061", 6], ["#e2ddc9", 8], ["#4a3b30", 4], ["#6c7565", 3]], roofs: [["#2f3133", 7], ["#3d3f41", 3], ["#6e4136", 1]], blocks: [["#d6d1c4", 30], ["#c6bda8", 14], ["#9a9b98", 14], ["#b7bcba", 12], ["#8d5a45", 6]] },
  west: { walls: [["#e4e1d8", 46], ["#cfcabb", 12], ["#878886", 8], ["#74332a", 8], ["#c9b27c", 6], ["#5c6061", 6], ["#8c979b", 6], ["#4a3b30", 4], ["#bf9c58", 4]], roofs: [["#2b2d2f", 6], ["#3a3c3e", 4], ["#4d4a48", 2], ["#6e4136", 1]], blocks: [["#d6d1c4", 30], ["#c6bda8", 12], ["#9a9b98", 14], ["#b7bcba", 12], ["#a7a08f", 8]] },
  south: { walls: [["#d8d4c8", 30], ["#cfcabb", 12], ["#bf9c58", 10], ["#c9b27c", 8], ["#74332a", 11], ["#878886", 8], ["#5c6061", 6], ["#4a3b30", 6], ["#6c7565", 4], ["#8c979b", 5]], roofs: [["#3a3c3e", 4], ["#4d4a48", 2], ["#7b4434", 4], ["#8a4a36", 3]], blocks: [["#d6d1c4", 24], ["#c6bda8", 14], ["#b8a683", 10], ["#a98e6d", 8], ["#8d5a45", 10], ["#9a9b98", 12], ["#b7bcba", 9]] },
} as Record<string, { walls: [string, number][]; roofs: [string, number][]; blocks: [string, number][] }>;
// the building register's type codes (Matrikkelen "bygningstype"), by their first two or three digits
export const REGISTER: [RegExp, string][] = [
  [/^11[1-2]/, "house"], [/^113/, "farmhouse"], [/^1[23]\d/, "house"], [/^14[14]/, "flats2"], [/^14[25]/, "flats3"], [/^14[36]/, "flats5"], [/^15\d/, "flats3"], [/^16\d|^17\d/, "cabin"], [/^18[12]/, "shed"], [/^183/, "boathouse"], [/^19\d/, "house"],
  [/^2[123]\d/, "hall"], [/^241|^249/, "barn"], [/^243/, "greenhouse"], [/^24[4-8]/, "fishery"], [/^3\d\d/, "work"], [/^4[1-3]\d/, "hall"], [/^44\d/, "work"], [/^5\d\d/, "work"], [/^6[1-2]\d/, "work"], [/^65\d/, "hall"], [/^6[46]\d/, "work"], [/^671/, "church"], [/^67[2-9]/, "work"], [/^[78]\d\d/, "work"],
];
export const registerKind = (code: number) => { const s = String(code); for (const [re, k] of REGISTER) if (re.test(s)) return k; return undefined; };
export const HOUSES = {
  storey: 2.7, storeyBig: 3.1, plinth: .4, shedBelow: 60, alwaysShedBelow: 35,
  barnRed: .72, barnWhite: .18, farmhouseWhite: .7, churchWhite: { village: 1, fishing: 1, farm: 1, other: .9, town: .6, city: .3 } as Record<string, number>,
  boathouse: { eave: 2.6, pitch: 38, red: .55, posts: 1.4 /* m above the sea on posts, fishing villages */ },
};
export const TREE = {
  // forest from SR16 (8 m pixels): crown radius by height, trees per pixel = cover x 64 / crown area; heights SR16 mean x 0.75..1.25
  crown: (h: number) => Math.max(1.2, .14 * h + .9), steepest: 1.0 /* rise over run: no tree steeper than 45 degrees */, rockSteep: .55 /* open land (N50) steeper than 29 degrees is bare rock */,
  // the map's forest where SR16 has none: thin forest, height from latitude and height above the sea (P4 rule)
  thin: .3, tall: (lat: number, up: number) => Math.max(5, Math.min(24, 23 - 1.3 * (lat - 58) - up / 100)),
  // single trees outside forest: kinds by class (leaf, birch, spruce, pine)
  mix: { city: [.8, .15, .05, 0], town: [.55, .3, .1, .05], suburb_dense: [.45, .3, .15, .1], suburb_sparse: [.4, .3, .18, .12], village: [.45, .4, .1, .05], fishing_village: [.1, .9, 0, 0], farm: [.6, .3, .1, 0] } as Record<string, number[]>,
  street: { height: [8, 12], off: 1.6 }, yard: { height: [12, 17] /* one big tree by a farmhouse */ },
};
export const SHORE = { quayKinds: ["city", "town"] as string[], quayReach: 18 /* m from a building to the water */, quayHeight: 1.6, pier: { every: 1, length: [8, 16], width: 1.8 }, racks: { share: .35 /* of the hundred-metre cells of a fishing village that have room */, length: 18 } };
export const FARM = { wallRegions: ["west"] as string[], wallShare: .7 /* of field edges in the west */ };
