// Who can see and reach a piece of work through an opening, as the component page shows it: the answer, how high the platform is, and what
// each of two people can do there and at every other height. The geometry is shared/reach.ts; component-app.ts owns the page. Nothing here
// knows a component by name.
import type { ManifestWork } from "../../shared/manifest.ts";
import { answer, BODIES, count, inSight, longest, scan, stretches, usable, type Answer, type Body, type Word } from "../../shared/reach.ts";
import { number } from "./component-facts.ts";
import { h } from "./dom.ts";

/** What the picture shows: a person at an opening, feet at a height of the model, the points as that person sees them, and how high the
 *  opening's lower edge is above the feet. */
export interface Scene { body: Body; opening: number; feet: number; edge: number; points: { at: [number, number, number]; seen: boolean }[] }

const m = (x: number) => number(Math.round(x * 100) / 100) + " m", cm = (x: number) => Math.round(Math.abs(x) * 100);
const low = (s: string) => s.charAt(0).toLowerCase() + s.slice(1), svg = (tag: string, has: Record<string, string | number>) => { const e = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const [k, v] of Object.entries(has)) e.setAttribute(k, String(v)); return e; };
const CLOSE = "too close to call";
type Scan = ReturnType<typeof scan>;
/** The best that one person's reach is at any height, and how much too short the arm still is there. */
const reachOf = (all: Scan, i: number): { word: Word; short: number } => { const words = all.map((x) => x.of[i]!.reach); return { word: words.includes("yes") ? "yes" : words.includes(CLOSE) ? CLOSE : "no", short: Math.min(...all.map((x) => x.of[i]!.best.short)) }; };
const bothSee = (all: Scan) => longest(stretches(all, (x) => x.of.every((a) => a.sight === "yes")));

/** The answer in two sentences: from where both see it, and who can reach it. */
export function verdict(w: ManifestWork, all: Scan): [see: string, reach: string] {
  const things = `all ${w.points.length} ${w.things}`, see = bothSee(all), ever = BODIES.filter((_, i) => all.some((x) => x.of[i]!.sight !== "no")), to = BODIES.map((b, i) => ({ who: "the " + low(b.label), ...reachOf(all, i) })), of = (x: Word) => to.filter((t) => t.word === x);
  const gaps = of("no").map((t) => cm(t.short)).sort((a, b) => a - b), gap = gaps[0] === gaps.at(-1) ? `${gaps[0]} cm` : `${gaps[0]} to ${gaps.at(-1)} cm`;
  return [see ? `Standing upright, both see ${things} where the lower edge of the opening is ${number(Math.round(see[0] * 100) / 100)} to ${m(see[1])} above the platform.` : ever.length ? `At no height do both see ${things} for certain.` : `Standing upright, nobody sees ${things} from any height.`,
    of("yes").length === to.length ? `Both reach ${things} leaning in.` : gaps.length === to.length ? `Nobody reaches them all by hand with the back no lower than level: at each person's best height the arm is still ${gap} too short.`
      : of(CLOSE).length === to.length ? "Whether they reach them all, leaning in, is too close to call: try it on a mock-up."
      : (() => { const s = to.map((t) => t.word === "yes" ? `${t.who} reaches them all` : t.word === "no" ? `${t.who} does not: the arm is ${cm(t.short)} cm too short` : `for ${t.who} it is too close to call`).join("; "); return `Leaning in, ${s}.`; })()];
}
/** The same in a line, for a list. */
export function brief(w: ManifestWork): string {
  const all = scan(w), words = BODIES.map((_, i) => reachOf(all, i).word);
  return `${bothSee(all) ? "Both can see them" : "Not everybody sees them"}; ${words.every((x) => x === "yes") ? "both reach them" : words.every((x) => x === "no") ? "nobody reaches them by hand" : "reaching them is close"}`;
}

export interface Reaching { head: Node[]; body: Node[]; note: string; /** what the picture shows, in words on it */ aside: HTMLElement }
/** `show`: puts it in the picture. `href`: where each piece of work of this component is. `kept.who`: whose body is in the picture. */
export function startReach(every: readonly ManifestWork[], w: ManifestWork, href: (w: ManifestWork) => string, show: (s: Scene) => void, kept: { who: string }): Reaching {
  const all = scan(w), first = all[0]!.edge, last = all.at(-1)!.edge, n = w.points.length, at = (e: number) => (e - first) / (last - first) * 100;
  // the first height shown: the middle of where both see it all, or else where the most do
  const good = bothSee(all), sure = (x: Scan[number]) => x.of.filter((a) => a.sight === "yes").length;
  let now = good ? all.reduce((a, x) => Math.abs(x.edge - (good[0] + good[1]) / 2) < Math.abs(a.edge - (good[0] + good[1]) / 2) - 1e-9 ? x : a) : all.reduce((a, x) => sure(x) > sure(a) ? x : a);

  /** A bar over all heights: filled where it is a yes, an outline where it is too close to call. */
  const bar = (i: number, word: (a: Answer) => Word, cls: string) => {
    const s = svg("svg", { viewBox: "0 0 100 10", preserveAspectRatio: "none", "aria-hidden": "true", class: cls }), step = 100 / (all.length - 1) / 2;
    for (const [x, kind] of [["yes", "cp-sure"], [CLOSE, "cp-close"]] as const) for (const [a, b] of stretches(all, (y) => word(y.of[i]!) === x)) { const from = Math.max(0, at(a) - step); s.append(svg("rect", { x: from, width: Math.min(100, at(b) + step) - from, y: .5, height: 9, class: kind })); }
    return s;
  };
  const told = (i: number, word: (a: Answer) => Word, what: string) => { const yes = stretches(all, (y) => word(y.of[i]!) === "yes"); return `${what} for certain: ${yes.length ? yes.map(([a, b]) => `${m(a)} to ${m(b)}`).join(", ") : "at no height"}`; };
  const rows = BODIES.map((b, i) => {
    const sees = h("strong"), arm = h("strong"), row = h("button", "cp-body", h("span", "cp-name", h("strong", null, b.label), " ", h("small", null, b.means)), h("span", null, sees), bar(i, (a) => a.sight, "cp-sees"), h("span", null, arm), bar(i, (a) => a.reach, "cp-arm"));
    row.type = "button"; row.title = `${told(i, (a) => a.sight, "Sees them all")}. ${told(i, (a) => a.reach, "Reaches them all")}. Click to put this person in the picture.`; row.onclick = () => { kept.who = b.id; draw(); };
    return { b, i, row, sees, arm };
  });
  const height = h("strong"), slider = h("input"); slider.type = "range"; slider.min = "0"; slider.max = String(all.length - 1); slider.step = "1"; slider.setAttribute("aria-label", "Lower edge of the opening above the platform"); slider.oninput = () => { now = all[Number(slider.value)]!; draw(); };
  const lanes = h("div", "cp-lanes", slider, ...rows.map((r) => r.row), h("p", "cp-scale", h("span", null, `${m(first)}, high platform`), h("span", null, `${m(last)}, low one`))), aside = h("p", "cp-aside cp-seen");
  const say = (e: HTMLElement, word: Word, text: string) => { e.textContent = text; e.className = "cp-w-" + (word === "yes" ? "yes" : word === "no" ? "no" : "close"); };
  function draw() {
    const { edge, of } = now, feet = w.opening.low - edge, ways = usable(w, feet), o = w.opening;
    slider.value = String(all.indexOf(now)); slider.setAttribute("aria-valuetext", m(edge)); height.textContent = edge.toFixed(2) + " m"; lanes.style.setProperty("--at", String(at(edge) / 100));
    for (const { b, i, row, sees, arm } of rows) {
      const a = of[i]!; row.setAttribute("aria-pressed", String(b.id === kept.who));
      say(sees, a.sight, a.sight === "yes" ? `Sees all ${n}` : a.sight === "no" ? a.sees ? `Sees ${a.sees} of ${n}` : "Sees none" : "Sight: " + CLOSE);
      say(arm, a.reach, a.reach === "yes" ? `Reaches all ${n}` : a.reach === "no" ? Number.isFinite(a.best.short) ? `Arm ${cm(a.best.short)} cm too short` : "No room to stand" : "Reach: " + CLOSE);
    }
    // the picture: at the opening with the most room to stand, so that it stays the same one while the height changes
    const body = BODIES.find((b) => b.id === kept.who)!, z = feet + body.eye, k = w.sight.stand.reduce((a, x, j, s) => x < s[a]! ? j : a, 0), bits = inSight(w, z, ways.includes(k) ? [k] : []), seen = count(bits), whole = count(inSight(w, z, ways));
    const rest = whole - seen; aside.replaceChildren(ways.includes(k) ? h("span", null, `From this opening: ${seen} of ${n} in sight`) : h("span", null, "The model is in the way of a platform this low"), ...(rest > 0 ? [h("span", null, `${rest} more from the other openings`)] : []), ...(o.count > ways.length && ways.length ? [h("span", null, `Room to stand at ${ways.length} of ${o.count} openings`)] : []));
    show({ body, opening: k, feet, edge, points: w.points.map((p, j) => ({ at: p, seen: !!(bits >> j & 1) })) });
  }
  draw();
  const ways = every.length > 1 ? [h("nav", "cp-ways cp-works", ...every.map((y) => { const a = h("a", null, y.label); a.href = href(y); if (y === w) a.setAttribute("aria-current", "page"); return a; }))] : []; ways[0]?.setAttribute("aria-label", "Work");
  const more = h("details", "cp-more", h("summary", null, "How this is worked out"), h("ul", "cp-misses", ...[
    `The sizes this rests on can be ${cm(w.range)} cm off together. What is nearer to a limit than that is too close to call.`,
    "Seeing is worked out standing upright, with the eyes at the opening; reaching, leaning in. Whether they see what they reach for while they lean is not worked out.",
    "Leaning in is worked out twice: from the hips with a straight back, and with the back rounded over the edge. Where the two disagree it is too close to call. It stops when the back is level: bending lower reaches more, but is no posture to work in.",
    "Reach is to the knuckles of a straight arm: enough to touch, not to pull hard. A longer tool can turn something further away, but not place or hold it.",
    "People of one height differ by a few centimetres in arm length, and a shoulder pushed forward reaches further. Neither is counted.",
    "An opening counts where the model leaves room to stand in front of it, 40 cm wide and 30 cm deep. Each needs a platform of its own.",
    "Parts that come off before this work are gone. The rest of the model can be in the way of the eyes, not of the arm; hoses, lamps and other people are not in it.",
    "Both are US Army personnel of a survey of 2012, in work clothes and shoes. Nobody kneels, climbs in or uses a ladder.",
  ].map((s) => h("li", null, s))));
  return {
    head: [h("p", "cp-about", `${every.length > 1 ? "Through" : w.label + ", through"} the ${w.opening.label}`)], note: "From the model only. A real site has to be measured.", aside,
    body: [...ways, h("div", "cp-verdict", ...verdict(w, all).map((s) => h("p", null, s))), h("div", "cp-height", h("span", null, "Lower edge of the opening above the platform"), height), lanes, h("p", "cp-keys", h("span", "cp-sure", "yes"), h("span", "cp-close", CLOSE)), more],
  };
}
