// The driven machine: its picture fills the window, the page's panel included, and over it lies one small see-through overlay with the levers, which
// stand where the run says they stand, whoever moves them, and the readings. It is moved by its ground, made larger or smaller at its corner, and
// opens to show every key and switch. What a lever is comes from the run's own table: a control on one axis of a controller's stick is drawn along
// that axis, two on the same stick are one stick, one that goes only one way is a pedal; a setting that has a key or a button is a switch here.
import * as THREE from "three";
import { standing, type Control, type Read, type Run, type Setting, type Simulation } from "../../shared/simulation.ts";
import type { ManifestJoint } from "../../shared/manifest.ts";
import type { RoomRelease } from "../../shared/room.ts";
import { EYES, Yard, type Eye } from "./component-drive.ts";
import type { Lesson } from "./component-lesson.ts";
import { keyCap, told } from "./component-run.ts";
import { button, h } from "./dom.ts";
import { DriveInput, type Wishes } from "./drive-input.ts";
import css from "./drive.css" with { type: "text" };
import { disposeRoomAsset, loadRoomAsset, PlacedAsset } from "./room-assets-renderer.ts";
import { icon, store, stored } from "./room-controls.ts";

/** At most so many readings in the overlay (the first four while it is small), and so many points in a picture: a screen with fine pixels gets no more. */
const READINGS = 6, POINTS = 2.4e6;
/** The overlay's size beside the usual one: least, most; and where its place and size are kept. */
const LEAST = .75, MOST = 2.4, KEPT = "synergon.driveOverlay";
const most = (v: Read[string]) => typeof v === "number" ? v : v[1];
const short = (label: string) => label.split(",")[0]!;
/** What a foot works: a controller's trigger, or a pedal of a station. The first number in it is its place from the left. */
const foot = (c: Control) => c.by[1].map((k) => /pedal_(\d)/.exec(k)?.[1]).find(Boolean) ?? (c.by[1].some((k) => /^button[67]$/.test(k)) ? "9" : undefined);
const caps = (by?: readonly string[]) => { const k = keyCap(by); return k ? h("kbd", null, k) : null; };

/** One lever as it is drawn: the controls it carries, and where its knob stands for their values (right and down, -1 to 1). */
interface Lever { at: HTMLElement; show(values: Readonly<Record<string, number>>): void; free(): void }
const axisOf = (c: Control) => { const name = [...c.by[1], ...c.by[0]].find((k) => /^-?axis\d$/.test(k)), n = name && Number(name.at(-1)); return n === undefined || n === "" ? undefined : { n, way: c.by[1].some((k) => k === "axis" + n) ? 1 : -1 }; };

function drawn(all: readonly Control[], input: DriveInput): Lever {
  const kind = (e: PointerEvent) => e.pointerType === "mouse" ? "Mouse" as const : "Touch" as const, well = h("div", "dr-well"), hold = (pull: (e: PointerEvent) => void, free: () => void) => {
    well.onpointerdown = (e) => { e.preventDefault(); e.stopPropagation(); well.setPointerCapture(e.pointerId); pull(e); }; well.onpointermove = (e) => { e.stopPropagation(); if (well.hasPointerCapture(e.pointerId)) pull(e); }; well.onlostpointercapture = free;
  };
  const along = all.map((c) => ({ c, ...(axisOf(c) ?? { n: 1, way: -1 }) })), [first] = along;
  if (first!.c.from === 0 && !foot(first!.c)) {      // held as long as it is pressed, like a horn
    const { c } = first!, b = button(short(c.label), () => {}, "dr-press"), k = caps(c.by[1]), up = () => input.pull(c.signal, undefined, "Mouse"); if (k) b.append(k); b.onpointerdown = (e) => { b.setPointerCapture(e.pointerId); input.pull(c.signal, 1, kind(e)); }; b.onlostpointercapture = up; return { at: b, show(v) { b.classList.toggle("dr-on", (v[c.signal] ?? 0) > .5); }, free: up };
  }
  if (all.length === 1 && first!.c.from === 0) {
    // a pedal: pressed as far as the finger is up it. For the mouse, which has no second hand, it can be held where it is
    const { c } = first!, fill = h("i"); let kept = false; well.classList.add("dr-pedal"); well.append(fill); well.title = c.label; const key = caps(c.by[1])?.textContent ?? ""; well.dataset.key = key.length > 1 ? "␣" : key; const keep = button("Hold", () => { kept = !kept; keep.setAttribute("aria-pressed", String(kept)); if (!kept) input.pull(c.signal, undefined, "Mouse"); }, "dr-hold"); keep.title = "For the mouse: the pedal stays where you put it"; keep.setAttribute("aria-label", `Hold: ${short(c.label)}`); keep.setAttribute("aria-pressed", "false");
    hold((e) => { const b = well.getBoundingClientRect(); input.pull(c.signal, Math.min(1, Math.max(0, (b.bottom - e.clientY) / b.height * 1.1)), kind(e)); }, () => { if (!kept) input.pull(c.signal, undefined, "Mouse"); });
    return { at: h("div", "dr-foot", well, h("div", null, h("span", null, short(c.label)), h("div", null, caps(c.by[1]), keep))), show(v) { fill.style.height = (v[c.signal] ?? 0) * 100 + "%"; }, free() { if (kept) keep.click(); } };
  }
  const knob = h("div", "dr-knob"), x = along.find((a) => a.n % 2 === 0), y = along.find((a) => a.n % 2 === 1), word = (a: NonNullable<typeof first>, end: -1 | 1, arrow = "") => { const i = a.way === end ? 1 : 0, w = h("span", null, arrow ? h("i", null, arrow) : null, a.c.ends[i]); const k = caps(a.c.by[i]); if (k) w.append(k); return w; };
  well.classList.add(x && y ? "dr-both" : x ? "dr-across" : "dr-upright"); well.append(knob);
  const room = () => [Math.max(0, (well.clientWidth - knob.clientWidth) / 2 - 2), Math.max(0, (well.clientHeight - knob.clientHeight) / 2 - 2)] as const, part = (d: number, r: number) => Math.min(1, Math.max(-1, d / r));
  hold((e) => { const b = well.getBoundingClientRect(), [w, d] = room(), by = kind(e); if (x) input.pull(x.c.signal, part(e.clientX - b.left - b.width / 2, w) * x.way, by); if (y) input.pull(y.c.signal, part(e.clientY - b.top - b.height / 2, d) * y.way, by); }, () => { for (const { c } of along) input.pull(c.signal, undefined, "Mouse"); });
  well.title = along.map((a) => a.c.label).join("; "); const at = x && y ? h("div", "dr-lever", well, h("div", "dr-ends", word(y, -1, "↑"), word(x, -1, "←"), word(y, 1, "↓"), word(x, 1, "→"))) : x ? h("div", "dr-slot", well, h("div", "dr-words", word(x, -1), word(x, 1))) : h("div", "dr-lever", well, h("div", "dr-ends dr-one", word(y!, -1, "↑"), word(y!, 1, "↓")));
  return { at, show(v) { const [w, d] = room(); knob.style.transform = `translate(${(x ? (v[x.c.signal] ?? 0) * x.way * w : 0).toFixed(1)}px, ${(y ? (v[y.c.signal] ?? 0) * y.way * d : 0).toFixed(1)}px)`; }, free() {} };
}

export interface Drive {
  /** Reads the hands, and gives their will to the run before it goes on by `real` seconds. */ steer(real: number, playing: boolean): void;
  /** The picture and the levers, if there is anything new. `playing`: the run goes on. */ show(real: number, playing: boolean): void;
  /** The run goes on, or waits; another has begun; a setting has changed. */ begun(on: boolean): void; begin(): void; changed(): void;
  stop(): void;
}
/** What it needs of the page. `lesson`: what is learned here; the line above tells its steps. `bar`, `again`: the page's own buttons, which stand in the overlay: to go on and wait, to start again. `joints`: which reading moves which joint, as the component's card says. */
export interface Asks { stage: HTMLElement; bar: readonly Node[]; again: readonly Node[]; release: RoomRelease; sim: Simulation; joints: Readonly<Record<string, { by: string; times: number }>>; eye?: string; lesson?: Lesson; run(): Run; angle(): number; choose(setting: string, option: string): void; play(on?: boolean): void; seen(eye: Eye | undefined): void }

export async function openDrive(o: Asks): Promise<Drive> {
  const { sim } = o, controls = sim.controls ?? [], asset = await loadRoomAsset(o.release), joints = asset.manifest.joints as readonly ManifestJoint[];
  const shell = o.stage.parentElement!, panel = shell.querySelector<HTMLElement>(".cp-panel"), inert = !!panel?.inert, ask = (on: boolean) => { shell.classList.toggle("cp-asked", on); if (panel) panel.inert = !on; about.setAttribute("aria-expanded", String(on)); };
  const about = button(o.release.label, () => ask(!shell.classList.contains("cp-asked")), "dr-about"); about.prepend(icon("layers")); about.title = "Settings, curves and what to bear in mind";
  const style = h("style", null, css), canvas = h("canvas"), reads = h("div", "dr-reads"), warn = h("strong"), place = h("b"), line = h("span"), says = h("div", "dr-says", warn, place, line), root = h("div", "dr", style, canvas, says, about); shell.classList.add("cp-driven"); ask(false); canvas.tabIndex = 0; canvas.setAttribute("aria-label", "The machine in its yard. Drag to look round.");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" }), model = new PlacedAsset(asset, o.release, "driven"), yard = new Yard(renderer, model, o.run()); let fresh = true, wide = 0, high = 0, passed = 0;
  const switches = sim.settings.filter((s) => s.options.some((x) => x.by?.length));
  const choose = (id: string, among: readonly string[]) => o.choose(id, among[(among.indexOf(o.run().settings[id]!) + 1) % among.length]!);
  const look = (eye: Eye) => { yard.eye = eye; canvas.classList.toggle("dr-mirror", eye === "rear"); for (const b of eyes) b.setAttribute("aria-pressed", String(b.dataset.key === eye)); o.seen(eye === EYES[0][0] ? undefined : eye); fresh = true; };
  const eyes = EYES.map(([id, label]) => { const b = button(label, () => yard.eye === id ? wishes.view() : look(id)); b.dataset.key = id; b.title = "Where you look from (C)"; return b; });
  const wishes: Wishes = { choose, play: (on) => o.play(on), view: () => look(EYES[(EYES.findIndex(([e]) => e === yard.eye) + 1) % EYES.length]![0]), look(aside, up) { yard.look.aside = aside; yard.look.up = up; } };
  const input = new DriveInput(controls, sim.settings, wishes);

  // ---- the overlay: go and wait, the directions, what steers, the pedals from the left, the stick, the readings, the view; opened, also all words, keys and switches
  const sticks = [0, 2].flatMap((n) => { const on = controls.filter((c) => [n, n + 1].includes(axisOf(c)?.n ?? -1)); return on.length ? [on] : []; }), rest = controls.filter((c) => !sticks.flat().includes(c)).sort((a, b) => (foot(a) ?? "") < (foot(b) ?? "") ? -1 : 1), levers = [...sticks, ...rest.map((c) => [c])].map((all) => ({ all, ...drawn(all, input) }));
  const some = (is: (c: Control) => boolean) => levers.filter(({ all }) => is(all[0]!)).map((l) => l.at), hand = (right: boolean) => some((c) => { const a = axisOf(c); return !!a && a.n > 1 === right; }), feet = some((c) => !axisOf(c) && !!foot(c)), presses = some((c) => !axisOf(c) && !foot(c));
  // a setting of two positions is one button, named for the position it has a key for; pressed, it goes there, or back
  const mark = (s: Setting, x: Setting["options"][number], text: string, among: readonly string[]) => { const b = button(text, () => choose(s.id, among)), k = caps(x.by); b.dataset.set = s.id; b.dataset.to = x.id; b.setAttribute("aria-label", `${s.label}: ${x.label}`); if (k) b.append(k); return b; };
  const many = switches.filter((s) => s.options.length > 2).map((s) => h("div", "dr-switch", ...s.options.map((x) => { const b = mark(s, x, "", [x.id]); b.prepend(h("b", null, x.label[0]!), h("span", null, x.label.slice(1))); return b; }))), two = switches.filter((s) => s.options.length === 2).map((s) => { const x = s.options.find((x) => x.by?.length)!, other = s.options.find((y) => y !== x)!; return mark(s, x, /^(On|Off)$/.test(x.label) ? s.label : x.label, [x.id, other.id]); }), marks = [...many.flatMap((p) => [...p.children] as HTMLElement[]), ...two];
  const more = button("", () => open(!hud.classList.contains("dr-open")), "dr-more"), size = h("div", "dr-size"), hud = h("section", "dr-hud", h("div", "dr-go", ...o.bar, ...many), h("div", "dr-hands", ...hand(false), ...feet, ...hand(true)), reads, h("div", "dr-eyes", ...eyes),
    h("div", "dr-marks", ...two, ...presses), h("div", "dr-again", h("small", null, "Start again"), ...o.again), more, size); more.append(icon("chevron")); hud.setAttribute("aria-label", "Levers and readings"); root.append(hud); hud.addEventListener("pointermove", (e) => e.stopPropagation());
  let asked = false; const open = (on: boolean, by = true) => { asked ||= by; hud.classList.toggle("dr-open", on); more.title = on ? "Smaller" : "All keys and switches"; more.setAttribute("aria-label", more.title); more.setAttribute("aria-expanded", String(on)); lie(); };
  // where it lies (its middle across, its foot up from the bottom, as parts of the picture) and how large it is; kept for the next time
  const usual = () => ({ x: .5, y: .018, k: Math.min(1.7, Math.max(matchMedia("(pointer: coarse)").matches ? 1.25 : .95, wide / 1350)) }); let at: { x: number; y: number; k?: number } = { x: .5, y: .018 };
  try { const was = JSON.parse(stored(KEPT) ?? "") as typeof at; if ([was.x, was.y].every(Number.isFinite)) at = was; } catch { /* as usual */ }
  const lie = () => { hud.style.fontSize = 11 * (at.k ?? usual().k) + "px"; const w = hud.offsetWidth / 2 + 6, t = hud.offsetHeight + 6; hud.style.left = Math.min(Math.max(wide - w, wide / 2), Math.max(Math.min(w, wide / 2), at.x * wide)) + "px"; hud.style.bottom = Math.max(6, Math.min(high - t, at.y * high)) + "px"; };
  const drag = (on: HTMLElement, pull: (e: PointerEvent, from: PointerEvent, was: Required<typeof at>) => void) => { let from: PointerEvent | undefined, was = usual();
    on.addEventListener("pointerdown", (e) => { if (e.button || on === hud && e.target !== hud && (e.target as Element).closest("button, .dr-well, .dr-size")) return; e.preventDefault(); from = e; was = { ...usual(), ...at }; on.setPointerCapture(e.pointerId); });
    on.addEventListener("pointermove", (e) => { if (from && on.hasPointerCapture(e.pointerId)) { pull(e, from, was); lie(); } }); on.addEventListener("lostpointercapture", () => { if (!from) return; from = undefined; store(KEPT, JSON.stringify(at)); }); };
  drag(hud, (e, from, was) => { at = { ...at, x: was.x + (e.clientX - from.clientX) / wide, y: was.y - (e.clientY - from.clientY) / high }; });
  drag(size, (e, from, was) => { const b = root.getBoundingClientRect(), mx = b.left + was.x * wide, my = b.bottom - was.y * high, far = (p: PointerEvent) => Math.hypot(p.clientX - mx, p.clientY - my); at = { ...at, k: Math.min(MOST, Math.max(LEAST, was.k * far(e) / Math.max(20, far(from)))) }; });
  size.title = "Drag to make it larger or smaller. Twice: as it was at first."; size.ondblclick = () => { at = { x: .5, y: .018 }; store(KEPT, ""); lie(); };

  /** A lever stands where the run says: its own reading, which comes after any delay, or else what was asked. The model's own levers and switches stand so too: a joint that carries the name of a control or of a setting. */
  const own = new Set(sim.readings.map((r) => r.id)), stands = (is: Read) => Object.fromEntries(controls.map((c) => [c.signal, own.has(c.signal) ? most(is[c.signal]!) : input.values[c.signal]!]));
  const led = joints.filter((j) => j.signal && typeof j.neutral === "number" && !o.joints[j.id]), lead = (now: Readonly<Record<string, number>>) => Object.fromEntries(led.map((j) => {
    const s = sim.settings.find((x) => x.id === j.signal), at = s?.options.find((x) => x.id === o.run().settings[s.id])?.label, v = s ? at === j.says?.[1] ? 1 : at === j.says?.[0] ? -1 : 0 : now[j.signal!] ?? 0, rest = j.neutral as number;
    return [j.id, rest + v * (v < 0 ? rest - j.lower : j.upper - rest)];
  }));
  const numbers = sim.readings.filter((r) => !r.unseen).slice(0, READINGS).map((r) => { const value = h("b"); reads.append(h("span", null, value, h("small", null, r.short ?? r.label))); value.title = r.label; return { r, value }; });
  const changed = () => { const { settings } = o.run(); for (const b of marks) { const { set: s = "", to = "" } = b.dataset; b.setAttribute("aria-pressed", String(settings[s] === to)); b.setAttribute("aria-disabled", String(!!o.run().cannot(s, to))); } fresh = true; };

  // ---- a lesson: what its step uses is lit, and its line has the way out, and at its end the way on
  const { lesson } = o, light = () => { if (!lesson) return; for (const { all, at } of levers) at.classList.toggle("dr-lit", all.some((c) => lesson.uses(c.signal))); for (const b of marks) b.classList.toggle("dr-lit", lesson.uses(b.dataset.set!, (two as HTMLElement[]).includes(b) ? undefined : b.dataset.to)); for (const b of eyes) b.classList.toggle("dr-lit", lesson.uses("view", b.dataset.key)); says.classList.toggle("dr-done", !lesson.step); };
  if (lesson) { const way = (label: string, href: string, cls?: string) => { const a = h("a", cls, label); a.href = href; return a; }, leave = way("", lesson.leave, "dr-leave"); leave.append(icon("close")); leave.title = "Leave the lesson"; leave.setAttribute("aria-label", leave.title); says.append(h("nav", null, button("Again", () => (o.again[0] as HTMLElement).click()), lesson.next ? way("Next lesson", lesson.next) : null), leave); light(); }

  // ---- looking round: from outside a hand turns the picture and goes nearer, inside it turns the head, which comes back
  let from: [number, number] | undefined;
  canvas.onpointerdown = (e) => { from = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); }; canvas.onlostpointercapture = () => { from = undefined; if (yard.eye !== "outside") wishes.look(0, 0); };
  canvas.onpointermove = (e) => { if (!from) return; const dx = e.clientX - from[0], dy = e.clientY - from[1]; fresh = true; if (yard.eye === "outside") { from = [e.clientX, e.clientY]; yard.round.turn -= dx * .3; yard.round.up = Math.min(80, Math.max(2, yard.round.up + dy * .25)); } else wishes.look(Math.max(-1.6, Math.min(1.6, dx / 300)), Math.max(-1, Math.min(1, dy / 250))); };
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); if (yard.eye === "outside") { yard.round.away = Math.min(60, Math.max(7, yard.round.away * Math.exp(e.deltaY * .0012))); fresh = true; } }, { passive: false });

  const watch = new ResizeObserver(() => { const { width, height } = o.stage.getBoundingClientRect(); wide = Math.max(1, Math.round(width)); high = Math.max(1, Math.round(height)); renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(POINTS / (wide * high)))); renderer.setSize(wide, high, false); lie(); fresh = true; }); o.stage.prepend(root); watch.observe(o.stage);
  const { width, height } = o.stage.getBoundingClientRect(); wide = width; high = height; look(EYES.find(([e]) => e === o.eye)?.[0] ?? EYES[0][0]); changed(); open(true, false);
  (window as unknown as { __drive: unknown }).__drive = { yard, renderer, get run() { return o.run(); }, again() { fresh = true; } };      // for tools that look at it
  return {
    steer(real, playing) { const now = input.step(real); if (playing) { o.run().steer?.(now); passed += real; } },
    begun(on) { input.rest(true); fresh = true; if (on && !asked) open(false, false); },
    show(real, playing) {
      if (!playing && !fresh && !yard.turning) return; const run = o.run(), is = run.read(); fresh = false;
      const now = stands(is); yard.follow({ ...Object.fromEntries(Object.entries(o.joints).map(([id, { by, times }]) => [id, most(is[by]!) * times])), ...lead(now) }, sim.turns?.parts ?? [], o.angle(), passed); passed = 0; yard.draw(wide, high, real);
      for (const l of levers) l.show(now); for (const { r, value } of numbers) { const t = told(r, is[r.id]!); if (value.textContent !== t) value.textContent = t; }
      if (lesson && playing) { const { at } = lesson; lesson.go(run, yard.eye); if (at !== lesson.at) light(); }
      // what asks for attention stands above: a lever that is held, a mistake of the lesson, or what the run warns of; under it the step, or else what has just happened
      const step = lesson?.step, notes = run.notes(), note = standing(lesson ? notes.filter((n) => n.grave) : notes, run.time), held = input.held.length ? `Let go of: ${input.held.join(", ")}` : "", waits = playing ? "" : run.time > 0 ? "It waits. Press Go on or Enter" : lesson ? `${lesson.job.about} Press Start or Enter.` : "Press Start or Enter, then drive with the keys shown below";
      const warns = waits || lesson && !step ? "" : held || lesson?.mistake(run.time) || (note?.grave ? note.text : ""), text = lesson && !(step && waits) ? lesson.says() : waits || (note && !note.grave ? note.text : "") || (input.device && input.device !== "Keyboard" ? `${input.device} drives` : ""), at = step && !waits ? `${lesson!.at + 1} of ${lesson!.job.steps.length}` : "";
      for (const [e, t] of [[warn, warns], [place, at], [line, text]] as const) { if (e.textContent !== t) e.textContent = t; e.hidden = !t; } says.hidden = !warns && !text;
    },
    begin() { lesson?.begin(); light(); input.rest(); for (const l of levers) l.free(); yard.begin(o.run()); changed(); }, changed,
    stop() { watch.disconnect(); input.dispose(); yard.dispose(); disposeRoomAsset(asset); renderer.dispose(); renderer.forceContextLoss(); root.remove(); shell.classList.remove("cp-driven", "cp-asked"); if (panel) panel.inert = inert; },
  };
}
