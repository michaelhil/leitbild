// Who can see and reach a piece of work, as the component page shows it. Through an opening: the answer, how high the platform is, and what
// each of two people can do there and at every other height. In the open, where the floor is given: the answer, and what each can do. The geometry is shared/reach.ts; component-app.ts owns the page. Nothing here
// knows a component by name.
import type { ManifestWork } from "../../shared/manifest.ts";
import { answer, BODIES, count, feetAt, inSight, longest, scan, short, stretches, usable, type Answer, type Body, type Word } from "../../shared/reach.ts";
import type { At } from "./component-address.ts";
import { h, link } from "../../packages/bar/dom.ts";

/** What the picture shows: a person at a place (shared/reach.ts), feet at a height of the model, the points as that person sees them, and how high the
 *  opening's lower edge is above the feet. */
export interface Scene { body: Body; place: number; feet: number; edge: number; points: { at: [number, number, number]; seen: boolean }[] }

const m = (x: number) => x.toFixed(2) + " m", cm = (x: number) => Math.round(Math.abs(x) * 100);
const low = (s: string) => s.charAt(0).toLowerCase() + s.slice(1), upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1), svg = (tag: string, has: Record<string, string | number>) => { const e = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const [k, v] of Object.entries(has)) e.setAttribute(k, String(v)); return e; };
const CLOSE = "too close to call";
type Scan = ReturnType<typeof scan>;
/** The best that one person's reach is at any height, how much too short the arm still is there, and the heights at which it is that good. */
const reachOf = (all: Scan, i: number): { word: Word; short: number; at: [number, number][] } => { const words = all.map((x) => x.of[i]!.reach), word = words.includes("yes") ? "yes" : words.includes(CLOSE) ? CLOSE : "no"; return { word, short: Math.min(...all.map((x) => x.of[i]!.best.short)), at: stretches(all, (x) => x.of[i]!.reach === word) }; };
const bothSee = (all: Scan) => longest(stretches(all, (x) => x.of.every((a) => a.sight === "yes")));
const list = (xs: string[]) => xs.length > 1 ? xs.slice(0, -1).join(", ") + " and " + xs.at(-1) : xs[0]!, span = ([a, b]: readonly [number, number]) => a === b ? m(a) : `${a.toFixed(2)} to ${m(b)}`;

/** In the open: whether they need not lean, and what is to spare as they then stand. */
const spare = (w: ManifestWork, b: Body, a: Answer): { upright: boolean; cm: number } => { const up = Math.max(...short(w, b, w.stand!.at[2], "upright")), upright = up < -w.range; return { upright, cm: cm(upright ? up : a.sure.short) }; };
/** The answer in the open, in two sentences: who sees it, and who reaches it, by how much. */
function openly(w: ManifestWork, { of }: Scan[number]): [see: string, reach: string] {
  const { on, over } = w.stand!, n = w.points.length, who = BODIES.map((b) => "the " + low(b.label)), same = of.every((a) => a.sight === of[0]!.sight && a.sees === of[0]!.sees);
  if (!usable(w, w.stand!.at[2]).length) return [`There is no room to stand here: the model is in the way.`, ""];
  const sees = (a: Answer, s: string) => a.sight === "yes" ? `see${s} all ${n} ${w.things}` : a.sight === "no" ? `see${s} ${a.sees ? `${a.sees} of the ${n} ${w.things}` : `none of the ${n} ${w.things}`}` : `may or may not see all ${n} ${w.things}: too close to call`;
  const reach = of.map((a, i) => { const s = spare(w, BODIES[i]!, a); return a.reach === "yes" ? `${who[i]} reaches all ${n}${s.upright ? " without leaning" : ", leaning forward"}, with ${s.cm} cm to spare` : a.reach === "no" ? `${who[i]}'s arm is ${cm(a.best.short)} cm too short, even leaning forward until the back is level` : `whether ${who[i]} reaches them all, leaning forward, is too close to call`; });
  return [`Standing upright on the ${on}, ${same ? `both ${sees(of[0]!, "")}` : of.map((a, i) => `${who[i]} ${sees(a, "s")}`).join(", ")}.`, `By hand${over ? `, over the ${low(over.label)}` : ""}: ${reach.join("; ")}.`];
}
/** The answer in two sentences: from where both see it, and who can reach it. */
export function verdict(w: ManifestWork, all: Scan): [see: string, reach: string] {
  if (!w.opening) return openly(w, all[0]!);
  const things = `all ${w.points.length} ${w.things}`, see = bothSee(all), ever = BODIES.some((_, i) => all.some((x) => x.of[i]!.sight !== "no")), to = BODIES.map((b, i) => ({ who: "the " + low(b.label), ...reachOf(all, i) }));
  // is one opening enough, for both and at every one of those heights?
  const one = see && w.sight.stand.some((_, k) => all.filter((x) => x.edge >= see[0] && x.edge <= see[1]).every((x) => BODIES.every((b) => count(inSight(w, feetAt(w, x.edge) + b.eye, [k])) === w.points.length)));
  const close = to.filter((t) => t.word === CLOSE), no = to.filter((t) => t.word === "no"), yes = to.filter((t) => t.word === "yes"), heights = (t: typeof to[number]) => `${list(t.at.map(span))} for ${t.who}`;
  return [see ? `Standing upright${one ? "" : " and going round the openings"}, both see ${things} from a platform ${span(see)} below ${one ? "the" : "their"} lower edge.` : ever ? `At no height do both see ${things} for certain.` : `Standing upright, nobody sees ${things} from any height.`,
    [...(yes.length ? [`By hand, leaning in, ${yes.length === to.length ? "both reach" : yes[0]!.who + " reaches"} ${things}: at ${list(yes.map(heights))}.`] : []),
      ...(close.length ? [`Reaching them all, leaning in, is too close to call, and only at ${list(close.map(heights))}. Try it on a mock-up.`] : []),
      ...(no.length ? [`${no.length === to.length ? "Nobody reaches" : upper(no[0]!.who) + " does not reach"} them all by hand, even leaning in until the back is level: at best ${list(no.map((t, i) => i ? `${t.who}'s ${cm(t.short)} cm` : `${t.who}'s arm is ${cm(t.short)} cm too short`)).replace(" and ", ", ")}.`] : [])].join(" ")];
}
/** The same in a line, for a list. */
export function brief(w: ManifestWork): string {
  const all = scan(w), words = BODIES.map((_, i) => reachOf(all, i).word);
  return `${bothSee(all) ? "Both can see them" : "Not everybody sees them"}; ${words.every((x) => x === "yes") ? "both reach them" : words.every((x) => x === "no") ? "nobody reaches them by hand" : "too close to call whether they reach them"}`;
}

export interface Reaching { head: Node[]; body: Node[]; note: string; /** what the picture shows, in words on it */ aside: HTMLElement; /** puts it in the picture again */ draw(): void }
/** `show`: puts it in the picture. `shown`: what the address says: `who` is in the picture and how far `below` the opening the platform is.
 *  `note` writes there what is so now, `to` is the address with something changed. */
export function startReach(every: readonly ManifestWork[], w: ManifestWork, shown: At, to: (change: At) => string, note: (change: At) => void, show: (s: Scene) => void): Reaching {
  const all = scan(w), first = all[0]!.edge, last = all.at(-1)!.edge, n = w.points.length, at = (e: number) => (e - first) / (last - first) * 100;
  const named = (b: Body) => b.label.toLowerCase().replace(/\W+/g, "-"); let who = BODIES.find((b) => named(b) === shown.who) ?? BODIES[0]!;
  // the first height shown, if the address has none: the middle of where both see it all, or else where the most do
  const good = bothSee(all), sure = (x: Scan[number]) => x.of.filter((a) => a.sight === "yes").length;
  const near = (e: number) => all.reduce((a, x) => Math.abs(x.edge - e) < Math.abs(a.edge - e) - 1e-9 ? x : a);
  const usual = good ? near((good[0] + good[1]) / 2) : all.reduce((a, x) => sure(x) > sure(a) ? x : a); let now = Number(shown.below) ? near(Number(shown.below)) : usual;
  const noted = () => note({ below: now === usual ? undefined : now.edge.toFixed(2), who: who === BODIES[0] ? undefined : named(who) }); noted();

  /** A bar over all heights: filled where it is a yes, an outline where it is too close to call. */
  const bar = (i: number, word: (a: Answer) => Word, cls: string) => {
    const s = svg("svg", { viewBox: "0 0 100 10", preserveAspectRatio: "none", "aria-hidden": "true", class: cls }), step = 100 / (all.length - 1) / 2;
    for (const [x, kind] of [["yes", "cp-sure"], [CLOSE, "cp-close"]] as const) for (const [a, b] of stretches(all, (y) => word(y.of[i]!) === x)) { const from = Math.max(0, at(a) - step); s.append(svg("rect", { x: from, width: Math.min(100, at(b) + step) - from, y: .5, height: 9, class: kind })); }
    return s;
  };
  const told = (i: number, word: (a: Answer) => Word, what: string) => { const yes = stretches(all, (y) => word(y.of[i]!) === "yes"); return `${what} for certain: ${yes.length ? yes.map(([a, b]) => `${m(a)} to ${m(b)}`).join(", ") : "at no height"}`; };
  const rows = BODIES.map((b, i) => {
    const sees = h("strong"), arm = h("strong"), bars = w.opening ? [bar(i, (a) => a.sight, "cp-sees"), bar(i, (a) => a.reach, "cp-arm")] : [], row = h("button", "cp-body", h("span", "cp-name", h("strong", null, b.label), " ", h("small", null, b.means)), h("span", null, sees), bars[0], h("span", null, arm), bars[1]);
    row.type = "button"; row.title = `${w.opening ? `${told(i, (a) => a.sight, "Sees them all")}. ${told(i, (a) => a.reach, "Reaches them all")}. ` : ""}Click to put this person in the picture.`; row.onclick = () => { who = b; draw(); noted(); };
    return { b, i, row, sees, arm };
  });
  const height = h("strong"), slider = h("input"); slider.type = "range"; slider.min = "0"; slider.max = String(all.length - 1); slider.step = "1"; slider.setAttribute("aria-label", "Platform below the opening's lower edge"); slider.oninput = () => { now = all[Number(slider.value)]!; draw(); }; slider.onchange = noted;
  const lanes = w.opening ? h("div", "cp-lanes", slider, ...rows.map((r) => r.row), h("p", "cp-scale", h("span", null, m(first)), h("span", null, m(last)))) : h("div", "cp-lanes cp-flat", ...rows.map((r) => r.row)), aside = h("p", "cp-aside cp-seen");
  const say = (e: HTMLElement, word: Word, text: string) => { e.textContent = text; e.className = "cp-w-" + (word === "yes" ? "yes" : word === "no" ? "no" : "close"); };
  function draw() {
    const { edge, of } = now, feet = feetAt(w, edge), ways = usable(w, feet), o = w.opening;
    slider.value = String(all.indexOf(now)); height.textContent = m(edge); lanes.style.setProperty("--at", String(at(edge) / 100));
    for (const { b, i, row, sees, arm } of rows) {
      const a = of[i]!; row.setAttribute("aria-pressed", String(b === who));
      say(sees, a.sight, a.sight === "yes" ? `Sees all ${n}` : a.sight === "no" ? !ways.length ? "No room to stand" : a.sees ? `Sees ${a.sees} of ${n}` : "Sees none" : "Sight: " + CLOSE);
      say(arm, a.reach, a.reach === "yes" ? `Reaches all ${n}${o ? "" : `, ${spare(w, b, a).cm} cm to spare`}` : a.reach === "no" ? Number.isFinite(a.best.short) ? `Arm ${cm(a.best.short)} cm too short` : "Reaches none" : "Reach: " + CLOSE);
    }
    slider.setAttribute("aria-valuetext", `${m(edge)}. ` + rows.map(({ b, sees, arm }) => `${b.label}: ${low(sees.textContent!)}, ${low(arm.textContent!)}.`).join(" "));
    // the picture: at the opening with the most room to stand, so that it stays the same one while the height changes
    const body = who, z = feet + body.eye, k = w.sight.stand.reduce((a, x, j, s) => x < s[a]! ? j : a, 0), bits = inSight(w, z, ways.includes(k) ? [k] : []), seen = count(bits), whole = count(inSight(w, z, ways));
    const rest = whole - seen; aside.replaceChildren(ways.includes(k) ? h("span", null, `From ${o ? "this opening" : "here"}: ${seen} of ${n} in sight`) : h("span", null, o ? "The model is in the way of a platform this low" : "The model is in the way of somebody here"), ...(rest > 0 ? [h("span", null, `${rest} more from the other openings`)] : []), ...(o && o.count > ways.length && ways.length ? [h("span", null, `Room to stand at ${ways.length} of ${o.count} openings`)] : []));
    show({ body, place: k, feet, edge, points: w.points.map((p, j) => ({ at: p, seen: !!(bits >> j & 1) })) });
  }
  draw();
  const o = w.opening, where = (y: ManifestWork) => y.opening ? `through the ${y.opening.label}` : `standing on the ${y.stand!.on}`;
  const ways = every.length > 1 ? [h("nav", "cp-ways cp-works", ...every.map((y) => { const a = link(y.label, () => to({ reach: y.id, below: undefined })); if (y === w) a.setAttribute("aria-current", "page"); return a; }))] : []; ways[0]?.setAttribute("aria-label", "Work");
  const more = h("details", "cp-more", h("summary", null, "How this is worked out"), h("ul", "cp-misses", ...[
    `The sizes this rests on can be ${cm(w.range)} cm off together. What is nearer to a limit than that is too close to call.`,
    `Seeing is worked out standing upright${o ? ", with the eyes at the opening" : " and facing the work"}; reaching, leaning ${o ? "in" : "forward"}. Whether they see what they reach for while they lean is not worked out.`,
    `Leaning ${o ? "in" : "forward"} is worked out twice: from the hips with a straight back, and with the back rounded${o ? " over the edge" : ""}. Where the two disagree it is too close to call. It stops when the back is level: bending lower reaches more, but is no posture to work in.`,
    "Reach is to the knuckles of a straight arm: enough to touch, not to pull hard. A longer tool can turn something further away, but not place or hold it.",
    "People of one height differ by a few centimetres in arm length, and a shoulder pushed forward reaches further. Neither is counted.",
    ...(o ? ["An opening counts where the model leaves room to stand in front of it, 40 cm wide and 30 cm deep. Each needs a platform of its own."] : [`The front of the body is where the model says that people stand, on the ${w.stand!.on}; they do not step closer or to the side.`]),
    ...(w.stand?.over ? [`The ${low(w.stand.over.label)} counts as a block as high as its highest point. Arm and chest may touch it: where they must not, the real reach is shorter.`] : []),
    "Parts that come off before this work are gone. What is left can hide something here, and that is counted. Whether it blocks the arm is not, so the real reach can be shorter. Seeing means a clear line: light is not judged. Hoses and other people are left out.",
    "Both are US Army personnel of a survey of 2012, in work clothes and shoes. Nobody kneels, climbs in or uses a ladder.",
  ].map((s) => h("li", null, s))));
  return {
    head: [h("p", "cp-about", every.length > 1 ? upper(where(w)) : `${w.label}, ${where(w)}`)], note: "From the model only. A real site has to be measured.", aside, draw,
    body: [...ways, h("div", "cp-verdict", ...verdict(w, all).filter((s) => s).map((s) => h("p", null, s))), ...(o ? [h("div", "cp-height", h("span", null, "Platform below the opening's lower edge"), height)] : []), lanes, ...(o ? [h("p", "cp-keys", h("span", "cp-sure", "yes"), h("span", "cp-close", CLOSE), h("span", "cp-never", "no"))] : []), more],
  };
}
