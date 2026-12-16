export type P = [number, number];
export interface House { ring: P[]; kind: string; levels?: number; ground: number; eave: number; ridge: number; mid: number; pitch: number; down?: number; sure: number; earth?: 1; stand?: number; odd?: 1; shop?: string; shape?: ReturnType<typeof import("./boxes.ts").shapeOf> }
export interface Road { line: P[]; kind: string; service?: string; surface?: string; width?: number; bridge?: 1; tunnel?: 1; lit?: boolean }
export interface Place { houses: House[]; roads: Road[]; areas: { ring: P[]; kind: string; leaf?: string }[]; lines: { line: P[]; kind: string }[]; things: { p: P; kind: string }[]; trees: [number, number, number, number, number][]; low: [number, number, number, number][]; far: import("./far.ts").Far }
const S = 2000; let H: Int16Array = new Int16Array(S * S), base = 0;
export const setGround = (a: Int16Array, from = 0) => { H = a; base = from; };
/** The heights as ground.bin carries them once unpacked, each row as steps from its first cell: added up in place, and returned. */
export const fromSteps = (a: Int16Array) => { for (let j = 0; j < S; j++) for (let i = 1; i < S; i++) a[j * S + i]! += a[j * S + i - 1]!; return a; };
/** The one ground: everything that stands, drives or flies asks here. Metres above the sea, from a 1 m grid. */
export const ground = (x: number, z: number) => { const u = Math.max(0, Math.min(S - 1.001, x + S / 2 - .5)), v = Math.max(0, Math.min(S - 1.001, z + S / 2 - .5)), i = u | 0, j = v | 0, p = u - i, q = v - j, k = j * S + i, h = ((H[k]! * (1 - p) + H[k + 1]! * p) * (1 - q) + (H[k + S]! * (1 - p) + H[k + S + 1]! * p) * q) / 50 + base; return h < .6 ? h - (.6 - h) * 4 : h; };   // the survey saw the water's surface, not its bed: below it the ground falls away
