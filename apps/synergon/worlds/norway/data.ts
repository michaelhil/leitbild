import { HALO, SIDE } from "./facts.ts"; const S = SIDE + 2 * HALO;
export type P = [number, number];
export interface House { ring: P[]; kind: string; /** A number of its own from where it stands, for what differs from house to house. */ no?: number; /** What is sold in it. */ shop?: string; /** The type of house and the region it belongs to, from the house rule to the drawing. */ type?: string; land?: string; levels?: number; ground: number; eave: number; ridge: number; mid: number; pitch: number; down?: number; sure: number; earth?: 1; stand?: number; shape?: ReturnType<typeof import("./boxes.ts").shapeOf> }
/** A road as the map draws it, as far as it comes near the square: `id` is the way it belongs to, `from` where on it this stretch starts, `long` the whole way, m. */
export interface Road { line: P[]; kind: string; id?: number; from?: number; long?: number; service?: string; surface?: string; width?: number; lanes?: number; speed?: number; oneway?: -1 | 1; round?: boolean; layer?: number; bridge?: 1; tunnel?: 1; lit?: boolean; /** Of a tunnel: the floor under each point, metres above the sea (NaN where none is known), and whether its first and last points are mouths. */ heights?: number[]; mouth?: [boolean, boolean] }
/** Everything that stands in a square and 100 m round it. */
export interface Place { base: number; frame: { e: number; n: number }; region: string; /** The house table's region (houses.toml) of the square itself; a house of another region carries its own. */ land?: string; cls: { N: number; rev: string[] }; houses: House[]; roads: Road[]; areas: { rings: P[][]; kind: string; broad: boolean; large: boolean; key: number; turn: number; /** Of a car park only: its longest side, the car park on its left. */ side?: [P, P]; /** A special place's quay (./quay.ts): paved. */ quay?: true }[]; lines: { line: P[]; kind: string; /** A wall of steel sheets that a special place tells of (./register.ts). */ told?: { height: number; colour: string } }[]; things: { p: P; kind: string }[]; trees: [number, number, number, number, number, number][]; low: [number, number, number, number][]; decks: import("./make.ts").Deck[]; water: import("./water.ts").Water; count: Record<string, number> }
/** A square's ground: steps of 2 cm from `base`, a point a metre, over the square and its 100 m; in 32 bits where the ground spans more than 16 can say (./make.ts). */
export interface Bed { steps: Int16Array | Int32Array; base: number }
/** Metres above the sea at a place in the square's own frame. */
/** The sea's edge, metres: below it the survey saw the sea's surface, and the ground falls away under it (`heightOn`). A road is held at it (./make.ts). */
export const SHORE = .6;
export const heightOn = ({ steps: H, base }: Bed, x: number, z: number) => { const u = Math.max(0, Math.min(S - 1.001, x + S / 2 - .5)), v = Math.max(0, Math.min(S - 1.001, z + S / 2 - .5)), i = u | 0, j = v | 0, p = u - i, q = v - j, k = j * S + i, h = ((H[k]! * (1 - p) + H[k + 1]! * p) * (1 - q) + (H[k + S]! * (1 - p) + H[k + S + 1]! * p) * q) / 50 + base; return h < SHORE ? h - (SHORE - h) * 4 : h; };   // the survey saw the sea's surface, not its bed: below it the ground falls away
let bed: Bed = { steps: new Int16Array(S * S), base: 0 };
export const setGround = (b: Bed) => { bed = b; };
/** Where this frame's middle lies on the national grid (UTM 33), so that chance drawn from a thing's place is the same in every square that sees it. */
export const FRAME = { e: 0, n: 0 }; export const setFrame = (f?: { e: number; n: number }) => { FRAME.e = f?.e ?? 0; FRAME.n = f?.n ?? 0; };
/** The ground of the square being built. */
export const ground = (x: number, z: number) => heightOn(bed, x, z);
