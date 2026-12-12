// A simulation of a component, as the component page runs it: what a person sets, what they read over time, and the clock. What is
// simulated, and how, is the simulation's own (simulations/); component-app.ts owns the page. Nothing here knows a component by name.
import type { ComponentCard, Fact } from "../../shared/component-card.ts";
import type { Read, Reading, Run, Simulation } from "../../shared/simulation.ts";
import { KNOWN, number, sign } from "./component-facts.ts";
import { button, h, refill } from "./dom.ts";

/** How many times faster than life it can run, and how many seconds its curves show at life speed: the curves move equally fast at each. */
const FASTER = [1, 10, 60], WINDOW = 60;
/** What turns is shown this many times slower: at its real speed nothing would be seen. */
const SLOWER = 60;
/** The curves: height, the room at the right for what the limits are called, milliseconds between two drawings. */
const HIGH = 38, WIDE = 320, EDGE = 58, EVERY = 60;

export interface Running { head: Node[]; body: Node[]; note: string; bar: Node[]; says: HTMLElement; stop(): void }
/** What the page does for it: shows a fact, lights parts of the model, turns some of them by an angle. */
export interface Page { row(f: Fact): HTMLElement; light(parts: readonly string[]): void; turn(parts: readonly string[], angle: number): void }

const svg = <K extends keyof SVGElementTagNameMap>(tag: K, has: Record<string, string | number>) => { const e = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const [k, v] of Object.entries(has)) e.setAttribute(k, String(v)); return e; };
const clock = (t: number) => { const s = Math.floor(t), two = (x: number) => String(x).padStart(2, "0"); return (s >= 3600 ? Math.floor(s / 3600) + ":" + two(Math.floor(s / 60) % 60) : String(Math.floor(s / 60))) + ":" + two(s % 60); };
const ends = (v: Read[string]): readonly [number, number] => typeof v === "number" ? [v, v] : v;
/** "288 °C", "55 to 288 °C". */
export const told = (r: Pick<Reading, "unit" | "digits">, v: Read[string]) => { const { sign: s, of } = sign(r.unit), [lo, hi] = ends(v).map((x) => number(Number(of(x).toFixed(r.digits)))); return (lo === hi ? lo! : `${lo} to ${hi}`) + (s ? " " + s : ""); };

interface Sample { t: number; is: Read }
interface Plot { reading: Reading; marks: { at: number; label: string }[]; value: HTMLElement; line: SVGPathElement; band: SVGPathElement; when: SVGPathElement; cross: SVGLineElement }

export function startRun(card: ComponentCard, sim: Simulation, page: Page): Running {
  const values = card.simulation!.values, turning = sim.turns?.parts ?? [];
  let run: Run = sim.begin(values, sim.starts[0]!.id), playing = true, faster = FASTER[0]!, samples: Sample[] = [{ t: 0, is: run.read() }], changes: number[] = [], look: number | undefined, angle = 0, frame = 0, last = performance.now(), drawn = 0;

  // ---- what a person sets
  const settings = h("div", "cp-set"), says = h("div", "cp-says"); says.setAttribute("role", "status");
  const drawSettings = () => refill(settings, ...sim.settings.map((s) => h("div", null, h("span", null, s.label), h("span", "cp-ways", ...s.options.map((o) => {
    const b = button(o.label, () => { if (run.settings[s.id] === o.id) return; run.set({ [s.id]: o.id }); changes.push(run.time); sample(); drawSettings(); draw(); }); b.setAttribute("aria-pressed", String(run.settings[s.id] === o.id)); b.setAttribute("aria-label", `${s.label}: ${o.label}`); return b;
  })))));

  // ---- what a person reads
  const y = (r: Reading, v: number) => HIGH - 2 - Math.min(1, Math.max(0, (v - r.from) / (r.to - r.from))) * (HIGH - 4);
  const plots: Plot[] = sim.readings.map((reading) => {
    const marks = (reading.marks ?? []).map((m) => ({ at: values[m.need] as number, label: m.label })).sort((a, b) => a.at - b.at);
    return { reading, marks, value: h("output", "cp-now"), line: svg("path", { class: "cp-line" }), band: svg("path", { class: "cp-band" }), when: svg("path", { class: "cp-when" }), cross: svg("line", { class: "cp-cross", y1: 0, y2: HIGH }) };
  });
  const rows = h("div", "cp-read", ...plots.map((p) => {
    const { reading: r, marks } = p, right = WIDE - EDGE, pic = svg("svg", { viewBox: `0 0 ${WIDE} ${HIGH}`, role: "img", "aria-label": `${r.label} over time` });
    // the ends of the scale and the limits, named at the right; names that would meet are pushed apart
    const names = [{ at: r.from, label: "" }, ...marks, { at: r.to, label: "" }].map((m) => ({ ...m, y: y(r, m.at) })), said: typeof names = [];
    const limits = names.filter((m) => m.label); for (let i = 1; i < limits.length; i++) limits[i]!.y = Math.min(limits[i]!.y, limits[i - 1]!.y - 11);
    for (const m of [...limits, ...names.filter((n) => !n.label)]) if (said.every((s) => Math.abs(s.y - m.y) > 10)) said.push(m);
    pic.append(svg("line", { class: "cp-base", x1: 0, x2: right, y1: HIGH - 2, y2: HIGH - 2 }), ...marks.map((m, i) => svg("line", { class: "cp-limit" + (i === marks.length - 1 ? " cp-last" : ""), x1: 0, x2: right, y1: y(r, m.at), y2: y(r, m.at) })), p.when, p.band, p.line, p.cross,
      ...said.map((m) => { const t = svg("text", { class: "cp-scale", x: right + 6, y: Math.min(HIGH - 1, Math.max(8, m.y + 3.5)) }); t.textContent = (m.label ? m.label + " " : "") + number(Number(sign(r.unit).of(m.at).toFixed(r.digits))); return t; }));
    const row = h("section", null, h("h3", null, r.label), p.value, pic as unknown as HTMLElement), parts = r.part ? [r.part] : [];
    row.onpointerenter = () => page.light(parts); row.onpointerleave = () => { page.light([]); look = undefined; draw(); };
    pic.onpointermove = (e) => { const b = pic.getBoundingClientRect(), [from, to] = span(), x = (e.clientX - b.left) / b.width * WIDE; look = x > right ? undefined : Math.min(run.time, from + x / right * (to - from)); draw(); };
    return row;
  }));
  const axis = h("p", "cp-axis");
  const span = (): [number, number] => { const w = WINDOW * faster; return [Math.max(0, run.time - w), Math.max(w, run.time)]; };
  const sample = () => { samples.push({ t: run.time, is: run.read() }); if (samples.length > 2 && samples[1]!.t < run.time - WINDOW * FASTER.at(-1)!) samples.shift(); };
  function draw() {
    const [from, to] = span(), right = WIDE - EDGE, x = (t: number) => (t - from) / (to - from) * right;
    // one point a half-unit of width is as fine as it shows
    const seen: Sample[] = []; for (let i = 0; i < samples.length; i++) { const s = samples[i]!; if (s.t < from && samples[i + 1] && samples[i + 1]!.t < from) continue; if (!seen.length || i === samples.length - 1 || x(s.t) - x(seen.at(-1)!.t) > .5 || s.t === samples[i + 1]?.t || s.t === samples[i - 1]?.t) seen.push(s); }
    const at = look === undefined ? samples.at(-1)! : samples.reduce((a, s) => Math.abs(s.t - look!) < Math.abs(a.t - look!) ? s : a), when = changes.filter((t) => t >= from).map((t) => `M${x(t).toFixed(1)} 0V${HIGH - 2}`).join("");
    for (const p of plots) {
      const id = p.reading.id, of = (k: 0 | 1) => seen.map((s) => `${Math.max(0, x(s.t)).toFixed(1)} ${y(p.reading, ends(s.is[id]!)[k]).toFixed(1)}`), hi = of(1), wide = Array.isArray(at.is[id]);
      p.line.setAttribute("d", "M" + hi.join("L") + (wide ? "M" + of(0).join("L") : "")); p.band.setAttribute("d", wide ? "M" + [...hi, ...of(0).reverse()].join("L") + "Z" : ""); p.when.setAttribute("d", when || "M0 0");
      const over = p.marks.findLast((m) => ends(at.is[id]!)[1] >= m.at);
      p.value.replaceChildren(told(p.reading, at.is[id]!), ...(over ? [h("span", "cp-mark" + (over === p.marks.at(-1) ? " cp-danger" : ""), over.label)] : []));
      p.cross.style.display = look === undefined ? "none" : ""; p.cross.setAttribute("x1", x(at.t).toFixed(1)); p.cross.setAttribute("x2", x(at.t).toFixed(1));
    }
    axis.replaceChildren(h("span", null, clock(from)), h("strong", null, look === undefined ? "" : "at " + clock(at.t)), h("span", null, clock(to)));
    time.textContent = clock(run.time);
    const now = run.says(); if (says.dataset.now !== now.join("|")) { says.dataset.now = now.join("|"); says.replaceChildren(...now.map((x) => h("p", null, x))); }
  }

  // ---- the clock
  const time = h("output", "cp-count"), play = button("", () => { playing = !playing; drawBar(); }, "cp-tool cp-main"), paces = h("span", "cp-ways"), again = h("span", "cp-ways");
  paces.title = "How many times faster than life"; again.title = "Start again from here";
  const drawBar = () => {
    play.textContent = playing ? "Pause" : "Go on";
    refill(paces, ...FASTER.map((f) => { const b = button(f + "×", () => { faster = f; drawBar(); draw(); }, "cp-tool"); b.setAttribute("aria-pressed", String(f === faster)); b.setAttribute("aria-label", f === 1 ? "As fast as life" : `${f} times faster than life`); return b; }));
    again.replaceChildren(...sim.starts.map((s) => button(s.label, () => { run = sim.begin(values, s.id); samples = [{ t: 0, is: run.read() }]; changes = []; look = undefined; playing = true; drawBar(); drawSettings(); draw(); }, "cp-tool")));
  };
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function tick(now: number) {
    const real = Math.min(1, (now - last) / 1000); last = now; frame = requestAnimationFrame(tick); if (!playing) return;
    run.go(real * faster);
    if (turning.length && !calm) { angle = (angle + ends(run.read()[sim.turns!.by]!)[1] * 2 * Math.PI / 60 * real / SLOWER) % (2 * Math.PI); page.turn(turning, angle); }
    if (now - drawn > EVERY) { drawn = now; sample(); draw(); }
  }

  // ---- what it runs on
  const facts = Object.values(sim.needs).flatMap((n) => { const i = n.fact.lastIndexOf("/"), from = n.own ? card.simulation!.own : i < 0 ? card.facts : card.parts.find((p) => p.id === n.fact.slice(0, i))?.facts ?? []; return from.find((f) => f.name === n.fact.slice(i + 1)) ?? []; });
  const weak = facts.filter((f) => KNOWN[f.known ?? ""]?.tone === "weak").length, fold = h("details", "cp-fold", h("summary", null, `The ${facts.length} values it runs on, ${weak} of them estimates`)); fold.ontoggle = () => { if (fold.open && fold.children.length < 2) fold.append(h("div", "cp-facts", ...facts.map(page.row))); };

  drawSettings(); drawBar(); draw(); frame = requestAnimationFrame((t) => { last = t; tick(t); });
  return {
    head: [h("p", "cp-about", sim.about)], body: [settings, rows, axis, h("h2", "cp-head2", "What to bear in mind"), h("ul", "cp-misses", ...[...sim.misses, ...(turning.length && !calm ? [`What turns is shown ${SLOWER} times slower than it does.`] : [])].map((x) => h("li", null, x))), fold], note: sim.note, says,
    bar: [play, paces, time, h("span", "cp-again", h("span", "cp-label", "Start again"), again)], stop() { cancelAnimationFrame(frame); page.turn(turning, 0); page.light([]); },
  };
}
