// The driven machine: its picture fills the window, the page's panel included, and over it lies the bar (packages/bar/bar.ts) with its levers, which stand where the run says
// they stand, and the readings. What can also act by itself has one line more on top of it: who has it, why, and in how many seconds it acts.
import type { BoxModel } from "../../packages/place/cargo.ts";
import * as THREE from "three";
import { standing, STANDS, type Control, type Read, type Run, type Setting, type Settings, type Simulation } from "../../shared/simulation.ts";
import { OUTSIDE, type ManifestJoint } from "../../shared/manifest.ts";
import type { ComponentCard } from "../../shared/component-card.ts";
import type { RoomRelease } from "../../shared/room.ts";
import { Yard } from "./component-drive.ts";
import type { Lesson } from "./component-lesson.ts";
import { openBar } from "../../packages/bar/bar.ts";
import { clock, known } from "../../packages/bar/words.ts";
import { button, h } from "../../packages/bar/dom.ts";
import { easyPad, simply, twoWays } from "../../packages/bar/input.ts";
import css from "./drive.css" with { type: "text" };
import { byProcessor, drawer, Pace, paceLine } from "./drive-pace.ts";
import type { Picture } from "./drive-picture.ts";
import { driveSound } from "./drive-sound.ts";
import { ownMouse, turnsBy, wheelBy } from "@leitbild/view"; import { listsIn } from "@leitbild/view/checklist"; import { PAD_STRANGE } from "../../packages/bar/gamepad.ts";
import { disposeRoomAsset, loadRoomAsset, PlacedAsset } from "./room-assets-renderer.ts";
import { icon } from "../../packages/bar/icons.ts";

/** At most so many points in a picture: a screen with fine pixels gets no more. */
const POINTS = 2.4e6, RISE = 14, OVER = 42;
/** Three names that a machine uses which can act by itself, whatever it is: the setting that says who has it, the reading that says in how many seconds it acts, and the setting,
 *  and its position, that says nothing comes from it any more. They are known here because they stand above all else it tells; with one that has none of them all is as if this were not here. */
const ITSELF = { who: "flying", acts: "acts-in", link: "link", lost: "lost" } as const;
const most = (v: Read[string]) => typeof v === "number" ? v : v[1];
const short = (label: string) => label.split(",")[0]!;
export interface Drive {
  /** Reads the hands, and gives their will to the run before it goes on by `real` seconds. */ steer(real: number, playing: boolean): void;
  /** The picture and the levers, if there is anything new. `playing`: the run goes on. */ show(real: number, playing: boolean): void;
  /** The run goes on, or waits; another has begun; a setting has changed. */ begun(on: boolean): void; begin(): void; changed(): void;
  stop(): void;
}
/** What it needs of the page. `lesson`: what is learned here; the line above tells its steps. `bar`, `again`: the page's own buttons, which stand in the overlay: to go on and wait, to start again. `joints`: which reading moves which joint, as the component's card says; `turns`: which reading, in revolutions a minute, turns which nodes of the model. */
export interface Asks { stage: HTMLElement; /** What its card says of the component as a whole: its lists are there too. */ facts: ComponentCard["facts"]; /** whether the picture may be drawn coarser by itself, and its row in the panel */ picture: Picture; bar: readonly Node[]; again: readonly Node[]; release: RoomRelease; /** The box it carries, if it carries any. */ box?: Promise<BoxModel | undefined> | undefined; sim: Simulation; joints: Readonly<Record<string, { by: string; times: number }>>; turns: readonly { by: string; nodes: readonly string[] }[]; eye?: string; lesson?: Lesson; /** the settings it began with */ usual(): Settings; /** from where it began, once more */ anew(): void; run(): Run; choose(setting: string, option: string): void; play(on?: boolean): void; seen(eye: string | undefined): void }

export async function openDrive(o: Asks): Promise<Drive> {
  // a lesson teaches the real levers: there the simple way is not there at all, unless the lesson is driven by it
  const { sim, lesson } = o, guided = !!lesson && simply(lesson.job.steps, sim.controls ?? []), real = !!lesson && !guided && twoWays(sim.controls ?? []), plain = (by: readonly string[] = []) => guided ? easyPad(by) : by.filter((k) => !real || !k.startsWith("Arrow")), controls = (sim.controls ?? []).map(({ simple, ...c }): Control => ({ ...c, ...(simple && !real ? { simple } : {}), by: [plain(c.by[0]), plain(c.by[1])] })).filter((c) => c.by.flat().length), table = sim.settings.map((s): Setting => ({ ...s, options: s.options.map((x) => ({ ...x, by: plain(x.by) })) }));
  const [asset, box] = await Promise.all([loadRoomAsset(o.release), o.box]), joints = asset.manifest.joints as readonly ManifestJoint[];
  const shell = o.stage.parentElement!, panel = shell.querySelector<HTMLElement>(".cp-panel"), inert = !!panel?.inert, ask = (on: boolean) => { shell.classList.toggle("cp-asked", on); if (panel) panel.inert = !on; about.setAttribute("aria-expanded", String(on)); };
  const about = button(o.release.label, () => ask(!shell.classList.contains("cp-asked")), "dr-about"); about.prepend(icon("layers")); about.title = "Settings, curves and what to bear in mind";
  const canvas = h("canvas"), root = h("div", "dr", h("style", null, css), canvas, about); shell.classList.add("cp-driven"); ask(false); canvas.tabIndex = 0; canvas.setAttribute("aria-label", "The machine in its yard. Drag to look round.");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" }), model = new PlacedAsset(asset, o.release, "driven"), yard = new Yard(renderer, model, o.run(), o.turns.map((t) => t.nodes), sim.dash, box || undefined), glass = sim.dash?.reads.map((id) => sim.readings.find((r) => r.id === id)!); let fresh = true, wide = 0, high = 0, passed = 0;
  // where to look from: one camera, which goes on to the next place as C does, and shows where it looks from now. The simple way goes between two: the first of its own, and outside
  const { views } = yard, both = views.filter((v, i) => !i || v.id === OUTSIDE), among = () => root.dataset.hand === "easy" ? both : views, after = () => among()[(among().indexOf(yard.view) + 1) % among().length]!;
  const look = (eye: string) => { yard.eye = eye; canvas.classList.toggle("dr-mirror", !!yard.view.mirror); bar.named(); o.seen(eye === views[0]!.id ? undefined : eye); fresh = true; };
  const sound = sim.sounds && driveSound(sim.sounds), turnHead = (aside: number, up: number) => { yard.look.aside = aside; yard.look.up = up; };
  // what can act by itself says above the overlay who has it, why, and when it acts next; what nobody hears from any more keeps its last numbers
  const who = sim.settings.find((s) => s.id === ITSELF.who), acts = sim.readings.find((r) => r.id === ITSELF.acts), has = h("b"), why = h("span"), soon = h("span"), state = who && h("div", "dr-state", has, why, soon); let heard: Read | undefined;
  const words = who ? { begin: "Press ▶, or take the levers.", again: "Paused. Press ▶, or take the levers.", pad: "To use a controller, press a button on it.", away: "Click the picture, then the controller works." } : { begin: "Press ▶, or just drive.", again: "Paused. Press ▶, or just drive.", pad: "To drive with a controller, press a button on it.", away: "Click the picture, then the controller drives." };
  /** How a reading stands, as it was last heard, or else a switch. */
  const reads = (name: string) => {
    const s = sim.settings.find((x) => x.id === name), r = sim.readings.find((x) => x.id === name), now = o.run().settings[name]; if (s && !r) return { called: s.label, is: now, says: s.options.find((x) => x.id === now)?.label ?? "" };
    const v = (heard ?? o.run().read())[name]; return r && v !== undefined ? { called: r.label, is: typeof v === "number" ? v : null, says: known(r, v) } : undefined;
  };
  const bar = openBar({ root, called: o.release.label, kinds: [o.release.asset], controls, settings: table, readings: sim.readings, guided, whole: sim.controls, now: () => o.run().settings, cannot: (id, option) => o.run().cannot(id, option), go: o.bar, again: [...o.again, sound?.at], anew: () => o.anew(), above: state, lists: listsIn(o.facts.map((f) => ({ name: f.name, called: f.label, is: f.value }))), reads, fresh() { fresh = true; },
    eye: () => { const now = yard.view; return { label: now.label, next: after().label, icon: now.id === OUTSIDE ? "view-around" : now.head ? "view-cab" : "view-camera" }; }, wishes: { choose: o.choose, play: (on) => o.play(on), view: () => look(after().id), look: turnHead } }), { input, says } = bar;

  /** A lever stands where the run says: its own reading, which comes after any delay, or else what was asked. The model's own levers and switches stand so too: a joint that carries the name of a control or of a setting. */
  const own = new Set(sim.readings.map((r) => r.id)), stands = (is: Read) => Object.fromEntries(controls.map((c) => [c.signal, own.has(c.signal) ? most(is[c.signal]!) : input.values[c.signal]!]));
  const led = joints.filter((j) => j.signal && typeof j.neutral === "number" && !o.joints[j.id]), lead = (now: Readonly<Record<string, number>>) => Object.fromEntries(led.map((j) => {
    const s = sim.settings.find((x) => x.id === j.signal), at = s?.options.find((x) => x.id === o.run().settings[s.id])?.label, v = s ? at === j.says?.[1] ? 1 : at === j.says?.[0] ? -1 : 0 : now[j.signal!] ?? 0, rest = j.neutral as number;
    return [j.id, rest + v * (v < 0 ? rest - j.lower : j.upper - rest)];
  }));
  /** When what it works with left the cab's picture for the first time: that is told once. */ let above: number | undefined; const tool = asset.manifest.components.find((c) => c.id === yard.holds)?.label.toLowerCase() ?? "load";
  // what has no key here and is set otherwise than usual: a delay
  const changed = () => { const { settings } = o.run(); bar.changed(sim.settings.filter((s) => !s.options.some((x) => x.by?.length) && settings[s.id] !== o.usual()[s.id]).map((s) => `${s.short ?? short(s.label)} ${s.options.find((x) => x.id === settings[s.id])!.label.replaceAll(" ", "\u00a0")}`).join(", ")); };

  // ---- a lesson: what its step uses is lit, and its line has the way out, and at its end the way on
  const light = () => { if (!lesson) return; bar.light((signal, option) => lesson.uses(signal, option), views.some((v) => v.id !== yard.eye && lesson.uses("view", v.id))); says.classList.toggle("dr-done", !lesson.step); };
  if (lesson) { const way = (label: string, href: string, cls?: string) => { const a = h("a", cls, label); a.href = href; return a; }, leave = way("Leave", lesson.leave, "dr-leave"); leave.title = "Leave the lesson"; says.append(h("nav", null, button("Again", () => (o.again[0] as HTMLElement).click()), lesson.next && !guided ? way("Next lesson", lesson.next) : null), leave); light(); }

  // ---- looking round: from outside a hand turns the picture and goes nearer, inside it turns the head, which comes back
  let from: [number, number] | undefined, rises = false;      // at the end of a round the view from outside goes up, to see what has been done
  const mouse = ownMouse(window);
  canvas.onpointerdown = (e) => { rises = false; from = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); }; canvas.onlostpointercapture = () => { from = undefined; if (yard.eye !== OUTSIDE) turnHead(0, 0); };
  canvas.onpointermove = (e) => { if (!from) return; const [across, along] = turnsBy(mouse.read()), dx = (e.clientX - from[0]) * across, dy = (e.clientY - from[1]) * along; fresh = true; if (yard.eye === OUTSIDE) { from = [e.clientX, e.clientY]; yard.round.turn -= dx * .3; yard.round.up = Math.min(80, Math.max(yard.lowest, yard.round.up + dy * .25)); } else turnHead(Math.max(-1.6, Math.min(1.6, dx / 300)), Math.max(-1, Math.min(1, dy / 250))); };
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); if (yard.eye === OUTSIDE) { const [least, most] = yard.range; yard.round.away = Math.min(most, Math.max(least, yard.round.away * Math.exp(e.deltaY * wheelBy(mouse.read()) * .0012))); fresh = true; } }, { passive: false });

  // ---- how finely it is drawn: by itself coarser where it is slow, and plainer where no graphics card draws; or in full, however slow. A line under its name says so, with a button for the other
  const card = !byProcessor(drawer(renderer.getContext())), pace = new Pace(o.picture.on), slowly = h("span"), other = button("", () => o.picture.let(!pace.on)), told = h("div", "dr-pace", slowly, other); told.hidden = true; about.after(told); /* as on the bar: Space stays the brake's */ told.onmousedown = (e) => e.preventDefault(); let drawnAt = 0;
  const size = () => { renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(POINTS / (wide * high))) * pace.side); renderer.setSize(wide, high, false); fresh = true; };
  const tellPace = () => { const line = paceLine({ card, on: pace.on, side: pace.side, slow: pace.slow, late: pace.late }); told.hidden = !line; slowly.textContent = line?.says ?? ""; other.textContent = line?.button ?? ""; root.style.setProperty("--dr-named", `${about.offsetWidth}px`); };
  o.picture.heard = (on) => { pace.let(on); yard.plainly(on && !card); size(); tellPace(); }; yard.plainly(pace.on && !card);
  /** Counts the pictures of a drive, one after the other. */ const counts = (playing: boolean) => { const now = performance.now(), gap = now - drawnAt; drawnAt = now; if (!playing || document.hidden) { pace.rest(); return; } const side = pace.side; if (!pace.took(gap)) return; if (pace.side !== side) size(); tellPace(); };

  const watch = new ResizeObserver(() => { const { width, height } = o.stage.getBoundingClientRect(), w = Math.max(1, Math.round(width)), t = Math.max(1, Math.round(height)); if (w !== wide || t !== high) pace.anew(); wide = w; high = t; size(); bar.size(wide, high); tellPace(); }); o.stage.prepend(root); watch.observe(o.stage);
  const { width, height } = o.stage.getBoundingClientRect(); wide = width; high = height; bar.size(wide, high); look((views.find((v) => v.id === o.eye) ?? views[0]!).id); changed(); bar.begun(false); bar.ready();
  (window as unknown as { __drive: unknown }).__drive = { yard, renderer, input, pace, get run() { return o.run(); }, again() { fresh = true; } };      // for tools that look at it
  return {
    steer(real, playing) { const now = bar.step(real, playing); if (playing) { o.run().steer?.(now); passed += real; } },
    begun(on) { fresh = true; bar.begun(on); },
    show(real, playing) {
      counts(playing); if (!playing && !fresh && !yard.turning) return; const run = o.run(), is = run.read(); fresh = false; sound?.hear(playing ? is : undefined);
      const now = stands(is); yard.follow({ ...Object.fromEntries(Object.entries(o.joints).map(([id, { by, times }]) => [id, most(is[by]!) * times])), ...lead(now) }, o.turns.map((t) => most(is[t.by]!) / 60), passed); passed = 0; if (glass) yard.dash?.show(glass.map((r) => [r.short ?? r.label, known(r, is[r.id]!)]), most(is[sim.dash!.back]!) < 0); yard.draw(wide, high, real);
      const silent = run.settings[ITSELF.link] === ITSELF.lost; if (!silent || !heard) heard = is; const last = heard; bar.show(now, (r) => known(r, last[r.id]!), silent);
      if (lesson && playing) { const { at } = lesson; lesson.go(run, yard.eye); if (at !== lesson.at) { light(); rises = !lesson.step && yard.eye === OUTSIDE; } }
      if (rises) { yard.round.up += real * RISE; rises = yard.round.up < OVER; }
      // what asks for attention stands above: a lever that is held, a mistake of the lesson, or what the run warns of; under it the step, or else what has just happened
      const step = lesson?.step, notes = run.notes(), told = lesson ? notes.filter((n) => n.grave) : notes, note = state ? told.findLast((n) => run.time - n.t < STANDS) : standing(told, run.time), held = input.held.length ? `Let go of: ${input.held.join(", ")}` : "", pad = { none: input.device === "Game controller" ? "The controller is gone." : run.time > 0 ? "" : words.pad, away: words.away, strange: run.time > 0 ? "" : input.used ? PAD_STRANGE : words.pad, ready: "" }[input.pad];
      const waits = playing ? "" : [run.time > 0 ? words.again : lesson ? lesson.job.about : words.begin, pad].filter(Boolean).join(" "); if (yard.away) above ??= run.time; const lost = !waits && !lesson && yard.away && run.time - above! < STANDS ? `Most of the ${tool} is above the picture.` : "";
      const warns = waits || lesson && !step ? "" : held || lesson?.mistake(run.time) || (note?.grave ? note.text : ""), text = lesson && !(step && waits) ? lesson.says() : waits || lost || (note && !note.grave ? note.text : ""), at = step && !waits ? `${lesson!.at + 1} of ${lesson!.job.steps.length}` : "";
      bar.say(warns, at, text, !!lost); if (state) {
        // why it does what it does: the gravest thing that is not over, or else the last. What is told above is only what has just happened
        const still = notes.filter((n) => n.over === undefined), reason = still.findLast((n) => n.grave === 2) ?? still.at(-1), left = acts ? most(is[acts.id]!) : 0, was = why.textContent;
        for (const [e, t] of [[has, who!.options.find((x) => x.id === run.settings[who!.id])!.label], [why, reason?.text ?? ""], [soon, acts && left < acts.to ? `${acts.label} ${clock(Math.ceil(left))}` : ""]] as const) { if (e.textContent !== t) e.textContent = t; e.hidden = !t; } why.classList.toggle("dr-grave", !!reason?.grave); if (why.textContent !== was) bar.moved();
      }
    },
    begin() { rises = false; lesson?.begin(); light(); bar.begin(); above = heard = undefined; yard.begin(o.run()); changed(); }, changed,
    stop() { sound?.stop(); watch.disconnect(); bar.stop(); yard.dispose(); disposeRoomAsset(asset); renderer.dispose(); renderer.forceContextLoss(); root.remove(); shell.classList.remove("cp-driven", "cp-asked"); if (panel) panel.inert = inert; },
  };
}
