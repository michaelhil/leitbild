// The landscape page in a frame, told of its vehicles by the page round it, as Leitbild tells it (wiki 50-implementation, framed-page): one stands at the roadside and is
// sat in; the others come towards it on its road, one after another. ./serve.ts answers it at /others.
//   /others?at=<longitude>,<latitude>&models=<asset>,<asset>,…&kmh=<speed>&stands=<asset>&sets=<place>/<set>,…      as many go as models are named; the sets of the special places (../register.ts) that are shown
import { lonLat, mercator, national } from "../../../packages/ground/frame.ts"; import type { World } from "../world.ts"; import type { Point } from "../track.ts";

const ask = new URLSearchParams(location.search), at = (ask.get("at") ?? "8.5665,61.8385").split(",").map(Number) as [number, number], models = (ask.get("models") ?? "emergency-ambulance,wheel-loader,supply-ground-vehicle").split(",").filter(Boolean), speed = Number(ask.get("kmh") ?? 40) / 3.6;
interface Line { long: number; far: number[]; at: Point[] } let way: Line | undefined;
const frame = document.querySelector("iframe")!, page = () => (frame.contentWindow as unknown as { visiting?: { live: boolean; world: World } }).visiting;
frame.src = `/?${new URLSearchParams({ facts: ask.get("facts") ?? "maps/national", heights: ask.get("heights") ?? "https://tiles.mapterhorn.com" })}&framed`;
/** Metres along a road's points, on the national grid. */
const line = (p: [number, number][]): Line => { const far = [0]; for (let k = 1; k < p.length; k++) far.push(far[k - 1]! + Math.hypot(p[k]![0] - p[k - 1]![0], p[k]![1] - p[k - 1]![1])); return { long: far.at(-1)!, far, at: p.map((q) => lonLat(...mercator(...q))) }; };
/** The longest road that passes the one that stands, from the page's own map. */
function road() {
  const [e, n] = national(...at); let best: { p: [number, number][]; long: number } | undefined; for (const w of page()!.world.country.ways.values()) { if (w.closed || w.oneway || !["primary", "secondary", "tertiary", "unclassified", "residential"].includes(w.kind)) continue; const p: [number, number][] = []; for (let k = 0; k < w.line.length; k += 2) p.push([w.line[k]! / 100, w.line[k + 1]! / 100]); const { long } = line(p); if (Math.min(...p.map((q) => Math.hypot(q[0] - e, q[1] - n))) < 60 && long > (best?.long ?? 0)) best = { p, long }; }
  if (!best) throw new Error("No road passes here."); way = line(best.p.reverse());   // the one that stands points the way the road was drawn
}
const began = Date.now(); function tell() {
  const when = Date.now(), vehicles: object[] = [{ id: "stands", at, when, flies: false, model: ask.get("stands") ?? "emergency-ambulance" }];
  // a new round begins where the last one did, which the page takes for being put there
  const w = way; if (w) models.forEach((model, k) => { const d = ((when - began) / 1000 * speed + k * 25) % w.long; let next = 1; while (w.far[next]! < d) next++; const a = w.at[next - 1]!, b = w.at[next]!, u = (d - w.far[next - 1]!) / (w.far[next]! - w.far[next - 1]!); vehicles.push({ id: `goes ${k}`, at: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], when, route: w.at, next, speed, flies: false, model }); });
  frame.contentWindow!.postMessage({ type: "set", eye: { from: "seat", vehicle: "stands" }, vehicles }, location.origin);
}
addEventListener("message", (m) => { if (m.source !== frame.contentWindow || m.data?.type !== "ready") return; frame.contentWindow!.postMessage({ type: "places", sets: (ask.get("sets") ?? "").split(",").filter(Boolean) }, location.origin); tell(); setInterval(tell, 1000); const wait = setInterval(() => { if (!page()?.live) return; clearInterval(wait); road(); }, 300); });
Object.assign(window, { told: () => ({ long: way?.long, points: way?.at.length }) });
