// The ferry landing as a plan: a drawing made from the place's data and nothing else, so that it cannot say something the data does not.
// `bun simulations/ferry-landing-plan.ts [file]` writes it (default: the wiki's picture).
import { ALONG, BARRIER, BAY, CROSSING, FENCES, FOOTWAYS, JOIN, LANES, MASTS, ROADS, ROOM, SHELTER, STOP_LINE, TICKETS, UNITS, type XY } from "./ferry-landing.ts";

const X0 = -22, X1 = 612, Y0 = -45, Y1 = 126, S = 3, px = (x: number) => (x - X0) * S, py = (y: number) => (Y1 - y) * S;
const line = (points: readonly XY[]) => points.map(([x, y]) => `${px(x).toFixed(1)},${py(y).toFixed(1)}`).join(" ");
const box = (x: readonly [number, number], y: readonly [number, number], more: string) => `<rect x="${px(x[0])}" y="${py(y[1])}" width="${(x[1] - x[0]) * S}" height="${(y[1] - y[0]) * S}" ${more}/>`;
const text = (x: number, y: number, words: string, more = "") => `<text x="${px(x)}" y="${py(y)}" ${more}>${words}</text>`;
const COLOUR = { sea: "#a9c7d6", land: "#dfe6dc", road: "#8e9499", off: "#9a8f86", lane: "#7f8a93", lorry: "#6f7f6a", foot: "#c9b38a", bay: "#b7a98e", roof: "#31566b", fence: "#3a3a3a", arm: "#c8202a", mast: "#222222", ink: "#1d2327" } as const;

export function plan(): string {
  const stroke = (id: string) => id.startsWith("lane") ? (LANES.find((l) => l.id === id)!.for === "lorries" ? COLOUR.lorry : COLOUR.lane) : id.startsWith("off") ? COLOUR.off : COLOUR.road;
  const roads = ROADS.map((r) => `<polyline points="${line(r.points)}" fill="none" stroke="${stroke(r.id)}" stroke-width="${(r.wide - 0.3) * S}" stroke-linejoin="round" stroke-linecap="butt"/>`);
  const middles = ROADS.map((r) => `<polyline points="${line(r.points)}" fill="none" stroke="#ffffff" stroke-opacity="0.55" stroke-width="0.8" ${r.road.oneway ? "" : 'stroke-dasharray="9 6"'}/>`);
  const numbers = LANES.map((l) => text(l.from + 12, l.y - 0.9, String(l.number), 'font-size="7.5" fill="#ffffff" text-anchor="middle"'));
  const foot = FOOTWAYS.map((f) => `<polyline points="${line(f.points)}" fill="none" stroke="${COLOUR.foot}" stroke-width="${f.wide * S}" stroke-linejoin="round" stroke-linecap="${f.id === "bay-path" ? "square" : "butt"}"/>`);
  const stripes = Array.from({ length: Math.floor(CROSSING.y[1] - CROSSING.y[0]) }, (_, i) => box(CROSSING.x, [CROSSING.y[0] + 0.3 + i, CROSSING.y[0] + 0.8 + i], 'fill="#ffffff"'));
  const tickets = [box(TICKETS.roof.x, TICKETS.roof.y, `fill="${COLOUR.roof}" fill-opacity="0.35" stroke="${COLOUR.roof}"`), ...TICKETS.islands.map((i) => box([TICKETS.x[0] + 2, TICKETS.x[1] - 2], i.y, `fill="#d8d8d2" stroke="#777"`)),
    ...TICKETS.islands.map((i) => box([(TICKETS.x[0] + TICKETS.x[1] - i.booth.long) / 2, (TICKETS.x[0] + TICKETS.x[1] + i.booth.long) / 2], [(i.y[0] + i.y[1] - i.booth.wide) / 2, (i.y[0] + i.y[1] + i.booth.wide) / 2], `fill="${COLOUR.roof}"`))];
  const arms = UNITS.flatMap((u) => { const s = Math.sign(u.y); return [`<line x1="${px(u.x)}" y1="${py(u.y)}" x2="${px(u.x)}" y2="${py(u.y - s * BARRIER.reach)}" stroke="${COLOUR.arm}" stroke-width="2.2"/>`, box([u.x - 0.33, u.x + 0.33], s > 0 ? [u.y - 0.18, u.y + 0.82] : [u.y - 0.82, u.y + 0.18], `fill="#f4f4f0" stroke="${COLOUR.ink}" stroke-width="0.6"`), `<circle cx="${px(u.x)}" cy="${py(u.y + s * 1.12)}" r="1.6" fill="#e8b417" stroke="${COLOUR.ink}" stroke-width="0.5"/>`]; });
  const fences = FENCES.map((f) => `<polyline points="${line(f.points)}" fill="none" stroke="${COLOUR.fence}" stroke-width="${f.gate ? 2.2 : 1}" ${f.gate ? "" : 'stroke-dasharray="2 1.5"'}/>`);
  const masts = MASTS.map((m) => `<circle cx="${px(m.x)}" cy="${py(m.y)}" r="${m.high > 12 ? 2.6 : 1.9}" fill="#f0c93c" stroke="${COLOUR.mast}" stroke-width="0.7"/>`);
  const label = 'font-size="9" fill="#1d2327"', small = 'font-size="7.5" fill="#1d2327"';
  const words = [
    text(-18, 14, "ferry quay bridge", label), text(-18, 10, "(the berth's)", small), text(-18, -20, "sea", 'font-size="11" fill="#3d6a80" font-style="italic"'),
    text(BARRIER.x - 4, 46, "barrier pair with stop signals", label), text(BARRIER.x - 4, 41.5, `two arms of ${BARRIER.reach} m, tips ${BARRIER.gap} m apart`, small),
    text(100, 53, `waiting lanes 1 to 10: ${ROOM.has.toLocaleString("en")} lane-metres (wanted ${ROOM.wanted.toLocaleString("en")})`, label), text(100, 48.5, "8 for cars of 3.0 m, 2 for lorries of 3.25 m, one-way towards the ferry", small),
    text(100, 41, "footway, 3 m, unbroken from the bridge's walkway to the side road", small), text(BARRIER.x - 1, -17, "marked crossing to the bay", small), text(BAY.x[0] + 2, BAY.y[0] + 0.8, "pick-up bay", 'font-size="6.5" fill="#1d2327"'), text(SHELTER.x[0] - 2, 13, "shelter", small),
    text(150, -2.9, "two lanes off the ferry, one-way", 'font-size="7.5" fill="#ffffff"'), text(TICKETS.x[0] - 2, 50, "ticket point under a roof", label), text(TICKETS.x[0] - 2, 45.5, "one passage of 4.7 m, two of 2.6 m", small),
    text(ALONG.main + 30, -9, "main road: the road from the ferry keeps priority", label), text(ALONG.side + 9, 62, "side road, gives way", label),
    text(X1 - 115, Y0 + 20, "lighting masts: large dots 16 m, small 10 m", small), text(X1 - 115, Y0 + 15, "X towards land, Y to the left seen from the sea", small),
  ];
  const scale = `<g stroke="${COLOUR.ink}" fill="${COLOUR.ink}"><line x1="${px(X1 - 115)}" y1="${py(Y0 + 8)}" x2="${px(X1 - 15)}" y2="${py(Y0 + 8)}" stroke-width="1.5"/>${[0, 50, 100].map((m) => `<line x1="${px(X1 - 115 + m)}" y1="${py(Y0 + 9.5)}" x2="${px(X1 - 115 + m)}" y2="${py(Y0 + 6.5)}" stroke-width="1"/>`).join("")}</g>${text(X1 - 115, Y0 + 2.5, "100 m", small)}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${(X1 - X0) * S} ${(Y1 - Y0) * S}" width="${(X1 - X0) * S}" height="${(Y1 - Y0) * S}" font-family="Helvetica, Arial, sans-serif">
<rect width="100%" height="100%" fill="${COLOUR.sea}"/>${box([JOIN.shore, X1], [Y0, Y1], `fill="${COLOUR.land}"`)}
${box([0, JOIN.x], [JOIN.road[0], JOIN.walk[1]], `fill="#6d7377" stroke="${COLOUR.ink}" stroke-width="0.8"`)}${box([0, JOIN.x], JOIN.walk, `fill="${COLOUR.foot}"`)}
${box(BAY.x, BAY.y, `fill="${COLOUR.bay}"`)}${foot.join("")}${roads.join("")}${middles.join("")}${stripes.join("")}${numbers.join("")}
<line x1="${px(STOP_LINE.x)}" y1="${py(STOP_LINE.y[0])}" x2="${px(STOP_LINE.x)}" y2="${py(STOP_LINE.y[1])}" stroke="#ffffff" stroke-width="1.6"/>
${box(SHELTER.x, SHELTER.y, `fill="${COLOUR.roof}"`)}${tickets.join("")}${fences.join("")}${arms.join("")}${masts.join("")}${words.join("")}${scale}
</svg>
`;
}
if (import.meta.main) { const file = process.argv[2] ?? `${import.meta.dir}/../wiki/img/ferry-landing/plan.svg`; await Bun.write(file, plan()); console.log(file); }
