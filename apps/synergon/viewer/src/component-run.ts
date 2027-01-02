// A simulation of a component, as the component page runs it: what a person sets, what happened, what they read over time, and the clock.
// What is simulated, and how, is the simulation's own (simulations/); component-app.ts owns the page. Nothing here knows a component by name.
import type { BoxModel } from "../../packages/place/cargo.ts";
import type { ComponentCard, Fact } from "../../shared/component-card.ts";
import type { RoomRelease } from "../../shared/room.ts";
import type { Note, Read, Reading, Run, Settings, Simulation } from "../../shared/simulation.ts";
import type { At } from "./component-address.ts";
import { KNOWN } from "./component-facts.ts"; import { number, sign } from "../../packages/bar/words.ts";
import { button, h, refill } from "../../packages/bar/dom.ts";
import { icon } from "../../packages/bar/icons.ts";
import type { Lesson } from "./component-lesson.ts"; import { STRIDE } from "./drive-pace.ts"; import { pictureChoice } from "./drive-picture.ts";
import type { Drive } from "./drive-stage.ts";
import { ownKeys } from "@leitbild/view"; import { kept, type OwnSetting } from "../../packages/bar/own.ts"; import { clock, ends, keyCap, known, plain, told } from "../../packages/bar/words.ts";

/** How many times faster than life it can run where it says nothing of its own, and how many seconds its curves show at life speed: the curves move equally fast at each. */
const FASTER = [1, 10, 60], WINDOW = 60;
/** What turns is shown this many times slower: at its real speed nothing would be seen. What is steered turns as fast as it does (drive-blur.ts). */
const SLOWER = 60;
/** The curves: their own units across and down, milliseconds between two drawings. */
const WIDE = 300, HIGH = 36, EVERY = 60;


export interface Running { head: Node[]; body: Node[]; note: string; bar: Node[]; aside?: HTMLElement; /** It draws a picture of its own over the model's (a machine that is steered): when that is there */ ready?: Promise<void>; /** puts the model as the run is now, once it is there */ stand(): void; stop(): void }
/** What the page does for it: shows a fact, lights places of the model (a part, or "part:material"), marks those past a limit, draws them as warm as they are (0 to 1), puts joints
 *  where they stand now and turns parts, each by its angle. */
export interface Page { row(f: Fact): HTMLElement; light(parts: readonly string[]): void; mark(parts: Readonly<Record<string, 1 | 2>>): void; warm(parts: Readonly<Record<string, number>>): void; move(joints: Readonly<Record<string, number>>, angles: Readonly<Record<string, number>>): void; /** says in the address how it began and what is set */ note(change: At): void; /** where a machine that is steered is drawn, and its model */ stage?: HTMLElement; release?: RoomRelease; /** the box it carries, if it carries any */ box?(): Promise<BoxModel | undefined> | undefined; /** what is learned on it */ lesson?: Lesson }

const svg = <K extends keyof SVGElementTagNameMap>(tag: K, has: Record<string, string | number>) => { const e = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const [k, v] of Object.entries(has)) e.setAttribute(k, String(v)); return e; };
const place = (r: Reading) => r.part && (r.made ? `${r.part}:${r.made}` : r.part);
/** The top of a curve's scale: where it stands at first, or higher in quarters of that, as high as the curve goes. */
export const scaleTop = (r: Pick<Reading, "from" | "to" | "end">, highest: number) => { const part = (r.to - r.from) / 4; return Math.min(r.end ?? Infinity, Math.max(r.to, r.from + Math.ceil((highest - r.from) / part - 1e-6) * part)); };

interface Sample { t: number; is: Read }
interface Plot { reading: Reading; marks: { at: number; label: string; low: boolean; last: boolean; line: SVGLineElement }[]; value: HTMLElement; line: SVGPathElement; band: SVGPathElement; when: SVGPathElement; cross: SVGLineElement }

/** `shown`: what the address says: where it `start`s and what is `set.<setting>` otherwise than usual then. Such a run waits at 0:00, so that
 *  nobody misses what follows. */
export function startRun(card: ComponentCard, sim: Simulation, shown: At, page: Page): Running {
  const { values, joints = {} } = card.simulation!, turning = (sim.turns ?? []).map((t) => ({ ...t, angle: 0 })), moved = Object.entries(joints), speeds = sim.speeds ?? FASTER, steered = !!sim.controls && !!page.stage && !!page.release;
  let run!: Run, start = "", usual: Settings = {}, playing = true, faster = speeds[0]!, samples: Sample[] = [], changes: number[] = [], look: number | undefined, pointed: Read, frame = 0, last = performance.now(), drawn = 0, drive: Drive | undefined, gone = false, stood = "";
  const noted = () => page.note({ ...Object.fromEntries(Object.keys(shown).filter((k) => k.startsWith("set.")).map((k) => [k, undefined])), start: start === sim.starts[0]!.id ? undefined : start, ...Object.fromEntries(sim.settings.map((s) => ["set." + s.id, run.settings[s.id] === usual[s.id] ? undefined : run.settings[s.id]])) });
  function begin(from: string, at: At = {}) {
    run = sim.begin(values, from); start = from; usual = run.settings;
    const other = sim.settings.flatMap((s) => { const o = s.options.find((x) => x.id === at["set." + s.id]); return o && o.id !== usual[s.id] && !run.cannot(s.id, o.id) ? [[s.id, o.id]] : []; });
    if (other.length) run.set(Object.fromEntries(other)); playing = !other.length && !steered; samples = [{ t: 0, is: run.read() }]; changes = []; look = undefined; noted();
  }
  const angles = () => Object.fromEntries(turning.flatMap((t) => t.parts.map((p) => [p, t.angle])));
  /** The model as these readings say. */
  const stand = (is: Read) => page.move(Object.fromEntries(moved.map(([id, { by, times }]) => [id, ends(is[by]!)[1] * times])), angles());
  /** What is drawn as warm as it is: a band at the middle of what it can be. */
  const scale = sim.warmth, warm = (is: Read) => { if (scale) page.warm(Object.fromEntries(scale.of.flatMap(({ by, parts }) => { const [lo, hi] = ends(is[by]!), k = ((lo + hi) / 2 - scale.from) / (scale.to - scale.from); return parts.map((p) => [p, k]); }))); };
  begin((sim.starts.find((s) => s.id === shown.start) ?? sim.starts[0]!).id, shown);

  // ---- what a person sets
  const settings = h("div", "cp-set"), choose = (id: string, option: string) => { const no = run.cannot(id, option); if (run.settings[id] === option || no && !steered) return; run.set({ [id]: option }); /* what is steered says itself why not */ if (no) { draw(); drive?.changed(); return; } changes.push(run.time); noted(); sample(); drawSettings(); draw(); drive?.changed(); };
  const anew = (from = start) => { begin(from); drive?.begin(); drawBar(); drawSettings(); draw(); }, startButton = (s: Simulation["starts"][number]) => button(s.label, () => anew(s.id));
  const picture = steered ? pictureChoice() : undefined;
  // the keys that stand beside the switches are one's own where somebody changed them, and both where its two ways to drive have different ones
  const own = ownKeys(window), keyed = () => steered ? kept({ controls: sim.controls!, settings: sim.settings }, [page.release!.asset], own.read()).settings : sim.settings, keysOf = ({ by, easy }: OwnSetting["options"][number]) => [...new Set([keyCap(by), keyCap(easy)])].filter((k) => k).join(" / ") || undefined;
  const drawSettings = () => refill(settings, ...keyed().map((s: OwnSetting) => {
    const why = s.options.map((o) => run.cannot(s.id, o.id)).find((x) => x), caps = s.options.map((o) => steered ? keysOf(o) : undefined), same = caps[0] && caps.every((k) => k === caps[0]), cap = (k?: string) => k ? h("kbd", null, k) : null;      // a key that goes to the next position stands beside the name
    return h("div", null, h("span", null, s.label, same ? cap(caps[0]) : null, why ? h("small", null, why) : null), h("span", "cp-ways", ...s.options.map((o, i) => {
      const b = button(o.label, () => choose(s.id, o.id)); if (!same && caps[i]) b.append(cap(caps[i])!);
      b.setAttribute("aria-pressed", String(run.settings[s.id] === o.id)); b.setAttribute("aria-label", `${s.label}: ${o.label}`); if (run.cannot(s.id, o.id)) b.setAttribute("aria-disabled", "true"); return b;
    })));
  }), ...(picture ? [picture.row] : []), h("div", "cp-again", h("span", null, "Start again"), h("span", "cp-starts", ...sim.starts.map(startButton))));

  const forgets = own.heard(() => drawSettings());
  // ---- what happened, the latest on top: it stays, so that nobody has to catch it
  const notes = h("ol", "cp-notes"); notes.setAttribute("role", "log"); notes.setAttribute("aria-label", "What happened"); notes.tabIndex = 0;
  let written = "";
  const drawNotes = (all: readonly Note[]) => {
    const key = all.map((n) => n.over ?? "").join() + all[0]!.text; if (key === written) return; written = key;
    notes.replaceChildren(...all.map((n) => h("li", n.grave ? (n.grave > 1 ? "cp-stop" : "cp-alarm") + (n.over === undefined ? "" : " cp-over") : null, h("time", null, clock(n.t)), h("span", null, n.text, n.over === undefined || n.over === n.t ? null : h("small", null, ` Until ${clock(n.over)}.`)))).reverse()); notes.scrollTop = 0;
  };

  // ---- what a person reads
  const plots: Plot[] = sim.readings.filter((r) => !r.unseen).map((reading) => {
    // the gravest is the highest, or, of those that are passed downwards, the lowest
    const marks = (reading.marks ?? []).map((m) => ({ at: values[m.need] as number, label: m.label, low: !!m.low })).sort((a, b) => a.at - b.at).map((m, _, all) => { const side = all.filter((x) => x.low === m.low), last = m === (m.low ? side[0] : side.at(-1)); return { ...m, last, line: svg("line", { class: "cp-limit" + (last ? " cp-last" : ""), x1: 0, x2: WIDE }) }; });
    return { reading, marks, value: h("span", "cp-now"), line: svg("path", { class: "cp-line" }), band: svg("path", { class: "cp-band" }), when: svg("path", { class: "cp-when" }), cross: svg("line", { class: "cp-cross", y1: 0, y2: HIGH }) };
  });
  const rows = h("div", "cp-read", ...plots.map((p) => {
    const { reading: r, marks } = p, pic = svg("svg", { viewBox: `0 0 ${WIDE} ${HIGH}`, preserveAspectRatio: "none", "aria-hidden": "true" });
    pic.append(svg("line", { class: "cp-base", x1: 0, x2: WIDE, y1: HIGH - 1, y2: HIGH - 1 }), ...marks.map((m) => m.line), p.when, p.band, p.line, p.cross);
    const row = h("section", null, h("h3", null, r.label, marks.length ? h("small", null, marks.map((m) => `${m.label}\u00a0${plain(r, m.at)}`).join(", ") + "\u00a0" + sign(r.unit).sign) : null), pic as unknown as HTMLElement, p.value), at = place(r), parts = at ? [at] : [];
    row.onpointerenter = () => page.light(parts); row.onpointerleave = () => { page.light([]); look = undefined; draw(); };
    pic.onpointermove = (e) => { const b = pic.getBoundingClientRect(), [from, to] = span(); point(from + (e.clientX - b.left) / b.width * (to - from)); };
    return row;
  }));
  /** An earlier moment, by pointer or by the arrow keys: every value then is the one of that moment. */
  const point = (t?: number) => { look = t === undefined ? undefined : Math.min(run.time, Math.max(span()[0], t)); draw(); };
  rows.tabIndex = 0; rows.setAttribute("role", "group"); rows.setAttribute("aria-label", "Curves. The left and right arrow keys show an earlier moment.");
  rows.onkeydown = (e) => { const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (e.key === "Escape") point(); else if (by) { e.preventDefault(); const [from, to] = span(); point((look ?? run.time) + by * (to - from) / 60); } }; rows.onblur = () => point();
  const from0 = h("span"), at0 = h("strong"), to0 = h("span"), axis = h("div", "cp-axis", from0, at0, to0); rows.append(axis);
  const span = (): [number, number] => { const w = WINDOW * faster; return [Math.max(0, run.time - w), Math.max(w, run.time)]; };
  const sample = () => { samples.push({ t: run.time, is: run.read() }); if (samples.length > 2 && samples[1]!.t < run.time - WINDOW * Math.max(...speeds)) samples.shift(); };
  function draw() {
    const [from, to] = span(), x = (t: number) => (t - from) / (to - from) * WIDE;
    // one point a half-unit of width is as fine as it shows
    const shown: Sample[] = []; for (let i = 0; i < samples.length; i++) { const s = samples[i]!; if (s.t < from && samples[i + 1] && samples[i + 1]!.t < from) continue; if (!shown.length || i === samples.length - 1 || x(s.t) - x(shown.at(-1)!.t) > .5 || s.t === samples[i + 1]?.t || s.t === samples[i - 1]?.t) shown.push(s); }
    const at = look === undefined ? samples.at(-1)! : samples.reduce((a, s) => Math.abs(s.t - look!) < Math.abs(a.t - look!) ? s : a), when = changes.filter((t) => t >= from).map((t) => `M${x(t).toFixed(1)} 0V${HIGH - 1}`).join(""), past: Record<string, 1 | 2> = {};
    for (const p of plots) {
      const r = p.reading, all = shown.map((s) => ends(s.is[r.id]!)), top = scaleTop(r, Math.max(...all.map((v) => v[1]))), y = (v: number) => (HIGH - 2 - Math.min(1, Math.max(0, (v - r.from) / (top - r.from))) * (HIGH - 4)).toFixed(1);
      const of = (k: 0 | 1) => shown.map((s, i) => `${Math.max(0, x(s.t)).toFixed(1)} ${y(all[i]![k])}`), hi = of(1), wide = Array.isArray(at.is[r.id]);
      p.line.setAttribute("d", "M" + hi.join("L") + (wide ? "M" + of(0).join("L") : "")); p.band.setAttribute("d", wide ? "M" + [...hi, ...of(0).reverse()].join("L") + "Z" : ""); p.when.setAttribute("d", when || "M0 0");
      for (const m of p.marks) { m.line.setAttribute("y1", y(m.at)); m.line.setAttribute("y2", y(m.at)); }
      const over = (s: Sample) => { const [lo, hi] = ends(s.is[r.id]!), m = p.marks.find((m) => m.low && lo <= m.at) ?? p.marks.findLast((m) => !m.low && hi >= m.at); return m && { label: m.label, low: m.low, grave: m.last ? 2 as const : 1 as const }; }, then = over(at), now = over(samples.at(-1)!);
      const where = place(r); if (now && where) past[where] = Math.max(now.grave, past[where] ?? 0) as 1 | 2;
      p.value.replaceChildren(h("span", null, known(r, at.is[r.id]!)), ...(then ? [h("small", then.grave > 1 ? "cp-stop" : "cp-alarm", then.grave > 1 && then.label === "stop" ? "past stop limit" : `${then.low ? "below" : "past"} the ${then.label}`)] : []));
      p.cross.style.display = look === undefined ? "none" : ""; p.cross.setAttribute("x1", x(at.t).toFixed(1)); p.cross.setAttribute("x2", x(at.t).toFixed(1));
    }
    from0.textContent = clock(from); to0.textContent = clock(to); at0.textContent = look === undefined ? "" : clock(at.t); at0.style.left = x(at.t) / WIDE * 100 + "%";
    pointed = at.is; time.textContent = clock(run.time); page.mark(past); warm(pointed); drawNotes(run.notes()); if (moved.length && !steered) stand(pointed);
  }

  // ---- the clock
  const time = h("span", "cp-count"), go = (on = !playing) => { if (on === playing) return; playing = on; drive?.begun(on); drawBar(); }, play = button("", () => go(), "cp-tool cp-main"), paces = h("span", "cp-ways"); paces.title = "How many times faster than life"; time.title = "Time since the start";
  const drawBar = () => {
    // where the machine is driven, a picture: to go, or to wait; its word for those who cannot see it
    const word = playing ? "Pause" : run.time ? "Go on" : "Start"; refill(play, h("span", null, word), ...steered ? [icon(playing ? "pause" : "play")] : []); play.title = word; play.setAttribute("aria-label", word);
    refill(paces, ...speeds.map((f) => { const b = button(number(f) + "×", () => { faster = f; drawBar(); draw(); }, "cp-tool"); b.setAttribute("aria-pressed", String(f === faster)); b.setAttribute("aria-label", f === 1 ? "As fast as life" : `${number(f)} times faster than life`); return b; }));
  };
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches, spins = turning.length > 0 && !calm && !steered;
  function tick(now: number) {
    const real = Math.min(steered ? STRIDE / 1000 : 1, (now - last) / 1000); last = now; frame = requestAnimationFrame(tick); drive?.steer(real, playing); if (!playing) { drive?.show(real, false); return; }
    run.go(real * faster); const set = Object.values(run.settings).join(); if (set !== stood) { stood = set; drawSettings(); drive?.changed(); }
    const is = run.read(); if (spins) for (const t of turning) t.angle = (t.angle + ends(is[t.by]!)[1] * 2 * Math.PI / 60 * real / SLOWER) % (2 * Math.PI);
    if (drive) drive.show(real, true); else if (spins || moved.length) stand(look === undefined ? is : pointed);
    if (now - drawn > EVERY) { drawn = now; sample(); draw(); }
  }

  // ---- what it runs on
  const facts = Object.values(sim.needs).flatMap((n) => { const i = n.fact.lastIndexOf("/"), from = n.own ? card.simulation!.own : i < 0 ? card.facts : card.parts.find((p) => p.id === n.fact.slice(0, i))?.facts ?? []; return from.find((f) => f.name === n.fact.slice(i + 1)) ?? []; });
  const weak = facts.filter((f) => KNOWN[f.known ?? ""]?.tone === "weak").length, fold = h("details", "cp-fold", h("summary", null, `The ${facts.length} values it runs on${weak ? `, ${weak} of them estimates` : ""}`)); fold.ontoggle = () => { if (fold.open && fold.children.length < 2) fold.append(h("div", "cp-facts", ...facts.map(page.row))); };

  drawSettings(); drawBar(); draw(); frame = requestAnimationFrame((t) => { last = t; tick(t); });
  // a machine that is steered stands in a yard of its own; the code for that is fetched only now
  const ready = steered ? import("./drive-stage.ts").then((m) => m.openDrive({ stage: page.stage!, facts: card.facts, picture: picture!, bar: [play, time], again: sim.starts.filter((s) => !page.lesson || s.id === page.lesson.job.begin).map((s) => startButton(s)), lesson: page.lesson, release: page.release!, box: page.box?.(), sim, joints, turns: turning.map(({ by, parts }) => ({ by, nodes: parts.flatMap((id) => card.parts.find((p) => p.id === id)?.node ?? []) })), eye: shown.eye, usual: () => usual, anew: () => anew(), run: () => run, choose, play: go, seen: (eye) => page.note({ eye }) })).then((d) => { if (gone) { d.stop(); return; } drive = d; d.show(0, false); }) : undefined;
  const about = h("p", "cp-about", sim.about); about.onclick = () => about.classList.toggle("cp-whole");
  return {
    head: [about], body: [settings, notes, rows, h("h2", "cp-head2", "What to bear in mind"), h("ul", "cp-misses", ...sim.misses.map((x) => h("li", null, x))), fold], note: sim.note,
    bar: steered ? [] : [play, paces, time], ...(ready ? { ready } : {}), ...(spins || scale ? { aside: h("p", "cp-aside", ...(spins ? [`What turns is shown ${SLOWER} times slower`] : []), ...(scale ? [h("span", "cp-warmth", `${scale.what}: ${told({ unit: scale.unit, digits: 0 }, scale.from)}`, h("i", null), told({ unit: scale.unit, digits: 0 }, scale.to))] : [])) } : {}), stand() { stand(pointed); warm(pointed); }, stop() { forgets(); gone = true; cancelAnimationFrame(frame); drive?.stop(); for (const t of turning) t.angle = 0; page.move({}, angles()); page.light([]); page.mark({}); if (scale) page.warm({}); },
  };
}
