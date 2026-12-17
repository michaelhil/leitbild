// The small map of Norway to pick a spot on. It is drawn from the same height tiles the ground is made of (land by its height with light from
// the north-west, water where the ground is at the sea's level) and from the table of names, so it needs nothing of its own.
import { HALF, lonLat, mercator, national } from "../../packages/ground/frame.ts"; import { tilesAt } from "../../packages/ground/heights.ts"; import { ACROSS, heightsOf } from "../../packages/ground/webp.ts"; import type { Table } from "./names.ts";
const FINEST = 12, COARSEST = 4, KEEP = 60;
/** From this level of the map on, places of a rank are named: city, town, village, suburb, quarter, hamlet, neighbourhood. */
const NAMED = [4, 6, 8.5, 10, 11, 10.5, 12];
const LAND: [number, number, number, number][] = [[0, 168, 186, 150], [150, 178, 192, 152], [500, 196, 198, 164], [900, 206, 200, 180], [1400, 222, 218, 208], [2400, 246, 246, 246]], SEA = [142, 172, 190] as const;
const tint = (h: number) => { let k = 1; while (k < LAND.length - 1 && LAND[k]![0] < h) k++; const a = LAND[k - 1]!, b = LAND[k]!, t = Math.max(0, Math.min(1, (h - a[0]) / (b[0] - a[0]))); return [1, 2, 3].map((i) => a[i]! + (b[i]! - a[i]!) * t) as [number, number, number]; };
/** One tile as a picture. `metres`: how far apart its points lie on the ground. */
export function shade(h: Float32Array, metres: number, out: Uint8ClampedArray) {
  const n = ACROSS, steep = 1 / (2 * metres) * Math.min(4, Math.max(1, metres / 60));   // on a coarse map hills are low against their width, so they are drawn steeper
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const c = j * n + i, v = h[c]!, o = c * 4; if (v <= 0) { out[o] = SEA[0]; out[o + 1] = SEA[1]; out[o + 2] = SEA[2]; out[o + 3] = 255; continue; }
    const dx = (h[c + (i < n - 1 ? 1 : 0)]! - h[c - (i ? 1 : 0)]!) * steep, dy = (h[c + (j < n - 1 ? n : 0)]! - h[c - (j ? n : 0)]!) * steep, light = (.5 * dx + .5 * dy + .707) / Math.hypot(dx, dy, 1), k = .55 + .64 * Math.max(0, light), [r, g, b] = tint(v); out[o] = r * k; out[o + 1] = g * k; out[o + 2] = b * k; out[o + 3] = 255; }
}
interface Tile { picture?: HTMLCanvasElement; none?: true; used: number }
export class Atlas {
  private x: number; private y: number; private z: number; private readonly tiles = new Map<string, Tile>(); private readonly read: ReturnType<typeof tilesAt>; private busy = 0; private asked = false; private clock = 0; private mark?: [number, number]; private readonly rows: { x: number; y: number; rank: number; name: string }[];
  /** `heights`: where the tiles lie; `pick` is told the place on the national grid somebody has pointed at. */
  constructor(readonly canvas: HTMLCanvasElement, heights: string, table: Table, private readonly pick: (east: number, north: number) => void) {
    this.read = tilesAt(heights); this.rows = table.places.map((p) => { const [x, y] = mercator(p[2], p[3]); return { x, y, rank: p[1], name: p[5] }; }).sort((a, b) => a.rank - b.rank); [this.x, this.y] = mercator(400_000, 7_100_000); this.z = COARSEST; this.hands(); new ResizeObserver(() => { const r = devicePixelRatio; canvas.width = canvas.clientWidth * r; canvas.height = canvas.clientHeight * r; this.whole(); }).observe(canvas);
  }
  /** Pixels of the screen in a Mercator metre. */
  private get scale() { return 256 * 2 ** this.z / (2 * HALF); }
  /** The smallest level that shows the whole country, once the canvas has its size. */
  private whole() { if (this.z === COARSEST) { const [, south] = mercator(300_000, 6_440_000), [, north] = mercator(900_000, 7_950_000), [west] = mercator(-80_000, 6_800_000), [east] = mercator(1_120_000, 7_800_000); this.z = Math.max(COARSEST - 1, Math.log2(Math.min(this.canvas.clientHeight / (north - south), this.canvas.clientWidth / (east - west)) * 2 * HALF / 256)); this.x = (west + east) / 2; this.y = (north + south) / 2; } this.draw(); }
  /** Shows a place on the national grid and marks it. */
  show(east: number, north: number, z = Math.max(this.z, 11)) { [this.x, this.y] = mercator(east, north); this.mark = [this.x, this.y]; this.z = Math.min(FINEST + 2, z); this.draw(); }
  private move(dx: number, dy: number) { this.x -= dx / this.scale; this.y += dy / this.scale; this.draw(); }
  private zoom(by: number, px: number, py: number) { const z = Math.max(COARSEST - 1, Math.min(FINEST + 2, this.z + by)), w = px - this.canvas.clientWidth / 2, h = py - this.canvas.clientHeight / 2, a = this.scale; this.z = z; const b = this.scale; this.x += w / a - w / b; this.y -= h / a - h / b; this.draw(); }
  /** One finger or the mouse moves the map, two fingers or the wheel change its scale, a tap picks. */
  private hands() {
    const c = this.canvas, down = new Map<number, [number, number]>(); let moved = 0; c.style.touchAction = "none"; const at = (e: PointerEvent): [number, number] => [e.offsetX, e.offsetY];
    c.addEventListener("pointerdown", (e) => { c.setPointerCapture(e.pointerId); if (!down.size) moved = 0; down.set(e.pointerId, at(e)); });
    c.addEventListener("pointermove", (e) => { const was = down.get(e.pointerId); if (!was) return; const now = at(e), other = [...down].find(([k]) => k !== e.pointerId)?.[1]; moved += Math.hypot(now[0] - was[0], now[1] - was[1]); down.set(e.pointerId, now); if (other) this.zoom(Math.log2(Math.max(8, Math.hypot(now[0] - other[0], now[1] - other[1])) / Math.max(8, Math.hypot(was[0] - other[0], was[1] - other[1]))), (now[0] + other[0]) / 2, (now[1] + other[1]) / 2); else this.move(now[0] - was[0], now[1] - was[1]); });
    const up = (e: PointerEvent) => { const p = down.get(e.pointerId); down.delete(e.pointerId); if (!p || down.size || moved > 6 || e.type !== "pointerup") return; const x = this.x + (p[0] - c.clientWidth / 2) / this.scale, y = this.y - (p[1] - c.clientHeight / 2) / this.scale; this.mark = [x, y]; this.draw(); this.pick(...national(...lonLat(x, y))); }; c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up);
    c.addEventListener("wheel", (e) => { e.preventDefault(); this.zoom(-Math.max(-100, Math.min(100, e.deltaY)) / 250, e.offsetX, e.offsetY); }, { passive: false });
  }
  draw() { if (this.asked) return; this.asked = true; requestAnimationFrame(() => { this.asked = false; this.paint(); }); }
  private paint() {
    const { canvas } = this, c = canvas.getContext("2d")!, r = devicePixelRatio, W = canvas.clientWidth, H = canvas.clientHeight, s = this.scale; if (!W || !H) return; this.clock++; c.setTransform(r, 0, 0, r, 0, 0); c.fillStyle = `rgb(${SEA})`; c.fillRect(0, 0, W, H); c.imageSmoothingQuality = "high";
    const level = Math.max(0, Math.min(FINEST, Math.round(this.z - 1 + Math.log2(r)))), left = this.x - W / 2 / s, top = this.y + H / 2 / s, want: [string, number][] = [];
    // the coarser tiles first, so that a finer one still on its way leaves no hole
    for (const z of [level - 3, level - 1, level]) { if (z < 0) continue; const size = 2 * HALF / 2 ** z, x0 = Math.floor((left + HALF) / size), x1 = Math.floor((left + W / s + HALF) / size), y0 = Math.floor((HALF - top) / size), y1 = Math.floor((HALF - top + H / s) / size); for (let y = Math.max(0, y0); y <= Math.min(2 ** z - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(2 ** z - 1, x1); x++) { const k = `${z}/${x}/${y}`, t = this.tiles.get(k); if (!t) want.push([k, Math.hypot((x + .5) * size - HALF - this.x, HALF - (y + .5) * size - this.y) + (z === level ? 0 : -1e9)]); else { t.used = this.clock; if (t.picture) { const px = (x * size - HALF - left) * s, py = (top - HALF + y * size) * s; c.drawImage(t.picture, px, py, size * s + .5, size * s + .5); } } } }
    for (const [k] of want.sort((a, b) => a[1] - b[1]).slice(0, Math.max(0, 4 - this.busy))) void this.fetch(k);
    if (this.mark) { const x = (this.mark[0] - left) * s, y = (top - this.mark[1]) * s; c.beginPath(); c.arc(x, y - 16, 8, Math.PI * .85, Math.PI * .15); c.lineTo(x, y); c.closePath(); c.fillStyle = "#b3261e"; c.fill(); c.strokeStyle = "#fff"; c.lineWidth = 2; c.stroke(); c.beginPath(); c.arc(x, y - 16, 2.5, 0, 7); c.fillStyle = "#fff"; c.fill(); }
    // names: the larger places first, and none over another
    const boxes: [number, number, number, number][] = []; c.textAlign = "center"; c.lineJoin = "round"; for (const p of this.rows) { if (this.z < NAMED[p.rank]! || boxes.length > 90) break; const x = (p.x - left) * s, y = (top - p.y) * s; if (x < -40 || y < -10 || x > W + 40 || y > H + 10) continue; const size = [15, 13, 12, 12, 11, 11, 11][p.rank]!; c.font = `${p.rank < 2 ? 600 : 400} ${size}px system-ui, sans-serif`; const w = c.measureText(p.name).width / 2 + 5, b: typeof boxes[number] = [x - w, y - size - 7, x + w, y + 5]; if (boxes.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) continue; boxes.push(b); c.strokeStyle = "rgba(255,255,255,.85)"; c.lineWidth = 3; c.strokeText(p.name, x, y - 6); c.fillStyle = "#1c2326"; c.fillText(p.name, x, y - 6); c.beginPath(); c.arc(x, y, p.rank < 2 ? 3 : 2, 0, 7); c.stroke(); c.fill(); }
  }
  private async fetch(k: string) {
    const t: Tile = { used: this.clock }, [z, x, y] = k.split("/").map(Number) as [number, number, number]; this.tiles.set(k, t); this.busy++;
    try { const file = await this.read(z, x, y); if (!file) t.none = true; else { const p = document.createElement("canvas"); p.width = p.height = ACROSS; const c = p.getContext("2d")!, d = c.createImageData(ACROSS, ACROSS); shade(heightsOf(file), 2 * HALF / 2 ** z / ACROSS * .45, d.data); c.putImageData(d, 0, 0); t.picture = p; } }
    catch { setTimeout(() => { this.tiles.delete(k); this.draw(); }, 4000); } finally { this.busy--; for (const [q] of [...this.tiles].filter(([, v]) => v.used < this.clock).sort((a, b) => a[1].used - b[1].used).slice(0, Math.max(0, this.tiles.size - KEEP))) this.tiles.delete(q); this.draw(); }
  }
}
