// Who can see and reach a piece of work through an opening, as the component page shows it: how high the platform is, what each of three
// people can do there, and over which heights. The geometry is shared/reach.ts; component-app.ts owns the page. Nothing here knows a
// component by name.
import type { ManifestWork } from "../../shared/manifest.ts";
import { answer, bands, type Answer, bestOpening, BODIES, common, count, edges, inSight, type Bands, type Body, type Word } from "../../shared/reach.ts";
import { number } from "./component-facts.ts";
import { button, h } from "./dom.ts";

/** What the picture shows: a person at an opening, feet at a height of the model, and the points as that person sees them. */
export interface Scene { body: Body; opening: number; feet: number; eye: [number, number, number]; points: { at: [number, number, number]; seen: boolean }[] }

const m = (x: number) => number(Math.round(x * 100) / 100) + " m", cm = (x: number) => Math.round(Math.abs(x) * 100) + " cm", list = (xs: string[]) => xs.length < 2 ? xs[0] ?? "" : xs.slice(0, -1).join(", ") + " and " + xs.at(-1);
const low = (s: string) => s.charAt(0).toLowerCase() + s.slice(1), svg = (tag: string, has: Record<string, string | number>) => { const e = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const [k, v] of Object.entries(has)) e.setAttribute(k, String(v)); return e; };

/** The answer in two sentences: from where everybody sees it, and who can reach it. */
export function verdict(w: ManifestWork, of: readonly Bands[], round: boolean): string[] {
  const n = w.points.length, all = common(of.map((x) => x.sees)), blind = of.filter((x) => !x.sees), by = round ? "" : " through one opening", who = (xs: readonly Bands[]) => list(xs.map((x) => "the " + low(x.body.label)));
  const see = all ? `Where the lower edge of the opening is ${m(all[0])} to ${m(all[1])} above the platform, all three people see all ${n} of them${by}.` : blind.length === of.length ? `Nobody sees all ${n} of them${by}, at any height.` : blind.length ? `${who(blind)} cannot see all ${n} of them${by}, at any height.` : `No one height lets all three people see all ${n} of them${by}.`;
  const can = of.filter((x) => x.word === "yes"), cannot = of.filter((x) => x.word === "no"), close = of.filter((x) => x.word === "too close to call");
  const gap = (xs: readonly Bands[]) => { const s = xs.map((x) => Math.round(x.short * 100)), a = Math.min(...s), b = Math.max(...s); return a === b ? `${a} cm` : `${a} to ${b} cm`; };
  const reach = can.length === of.length ? "Leaning in, all three reach every one of them." : cannot.length === of.length ? `Nobody reaches them all by hand: even leaning in as far as they can, the arm is ${gap(cannot)} too short.`
    : close.length === of.length ? "Whether they can reach them all, leaning in, is too close to call for all three: try it on a mock-up."
    : [can.length ? `${who(can)} can reach them all leaning in` : "", close.length ? `for ${who(close)} it is too close to call` : "", cannot.length ? `${who(cannot)} cannot: the arm is ${gap(cannot)} too short` : ""].filter((x) => x).join("; ") + ".";
  return [see, reach].map((x) => x.charAt(0).toUpperCase() + x.slice(1));
}

export interface Reaching { head: Node[]; body: Node[]; note: string }
/** `show`: puts it in the picture. `links`: the pieces of work of this component, and where each is. */
export function startReach(all: readonly ManifestWork[], w: ManifestWork, href: (w: ManifestWork) => string, show: (s: Scene) => void, kept: { who: string; round: boolean }): Reaching {
  const heights = edges(); let of = bands(w, kept.round);
  // the first height shown: where the three together see the most; of those, where the most people also reach everything, and the others miss the least
  const start = () => heights.map((e) => { const a = BODIES.map((b) => answer(w, b, w.opening.low - e, kept.round)), s = a.map((x) => x.leaning.best.short); return { e, rank: [a.reduce((n, x) => n + x.sees, 0), s.filter((x) => x <= 0).length, -Math.max(...s)] }; })
    .reduce((a, x) => { const k = x.rank.findIndex((r, i) => Math.abs(r - a.rank[i]!) > 1e-9); return k >= 0 && x.rank[k]! > a.rank[k]! ? x : a; }).e;
  let edge = start();

  const says = h("div", "cp-verdict"), table = h("table", "cp-who"), out = h("strong"), slider = h("input"); slider.type = "range"; slider.min = "0"; slider.max = String(heights.length - 1); slider.step = "1"; slider.setAttribute("aria-label", "Height of the opening's lower edge above the platform");
  slider.oninput = () => { edge = heights[Number(slider.value)]!; draw(); };
  const chart = h("div", "cp-bands"), x = (f: number) => (f - heights[0]!) / (heights.at(-1)! - heights[0]!) * 100;
  const drawBands = () => {
    const bar = (r: [number, number] | undefined, y: number, cls: string) => r ? [svg("rect", { x: x(r[0]), width: Math.max(.8, x(r[1]) - x(r[0])), y, height: 7, class: cls })] : [];
    chart.replaceChildren(...of.map(({ body, sees, sure, leans }) => { const s = svg("svg", { viewBox: "0 0 100 22", preserveAspectRatio: "none", "aria-hidden": "true" }); s.append(svg("rect", { x: 0, width: 100, y: 0, height: 22, class: "cp-ground" }), ...bar(sees, 3, "cp-sees"), ...bar(leans, 12, "cp-leans"), ...bar(sure, 12, "cp-sure"), svg("line", { class: "cp-at", y1: 0, y2: 22, x1: 0, x2: 0 })); return h("div", null, h("span", null, body.label), s as unknown as HTMLElement); }),
      h("p", "cp-scale", h("span", null, `${m(heights[0]!)}, a high platform`), h("span", null, `${m(heights.at(-1)!)}, a low one`)), h("p", "cp-keys", h("span", "cp-sees", "sees all"), ...(of.some((b) => b.leans) ? [h("span", "cp-sure", "reaches all"), h("span", "cp-leans", "only with a rounded back")] : [h("span", "cp-nobody", "nobody reaches all")])));
  };
  const ways = (label: string, options: [string, boolean, () => void][]) => h("div", null, h("span", null, label), h("span", "cp-ways", ...options.map(([text, on, go]) => { const b = button(text, go); b.setAttribute("aria-pressed", String(on)); b.setAttribute("aria-label", `${label}: ${text}`); return b; })));
  const sets = h("div", "cp-set cp-reachset");
  const drawSets = () => sets.replaceChildren(
    ...(all.length > 1 ? [h("div", null, h("span", null, "Work"), h("span", "cp-ways", ...all.map((y) => { const a = h("a", null, y.label); a.href = href(y); if (y === w) a.setAttribute("aria-current", "true"); return a; })))] : []),
    ways("Openings used", [[`All ${w.opening.count}`, kept.round, () => { kept.round = true; again(); }], ["One", !kept.round, () => { kept.round = false; again(); }]]),
    ways("In the picture", BODIES.map((b) => [b.label, b.id === kept.who, () => { kept.who = b.id; drawSets(); draw(); }])));
  const again = () => { of = bands(w, kept.round); drawSets(); drawBands(); draw(); };
  const cell = (n: number, word: Word, gap?: number) => h("td", "cp-w-" + (word === "yes" ? "yes" : word === "no" ? "no" : "close"), h("strong", null, n === w.points.length ? "All " + n : n ? `${n} of ${w.points.length}` : "None"), h("small", null, word === "too close to call" ? word : gap === undefined ? "" : gap > 0 ? cm(gap) + " too short" : cm(gap) + " to spare"));
  // leaning in, at best and with a straight back where they differ
  const lean = ({ sure, best, word }: Answer["leaning"]) => { const c = cell(best.reaches, word, best.short); if (word === "too close to call" && sure.reaches !== best.reaches) c.firstElementChild!.textContent = `${sure.reaches} to ${best.reaches} of ${w.points.length}`; return c; };
  function draw() {
    const feet = w.opening.low - edge; slider.value = String(heights.indexOf(edge)); out.textContent = edge.toFixed(2) + " m";
    for (const l of chart.querySelectorAll(".cp-at")) { l.setAttribute("x1", String(x(edge))); l.setAttribute("x2", String(x(edge))); }
    says.replaceChildren(...verdict(w, of, kept.round).map((s) => h("p", null, s)));
    table.replaceChildren(h("thead", null, h("tr", null, h("td"), ...["Sees", "Reaches, upright", "Reaches, leaning in"].map((s) => h("th", null, s)))), h("tbody", null, ...BODIES.map((b) => { const a = answer(w, b, feet, kept.round); return h("tr", b.id === kept.who ? "cp-mine" : null, h("th", null, b.label, h("small", null, b.means)), cell(a.sees, a.sight), cell(a.upright.reaches, a.upright.word, a.upright.short), lean(a.leaning)); })));
    const body = BODIES.find((b) => b.id === kept.who)!, z = feet + body.eye, opening = bestOpening(w, z), bits = inSight(w, z, opening), a = opening / w.opening.count * 2 * Math.PI;
    mine.textContent = `In the picture: ${count(bits) === w.points.length ? "all are" : count(bits) ? `${count(bits)} of ${w.points.length} are` : "none is"} in sight from where the ${low(body.label)} stands. Green is in sight, red is hidden.`;
    show({ body, opening, feet, eye: [w.opening.outer * Math.cos(a), w.opening.outer * Math.sin(a), z], points: w.points.map((at, n) => ({ at, seen: !!(bits >> n & 1) })) });
  }
  const mine = h("p", "cp-fine");
  drawSets(); drawBands(); draw();
  return {
    head: [h("p", "cp-about", `${w.label}, through the ${w.opening.label}`)], note: "From the model only. A real site has to be measured.",
    body: [says, sets, h("div", "cp-height", h("label", null, h("span", null, "Lower edge of the opening above the platform"), out), slider, chart), table, mine, h("h2", "cp-head2", "What to bear in mind"), h("ul", "cp-misses", ...[
      `The model's own sizes can be ${cm(w.range)} off here. Anything nearer to a limit than that is called too close to call.`,
      "People stand on both feet with the body against the wall, or lean in. Leaning in is worked out twice: from the hips with a straight back, and as far as a back rounded over the edge goes. Where the two disagree it is too close to call. Nobody kneels, climbs in or uses a ladder.",
      "Reach is to the knuckles of a straight arm, as when gripping a tool. A longer tool makes up for what is missing; a glove or a protective suit takes something away.",
      "The eyes are at the middle of the opening. Parts that come off before this work are gone; everything else of the model can be in the way of the eyes, but hoses, lamps and other people are not in it.",
    ].map((s) => h("li", null, s)))],
  };
}
