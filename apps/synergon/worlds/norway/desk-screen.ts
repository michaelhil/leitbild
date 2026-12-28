// The two screens before whoever sits in a body's foremost cab (./bodies.ts). What stands on them the page round this one says, in rows: a word, its figure, what goes with it, and the lamps
// of a signal as they burn. Nothing is worked out here, and a screen nobody says anything of stays dark. Where the screens are the model says (S_cab_front_screen_left, _right).
import * as THREE from "three"; import type { Colour } from "./course.ts";

export interface Row { says: string; is: string; more?: string; /** From the top down, and of each one letter: d dark, l lit, b blinks. */ lamps?: { colours: Colour[]; lit: string }; /** It asks for the eye. */ marked?: true; /** Its figure goes dim and comes back, once a second. */ flashes?: true; /** Its `more` asks for the eye: it is written as what is marked, and goes dim and comes back with what flashes. */ warns?: true }
export type Desk = [left: Row[], right: Row[]];
const text = (v: unknown, most: number): v is string => typeof v === "string" && v.length <= most, LAMPS: ReadonlySet<unknown> = new Set<Colour>(["red", "yellow", "green"]);
function row(v: unknown): v is Row {
  const r = v as Partial<Row> | null; if (!r || typeof r !== "object" || !text(r.says, 60) || !text(r.is, 60) || r.more !== undefined && !text(r.more, 60) || r.marked !== undefined && r.marked !== true || r.flashes !== undefined && r.flashes !== true || r.warns !== undefined && r.warns !== true) return false;
  return r.lamps === undefined || !!r.lamps && Array.isArray(r.lamps.colours) && r.lamps.colours.length > 0 && r.lamps.colours.length < 6 && r.lamps.colours.every((c) => LAMPS.has(c)) && typeof r.lamps.lit === "string" && /^[dlb]+$/.test(r.lamps.lit) && r.lamps.lit.length === r.lamps.colours.length;
}
/** What a message says stands on the screens, or nothing where it says nothing of them or not in this form. */
export function deskIn(data: unknown): Desk | undefined { const d = (data as { eye?: { desk?: unknown } }).eye?.desk; return Array.isArray(d) && d.length === 2 && d.every((s) => Array.isArray(s) && s.length < 5 && s.every(row)) ? d as Desk : undefined; }

/** Where the row `i` of `n` begins, as a part of the screen's height, each `ROW` high: the first two above the heads of the levers, which stand before the middle of the screens, and the third under them. */
export const ROW = .25; export const topOf = (i: number, n: number): number => n < 4 && i === 2 ? 1 - ROW : i * ROW;
/** Points of a painted screen along its width; the figures' and words' heights in a row, and the edge, as parts of its height and of its width. */
const WIDE = 768, FIGURE = .47, WORD = .235, EDGE = .05;
const INK = { ground: "#0b0f12", line: "#2c353b", word: "#aab4b9", figure: "#f1f3f2", marked: "#ffc94d", board: "#1c2227", out: "#343d43", red: "#ff3b30", yellow: "#ffc400", green: "#25d366" } as const;
class Pane {
  private readonly paint = document.createElement("canvas"); private readonly map: THREE.CanvasTexture; private was = "";
  constructor(at: readonly THREE.Object3D[]) {
    const all: THREE.Mesh[] = []; for (const o of at) o.traverse((m) => { if (m instanceof THREE.Mesh) all.push(m); }); const g = all[0]!.geometry as THREE.BufferGeometry; g.computeBoundingBox();
    const { x, y, z } = g.boundingBox!.getSize(new THREE.Vector3()), [, high, wide] = [x, y, z].sort((p, q) => p - q) as [number, number, number]; this.paint.width = WIDE; this.paint.height = Math.round(WIDE * high / wide);
    this.map = new THREE.CanvasTexture(this.paint); this.map.colorSpace = THREE.SRGBColorSpace; this.map.flipY = false; this.map.anisotropy = 8; const look = new THREE.MeshBasicMaterial({ map: this.map, fog: false, toneMapped: false }); for (const m of all) { m.material = look; m.castShadow = m.receiveShadow = false; } this.show([], true);
  }
  /** `on`: whether what blinks burns now. */
  show(rows: readonly Row[], on: boolean) {
    const blinks = rows.some((r) => r.flashes || r.warns || r.lamps?.lit.includes("b")), now = JSON.stringify([rows, blinks && on]); if (now === this.was) return; this.was = now;
    const { width: w, height: h } = this.paint, g = this.paint.getContext("2d")!, each = h * ROW, edge = w * EDGE; g.fillStyle = INK.ground; g.fillRect(0, 0, w, h); g.textBaseline = "alphabetic";
    const fit = (s: string, size: number, weight: number, room: number) => { g.font = `${weight} ${size}px system-ui, sans-serif`; const long = g.measureText(s).width; if (long > room) g.font = `${weight} ${size * room / long}px system-ui, sans-serif`; return Math.min(long, room); };
    rows.forEach((r, i) => {
      const top = h * topOf(i, rows.length); let left = edge; if (i) { g.fillStyle = INK.line; g.fillRect(edge, top - 1, w - 2 * edge, 2); }
      if (r.lamps) { const n = r.lamps.colours.length, d = Math.min(each * .84 / n, each * .34), long = d * n, y0 = top + (each - long) / 2; g.fillStyle = INK.board; g.beginPath(); g.roundRect(left, y0, d, long, d / 2); g.fill(); r.lamps.colours.forEach((c, k) => { const s = r.lamps!.lit[k]; g.fillStyle = s === "l" || s === "b" && on ? INK[c] : INK.out; g.beginPath(); g.arc(left + d / 2, y0 + d * (k + .5), d * .36, 0, 2 * Math.PI); g.fill(); }); left += each * .34 + edge * .7; }
      const room = w - edge - left; g.textAlign = "left"; g.fillStyle = INK.word; fit(r.says, each * WORD, 500, room); g.fillText(r.says, left, top + each * .33);
      let free = room; if (r.more) { g.textAlign = "right"; if (r.warns) g.fillStyle = on ? INK.marked : INK.line; const long = fit(r.more, each * WORD * 1.15, 500, room * .55); g.fillText(r.more, w - edge, top + each * .8); free -= long + edge * .6; }
      g.textAlign = "left"; g.fillStyle = r.flashes && !on ? INK.line : r.marked ? INK.marked : INK.figure; fit(r.is, each * FIGURE, 650, free); g.fillText(r.is, left, top + each * .8);
    });
    this.map.needsUpdate = true;
  }
}
/** The screens of one model; `part` finds a node of it by its name. */
export class DeskScreens {
  private readonly panes: Pane[];
  constructor(part: (id: string) => readonly THREE.Object3D[]) { this.panes = ["left", "right"].flatMap((side) => { const at = part(`S_cab_front_screen_${side}`); return at.length ? [new Pane(at)] : []; }); }
  show(desk: Desk | undefined, on: boolean) { this.panes.forEach((p, k) => p.show(desk?.[k] ?? [], on)); }
}
