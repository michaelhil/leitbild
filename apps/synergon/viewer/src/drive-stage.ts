// The driven machine: its picture fills the window, the page's panel included, and over it lies one small see-through overlay with the levers, which
// stand where the run says they stand, whoever moves them, and the readings. It is moved by its ground, made larger or smaller at its corner, and
// opens to show every switch. What a lever is comes from the run's own table: a control on one axis of a controller's stick is drawn along that axis,
// two on the same stick are one stick, one that goes only one way is a pedal; a setting that has a key or a button is a switch here.
// It shows what the hand in use can reach, with that hand's signs: the controller, the keys, or the simple way (arrows, W A S D as the arrows, digits, the levers the table
// gives it too, and the readings the run marks for a guest). Its levers lie as a guest's controller has them, the arrows on the left stick: the two of a stick on one round
// stick, its letters at the rim, one that is held (a brake) a button beside the left one. The simple way is there until somebody opens the overlay: no key and no switch changes it. What can also act by itself has one line
// more on top of it: who has it, why, and in how many seconds it acts.
import * as THREE from "three";
import { standing, STANDS, type Control, type Read, type Run, type Setting, type Settings, type Simulation } from "../../shared/simulation.ts";
import { OUTSIDE, type ManifestJoint } from "../../shared/manifest.ts";
import type { RoomRelease } from "../../shared/room.ts";
import { Yard } from "./component-drive.ts";
import type { Lesson } from "./component-lesson.ts";
import { clock, keyCap, known, told } from "./component-run.ts";
import { button, h } from "./dom.ts";
import { ARROW, DriveInput, EASY, easyPad, onKeyboard, simpleWay, simply, stickOf, type Wishes } from "./drive-input.ts";
import { driveSound } from "./drive-sound.ts";
import css from "./drive.css" with { type: "text" };
import { PAD_STRANGE, padSign } from "./gamepad.ts";
import { disposeRoomAsset, loadRoomAsset, PlacedAsset } from "./room-assets-renderer.ts";
import { icon, isGlyph, store, stored } from "./room-controls.ts";

/** At most so many readings in the overlay (the first four while it is small), and so many points in a picture: a screen with fine pixels gets no more. */
const READINGS = 6, POINTS = 2.4e6, RISE = 14, OVER = 42;
/** The overlay: its letters, px, and how much larger they are for a guest; how small the words a guest sees on the line's buttons may become, px, before it lies otherwise; its size beside the
 *  usual one, least and most; where its place and size are kept. */
/** The smallest words on the buttons in it that can be seen, px: a key's sign is no word. */
const seen = (hud: Element) => { let least = Infinity; const all = document.createTreeWalker(hud, NodeFilter.SHOW_TEXT); for (let t: Node | null; (t = all.nextNode());) { const e = t.parentElement!; if (/\p{L}{2}/u.test(t.textContent!) && e.offsetWidth && e.closest("button") && !e.closest("kbd, .dr-out")) least = Math.min(least, parseFloat(getComputedStyle(e).fontSize)); } return least; };
const LETTERS = 13, WORDS = 18, GUEST = (wide: number) => Math.min(1.5, Math.max(1.15, wide / 960)), LEAST = .75, MOST = 2.4, KEPT = "synergon.driveOverlay";
/** Three names that a machine uses which can act by itself, whatever it is: the setting that says who has it, the reading that says in how many seconds it acts, and the setting,
 *  and its position, that says nothing comes from it any more. They are known here because they stand above all else it tells; with one that has none of them all is as if this were not here. */
const ITSELF = { who: "flying", acts: "acts-in", link: "link", lost: "lost" } as const;
const most = (v: Read[string]) => typeof v === "number" ? v : v[1];
const short = (label: string) => label.split(",")[0]!;
/** What a foot works: a controller's trigger, or a pedal of a station. The first number in it is its place from the left. */
const foot = (c: Control) => c.by[1].map((k) => /pedal_(\d)/.exec(k)?.[1]).find(Boolean) ?? (c.by[1].some((k) => /^button[67]$/.test(k)) ? "9" : undefined);
/** The hands that can be at work, and what each finds on its device under a name of the table. The line holds the signs of all; the style shows those of the hand in use. */
const HANDS = ["pad", "keys", "easy"] as const, GLYPH: Record<string, string> = { ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→", Space: "␣" }, WASD = Object.fromEntries(Object.entries(ARROW).map(([k, a]) => [a, k]));
const sign = (hand: typeof HANDS[number], k: string) => hand === "pad" ? padSign(k) : EASY.test(k) === (hand === "easy") ? GLYPH[k] ?? keyCap([k]) : undefined;
/** What the simple way writes for a key: its letter, W A S D for the arrows. */
const letter = (by: readonly string[]) => { const k = by.find(onKeyboard); return k ? [h("kbd", "dr-easy", keyCap([WASD[k] ?? k])!)] : []; };
const signs = (by: readonly string[] = [], but?: string) => HANDS.flatMap((hand) => { const s = by.map((k) => sign(hand, k)).find(Boolean); return s && s !== but ? [h("kbd", "dr-" + hand, s)] : []; });
/** What every machine has: a key, which the simple way shows too, and a button. */
const fixed = (key: string, pad: string) => h("span", "dr-fixed", h("kbd", "dr-pad", padSign(pad)), h("kbd", "dr-keys dr-easy", keyCap([key])));
/** Marks what a hand cannot reach. */
const reach = <E extends HTMLElement>(e: E, names: readonly string[]) => { for (const hand of HANDS) if (!names.some((k) => sign(hand, k))) e.classList.add("dr-no-" + hand); return e; };

/** One lever as it is drawn: the controls it carries, and where its knob stands for their values (right and down, -1 to 1). */
interface Lever { at: HTMLElement; show(values: Readonly<Record<string, number>>): void; free(): void }
/** A control, the axis it lies on, even across and odd down (the axes of a controller's sticks, two to a stick), and which way its last end is on the screen. */
interface Along { c: Control; n: number; way: number }
const axisOf = (c: Control) => { for (const end of [1, 0] as const) for (const k of c.by[end]) { const m = /^(-?)axis(\d)$/.exec(k); if (m) return { n: Number(m[2]), way: (end ? 1 : -1) * (m[1] ? -1 : 1) }; } return undefined; };
/** One that lies on no axis stands upright, or across where its ends are the left and the right. */
const lies = ({ ends }: Control) => ends.includes("Left") ? { n: 0, way: ends[0] === "Left" ? 1 : -1 } : { n: 1, way: -1 };
/** What the other hands have of a lever, and what the simple way has: its arrows and digits, and its keys where the table gives it to the simple way too. */
const part = (c: Control, easy: boolean): Control => { const has = (k: string) => EASY.test(k) || easy && !!c.simple && onKeyboard(k); return { ...c, by: [c.by[0].filter((k) => has(k) === easy), c.by[1].filter((k) => has(k) === easy)] }; };
/** Where the simple way draws a lever: on the stick a guest's controller has for it, the arrows on the left one. */
const plainly = (real: Control): Along => { const c = simpleWay(real), on = (by: readonly string[]) => by.flatMap(stickOf).length ? by.flatMap(stickOf) : by; return { c: part(c, true), ...(axisOf({ ...c, by: [on(c.by[0]), on(c.by[1])] }) ?? lies(c)) }; };

function drawn(along: readonly Along[], input: DriveInput, easy = false): Lever {
  const kind = (e: PointerEvent) => e.pointerType === "mouse" ? "Mouse" as const : "Touch" as const, well = h("div", "dr-well"), hold = (pull: (e: PointerEvent, b: DOMRect) => void, free: (by: "Mouse" | "Touch") => void) => {
    // read against where the lever was when it was taken hold of: the first touch may start the run, and the line then lies anew
    let b: DOMRect; well.onpointerdown = (e) => { e.preventDefault(); e.stopPropagation(); well.setPointerCapture(e.pointerId); pull(e, b = well.getBoundingClientRect()); }; well.onpointermove = (e) => { e.stopPropagation(); if (well.hasPointerCapture(e.pointerId)) pull(e, b); }; well.onlostpointercapture = (e) => free(kind(e));
  };
  const tell = easy ? letter : (by: readonly string[]) => signs(by), [first] = along;
  if (first!.c.from === 0 && (easy || !foot(first!.c))) {      // held as long as it is pressed, like a horn; in the simple way also a pedal, which goes down as a key moves it
    const { c } = first!, b = button(short(c.label), () => {}, easy ? "dr-press dr-plain" : "dr-press"); b.dataset.signal = c.signal; b.append(...tell(c.by[1])); b.onpointerdown = (e) => { b.setPointerCapture(e.pointerId); input.pull(c.signal, 1, kind(e), easy); }; b.onlostpointercapture = (e) => input.pull(c.signal, undefined, kind(e)); return { at: b, show(v) { b.classList.toggle("dr-on", (v[c.signal] ?? 0) > .5); }, free() {} };
  }
  if (along.length === 1 && first!.c.from === 0) {
    // a pedal: pressed as far as the finger is up it. For the mouse, which has no second hand, it can be held where it is
    const { c } = first!, fill = h("i"); let kept = false; well.classList.add("dr-pedal"); well.append(fill, h("span", "dr-end dr-down", ...tell(c.by[1]))); well.title = c.label; const keep = button("Hold", () => { kept = !kept; keep.setAttribute("aria-pressed", String(kept)); if (!kept) input.pull(c.signal, undefined, "Mouse"); }, "dr-hold"); keep.title = "For the mouse: the pedal stays where you put it"; keep.setAttribute("aria-label", `Hold: ${short(c.label)}`); keep.setAttribute("aria-pressed", "false");
    hold((e, b) => { input.pull(c.signal, Math.min(1, Math.max(0, (b.bottom - e.clientY) / b.height * 1.1)), kind(e)); }, (by) => { if (!kept) input.pull(c.signal, undefined, by); });
    return { at: h("div", "dr-foot", well, h("div", null, h("span", null, short(c.label)), keep)), show(v) { fill.style.height = (v[c.signal] ?? 0) * 100 + "%"; }, free() { if (kept) keep.click(); } };
  }
  const axis = easy ? undefined : [...first!.c.by[1], ...first!.c.by[0]].find((k) => /axis/.test(k)), knob = h("div", "dr-knob", axis ? h("kbd", "dr-pad", padSign(axis)) : null), x = along.find((a) => a.n % 2 === 0), y = along.find((a) => a.n % 2 === 1), word = (a: NonNullable<typeof first>, end: -1 | 1, arrow = "") => { const i = a.way === end ? 1 : 0; return h("span", null, arrow ? h("i", null, arrow) : null, a.c.ends[i]); };
  // each end carries the sign that moves it there, and is lit while the lever is there; in the simple way, where the table has one, a picture of what it does, and the key's sign
  // small outside the rim. A round stick goes as far every way
  const ends = along.flatMap((a) => ([-1, 1] as const).map((end) => { const side = a.n % 2 ? end < 0 ? "up" : "down" : end < 0 ? "left" : "right", i = a.way === end ? 1 : 0, g = a.c.glyphs?.[i], sign = tell(a.c.by[i].filter((k) => !/axis/.test(k))), pic = easy && isGlyph(g); return { signal: a.c.signal, to: a.way * end, at: h("span", `dr-end dr-${side}`, ...pic ? [icon(g)] : sign), out: pic && sign.length ? h("span", `dr-out dr-out-${side}`, ...sign) : undefined }; })), round = easy && !!x && !!y, outs = ends.flatMap((e) => e.out ? [e.out] : []);
  well.classList.add(x && y ? "dr-both" : x ? "dr-across" : "dr-upright"); if (round) well.classList.add("dr-round"); well.append(...ends.map((e) => { e.at.dataset.signal = e.signal; return e.at; }), knob);
  const room = () => [Math.max(0, (well.clientWidth - knob.clientWidth) / 2 - 2), Math.max(0, (well.clientHeight - knob.clientHeight) / 2 - 2)] as const, part = (d: number) => Math.min(1, Math.max(-1, d)), far = (a: number, b: number) => round ? Math.max(1, Math.hypot(a, b)) : 1;
  hold((e, b) => { const [w, d] = room(), by = kind(e), dx = (e.clientX - b.left - b.width / 2) / w, dy = (e.clientY - b.top - b.height / 2) / d, r = far(dx, dy); if (x) input.pull(x.c.signal, part(dx / r) * x.way, by); if (y) input.pull(y.c.signal, part(dy / r) * y.way, by); }, (by) => { for (const { c } of along) input.pull(c.signal, undefined, by); });
  well.title = along.map((a) => a.c.label).join("; "); if (easy) { well.setAttribute("role", "group"); well.setAttribute("aria-label", along.find((a) => a.c.stick)?.c.stick ?? along.map((a) => a.c.label).join(" and ")); }
  const at = easy ? h("div", outs.length ? "dr-lever dr-plain dr-ringed" : "dr-lever dr-plain", well, ...outs) : x && y ? h("div", "dr-lever", well, h("div", "dr-ends", word(y, -1, "↑"), word(x, -1, "←"), word(y, 1, "↓"), word(x, 1, "→"))) : x ? h("div", "dr-slot", well, h("div", "dr-words", word(x, -1), word(x, 1))) : h("div", "dr-lever", well, h("div", "dr-ends dr-one", word(y!, -1, "↑"), word(y!, 1, "↓")));
  return { at, show(v) { const [w, d] = room(), vx = x ? (v[x.c.signal] ?? 0) * x.way : 0, vy = y ? (v[y.c.signal] ?? 0) * y.way : 0, r = far(vx, vy); knob.style.transform = `translate(${(vx / r * w).toFixed(1)}px, ${(vy / r * d).toFixed(1)}px)`; for (const e of ends) for (const on of [e.at, e.out]) on?.classList.toggle("dr-on", (v[e.signal] ?? 0) * e.to > .05); }, free() {} };
}

export interface Drive {
  /** Reads the hands, and gives their will to the run before it goes on by `real` seconds. */ steer(real: number, playing: boolean): void;
  /** The picture and the levers, if there is anything new. `playing`: the run goes on. */ show(real: number, playing: boolean): void;
  /** The run goes on, or waits; another has begun; a setting has changed. */ begun(on: boolean): void; begin(): void; changed(): void;
  stop(): void;
}
/** What it needs of the page. `lesson`: what is learned here; the line above tells its steps. `bar`, `again`: the page's own buttons, which stand in the overlay: to go on and wait, to start again. `joints`: which reading moves which joint, as the component's card says; `turns`: which reading, in revolutions a minute, turns which nodes of the model. */
export interface Asks { stage: HTMLElement; bar: readonly Node[]; again: readonly Node[]; release: RoomRelease; sim: Simulation; joints: Readonly<Record<string, { by: string; times: number }>>; turns: readonly { by: string; nodes: readonly string[] }[]; eye?: string; lesson?: Lesson; /** the settings it began with */ usual(): Settings; /** from where it began, once more */ anew(): void; run(): Run; choose(setting: string, option: string): void; play(on?: boolean): void; seen(eye: string | undefined): void }

export async function openDrive(o: Asks): Promise<Drive> {
  // a lesson teaches the real levers: there the simple way is not there at all, unless the lesson is driven by it
  const { sim, lesson } = o, guided = !!lesson && simply(lesson.job.steps, sim.controls ?? []), plain = (by: readonly string[] = []) => guided ? easyPad(by) : by.filter((k) => !lesson || !EASY.test(k)), controls = (sim.controls ?? []).map((c): Control => ({ ...c, by: [plain(c.by[0]), plain(c.by[1])] })).filter((c) => c.by.flat().length), table = sim.settings.map((s): Setting => ({ ...s, options: s.options.map((x) => ({ ...x, by: plain(x.by) })) })), simple = controls.some((c) => c.by.flat().some((k) => k.startsWith("Arrow")));
  const asset = await loadRoomAsset(o.release), joints = asset.manifest.joints as readonly ManifestJoint[];
  const shell = o.stage.parentElement!, panel = shell.querySelector<HTMLElement>(".cp-panel"), inert = !!panel?.inert, ask = (on: boolean) => { shell.classList.toggle("cp-asked", on); if (panel) panel.inert = !on; about.setAttribute("aria-expanded", String(on)); };
  const about = button(o.release.label, () => ask(!shell.classList.contains("cp-asked")), "dr-about"); about.prepend(icon("layers")); about.title = "Settings, curves and what to bear in mind";
  const style = h("style", null, css), canvas = h("canvas"), reads = h("div", "dr-reads"), warn = h("strong"), place = h("b"), line = h("span"), next = fixed("KeyC", "button8"), says = h("div", "dr-says", warn, place, line, next), root = h("div", "dr", style, canvas, says, about); shell.classList.add("cp-driven"); ask(false); canvas.tabIndex = 0; canvas.setAttribute("aria-label", "The machine in its yard. Drag to look round.");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" }), model = new PlacedAsset(asset, o.release, "driven"), yard = new Yard(renderer, model, o.run(), o.turns.map((t) => t.nodes), sim.dash), glass = sim.dash?.reads.map((id) => sim.readings.find((r) => r.id === id)!); let fresh = true, wide = 0, high = 0, passed = 0;
  const switches = table.filter((s) => s.options.some((x) => x.by?.length));
  const choose = (id: string, among: readonly string[]) => o.choose(id, among[(among.indexOf(o.run().settings[id]!) + 1) % among.length]!);
  // where to look from: one camera, which goes on to the next place as C does, and shows where it looks from now. The simple way goes between two: the first of its own, and outside
  const { views } = yard, both = views.filter((v, i) => !i || v.id === OUTSIDE), among = () => root.dataset.hand === "easy" ? both : views, after = () => among()[(among().indexOf(yard.view) + 1) % among().length]!, cam = button("", () => wishes.view(), "dr-eye");
  const named = () => { const now = yard.view, t = `View: ${now.label}. Press for ${after().label} (C)`; cam.replaceChildren(icon(now.id === OUTSIDE ? "view-around" : now.head ? "view-cab" : "view-camera")); cam.title = t; cam.setAttribute("aria-label", t); };
  const look = (eye: string) => { yard.eye = eye; canvas.classList.toggle("dr-mirror", !!yard.view.mirror); named(); o.seen(eye === views[0]!.id ? undefined : eye); fresh = true; };
  const wishes: Wishes = { choose, play: (on) => o.play(on), view: () => look(after().id), look(aside, up) { yard.look.aside = aside; yard.look.up = up; } };
  const input = new DriveInput(controls, table, wishes); const sound = sim.sounds && driveSound(sim.sounds);

  // ---- the overlay: go and wait, the directions, what steers, the pedals from the left, the stick, the readings, the view; opened, also all words, keys and switches
  const lines = controls.map((c) => part(c, false)).filter((c) => c.by.flat().length), sticks = [0, 2].flatMap((n) => { const on = lines.filter((c) => [n, n + 1].includes(axisOf(c)?.n ?? -1)); return on.length ? [on] : []; }), rest = lines.filter((c) => !sticks.flat().includes(c)).sort((a, b) => (foot(a) ?? "") < (foot(b) ?? "") ? -1 : 1), levers = [...sticks, ...rest.map((c) => [c])].map((all) => { const l = drawn(all.map((c) => ({ c, ...(axisOf(c) ?? lies(c)) })), input); reach(l.at, all.flatMap((c) => c.by.flat())); return { all, ...l }; });
  // the simple way's levers, those of the left stick and those of the right: the two of a stick on one round stick, one alone by itself; one that is held beside the left stick
  const offered = simple ? (sim.controls ?? []).filter((c) => c.simple || c.by.flat().some((k) => EASY.test(k))).map(plainly) : [], plains: (Lever & { all: Control[] })[] = [], side = (s: number) => {
    const all = offered.filter((a) => (a.c.from === 0 ? 0 : Math.floor(a.n / 2)) === s), y = all.find((a) => a.c.from < 0 && a.n === 2 * s + 1), x = all.find((a) => a.c.from < 0 && a.n === 2 * s), pair = x && y ? [y, x] : [];
    const made = (along: Along[]) => { const l = drawn(along, input, true); l.at.classList.add("dr-no-keys", "dr-no-pad"); plains.push({ all: along.map((a) => a.c), ...l }); return l.at; };
    return [...pair.length ? [made(pair)] : [], ...all.filter((a) => !pair.includes(a)).map((a) => made([a]))];
  }, left = side(0), right = side(1);
  const some = (is: (c: Control) => boolean) => levers.filter(({ all }) => is(all[0]!)).map((l) => l.at), stick = (n: number) => some((c) => Math.floor((axisOf(c)?.n ?? -2) / 2) === n), feet = some((c) => !axisOf(c) && c.from === 0 && !!foot(c)), presses = some((c) => !axisOf(c) && c.from === 0 && !foot(c)), slides = some((c) => !axisOf(c) && c.from < 0);
  // a setting of two positions is one button, named for the position it has a key for (not for "Off", where both have it); pressed, it goes there, or back. One of more, each with its key, is a row; where the
  // machine goes to some of them by itself, the others are a button each; where one key goes on to the next, one button, which says where it stands. The simple way goes only where its key goes:
  // whoever presses twice means it twice
  const mark = (s: Setting, x: Setting["options"][number], among: readonly string[], but = x.label[0], ...text: (Node | string)[]) => { const easy = x.by?.find((n) => EASY.test(n)), b = button("", () => { input.wake(); choose(s.id, easy && root.dataset.hand === "easy" ? among.filter((id) => s.options.find((y) => y.id === id)!.by?.includes(easy)) : among); }), k = signs(x.by, but), ahead = (e: Element) => e.className === "dr-easy" || guided && e.className === "dr-pad"; b.append(...k.filter(ahead), ...text, ...k.filter((e) => !ahead(e))); b.dataset.set = s.id; b.dataset.to = x.id; if (easy) b.style.setProperty("--easy", easy.at(-1)!); b.setAttribute("aria-label", `${s.label}: ${x.label}`); b.title = b.getAttribute("aria-label")!; return b; }, picture = (s: Setting) => isGlyph(s.glyph) ? [h("span", "dr-pic", icon(s.glyph))] : [];
  const keyed = (s: Setting) => s.options.filter((x) => x.by?.length), round = (s: Setting) => { const all = keyed(s); return s.options.length > 2 && all.length > 1 && all.every((x) => x.by![0] === all[0]!.by![0]); }, row = (s: Setting) => s.options.length > 2 && !round(s) && keyed(s).length === s.options.length;
  const each = switches.filter((s) => s.options.length > 2 && !round(s) && !row(s)).flatMap((s) => keyed(s).map((x) => reach(mark(s, x, [x.id], "", h("span", "dr-long", x.label), h("span", "dr-short", x.short ?? x.label)), x.by!))), rounds = switches.filter(round).map((s) => { const all = keyed(s), now = h("span", "dr-now"); return { s, all, now, b: reach(mark(s, all[0]!, all.map((x) => x.id), "", h("span", null, s.short ?? s.label), now), all[0]!.by!) }; });
  const many = switches.filter(row).map((s) => reach(h("div", "dr-switch", ...s.options.map((x) => mark(s, x, [x.id], undefined, h("b", null, x.label[0]!), h("span", null, x.label.slice(1))))), s.options.flatMap((x) => x.by ?? []))), two = switches.filter((s) => s.options.length === 2).map((s) => { const x = keyed(s).find((x) => x.label !== "Off") ?? keyed(s)[0]!, other = s.options.find((y) => y !== x)!; const b = mark(s, x, [x.id, other.id], undefined, ...picture(s), h("span", "dr-long", /^(On|Off)$/.test(x.label) ? s.label : x.label), h("span", "dr-short", s.short ?? s.label)), k = x.by?.find((n) => EASY.test(n));
    /* in the simple way a picture says what it does, and its name is said only to those who cannot see it */ if (isGlyph(s.glyph) && k) Object.assign(b.dataset, { long: b.title, short: `${s.short ?? s.label} (${k.at(-1)})` }); return reach(b, s.options.flatMap((x) => x.by ?? [])); }), alone = [...two, ...rounds.map((r) => r.b)] as HTMLElement[], marks = [...many.flatMap((p) => [...p.children] as HTMLElement[]), ...each, ...alone];
  // whoever drives may have nothing left to do, have tipped it over, or walk away: the same start again is one press, away from the four
  const anew = button("", () => o.anew(), "dr-anew"); anew.append(icon("turn"), h("span", null, "Start again")); anew.title = "Start again"; anew.setAttribute("aria-label", anew.title);
  // what can act by itself says above the overlay who has it, why, and when it acts next; what nobody hears from any more keeps its last numbers
  const who = sim.settings.find((s) => s.id === ITSELF.who), acts = sim.readings.find((r) => r.id === ITSELF.acts), has = h("b"), why = h("span"), soon = h("span"), state = who && h("div", "dr-state", has, why, soon), old = h("em", "dr-old", "Last known"); old.hidden = true; let heard: Read | undefined;
  const words = who ? { begin: "Press ▶, or take the levers.", again: "Paused. Press ▶, or take the levers.", pad: "To use a controller, press a button on it.", away: "Click the picture, then the controller works." } : { begin: "Press ▶, or just drive.", again: "Paused. Press ▶, or just drive.", pad: "To drive with a controller, press a button on it.", away: "Click the picture, then the controller drives." };
  const odd = h("div", "dr-odd"), marks4 = h("div", "dr-marks", ...each, ...alone, ...presses), more = button("", () => open(!hud.classList.contains("dr-open")), "dr-more"), size = h("div", "dr-size"), hud = h("section", "dr-hud", h("div", "dr-go", ...o.bar, fixed("Enter", "button0"), ...many), h("div", "dr-hands", ...stick(2), ...stick(0), ...feet, ...stick(1), ...left), slides.length ? h("div", "dr-slides", ...slides) : null, reads, odd, h("div", "dr-eyes", cam, fixed("KeyC", "button8")),
    marks4, right.length ? h("div", "dr-second", ...right) : null, h("div", "dr-again", h("small", null, "Start again"), ...o.again, sound?.at), anew, more, size, state); more.append(icon("chevron")); hud.setAttribute("aria-label", "Levers and readings"); root.append(hud); hud.addEventListener("pointermove", (e) => e.stopPropagation());
  // a button that is clicked does not take the keyboard: Space and Enter stay what they are for the machine
  hud.addEventListener("mousedown", (e) => e.preventDefault());
  let asked = false; const open = (on: boolean, by = true) => { asked = by && on; hud.classList.toggle("dr-open", on); more.title = on ? "Smaller" : "All levers and switches"; more.setAttribute("aria-label", more.title); more.setAttribute("aria-expanded", String(on)); dress(); lie(); };
  // the hand in use: the simple one while the overlay is closed, for the keys and the mouse, and in a lesson driven so for a controller too; opened, what moved a lever last
  let worn = ""; const dress = () => { const pad = input.device === "Game controller", closed = simple && !hud.classList.contains("dr-open"), hand = closed && (guided || !pad) ? "easy" : pad ? "pad" : "keys", now = [hand, input.device, input.pad].join(); input.simple = closed; if (now === worn) return; worn = now; fresh = true; root.classList.toggle("dr-padded", pad); if (root.dataset.hand !== hand) { root.dataset.hand = hand; named(); for (const b of marks) if (b.dataset.short) { b.title = b.dataset[hand === "easy" ? "short" : "long"]!; b.setAttribute("aria-label", b.title); } lie(); } };
  // where it lies (its middle across, its foot up from the bottom, as parts of the picture) and how large it is; kept for the next time
  const usual = () => ({ x: .5, y: .018, k: Math.min(1.7, Math.max(matchMedia("(pointer: coarse)").matches ? 1.25 : .95, wide / 1350)) }); let at: { x: number; y: number; k?: number } = { x: .5, y: .018 };
  try { const was = JSON.parse(stored(KEPT) ?? "") as typeof at; if ([was.x, was.y].every(Number.isFinite)) at = was; } catch { /* as usual */ }
  /** Its size and rows, then its place; `moved`: only its place has changed. */
  const lie = (moved = false) => { if (!moved) { hud.classList.toggle("dr-sized", !!at.k); hud.style.fontSize = LETTERS * (root.dataset.hand === "easy" ? GUEST(wide) : 1) * (at.k ?? usual().k) + "px"; fit(); } const w = hud.offsetWidth / 2 + 6, t = hud.offsetHeight + 6 + (state ? state.offsetHeight + 6 : 0); hud.style.left = Math.min(Math.max(wide - w, wide / 2), Math.max(Math.min(w, wide / 2), at.x * wide)) + "px"; hud.style.bottom = Math.max(6, Math.min(high - t, at.y * high)) + "px"; };
  // closed and too long for the window: closer together first, then as much smaller as it takes (more than once, as a button for a finger keeps its least size). For a guest
  // the first way to lie in which the words he sees on its buttons keep WORDS, else the last: in one row; the four on a row of their own; the rest above the four between
  // the levers. All three with every sign first; then all three without the keys' signs round the sticks, where they have pictures; then also without Start again's word
  const fit = () => {
    const base = hud.style.fontSize, LESS = ["dr-bare", "dr-wordless"]; hud.classList.remove("dr-tight", "dr-two", "dr-three", ...LESS); if (at.k || hud.classList.contains("dr-open")) return;
    const easy = root.dataset.hand === "easy", room = (root.clientWidth || wide) - 12, rows = () => hud.classList.contains("dr-three") ? ["dr-top", "dr-foot"] : [hud.classList.contains("dr-two") ? "dr-top" : ""];
    /* a guest's widest row, measured by itself in one line, with its padding and a little more; the others' line as it lies */ const need = () => !easy ? hud.scrollWidth : 8 + Math.max(...rows().map((row) => { hud.classList.add("dr-measure", ...row ? [row] : []); const w = hud.scrollWidth; hud.classList.remove("dr-measure", row || "dr-measure"); return w; }));
    if (need() <= room) return; hud.classList.add("dr-tight");
    for (const less of easy ? [0, 1, 2] : [0]) for (const way of easy ? ["", "dr-two", "dr-three"] : [""]) {
      hud.classList.remove("dr-two", "dr-three", ...LESS); hud.classList.add(...LESS.slice(0, less), ...way ? [way] : []); hud.style.fontSize = base;
      for (let i = 0; i < 4 && need() > room; i++) hud.style.fontSize = parseFloat(hud.style.fontSize) * room / (need() + (easy ? 0 : 8)) + "px";
      if (!easy || seen(hud) >= WORDS) return;
    }
  };
  const drag = (on: HTMLElement, pull: (e: PointerEvent, from: PointerEvent, was: Required<typeof at>) => void) => { let from: PointerEvent | undefined, was = usual();
    on.addEventListener("pointerdown", (e) => { if (e.button || on === hud && e.target !== hud && (e.target as Element).closest("button, .dr-well, .dr-size")) return; e.preventDefault(); from = e; was = { ...usual(), ...at }; on.setPointerCapture(e.pointerId); });
    on.addEventListener("pointermove", (e) => { if (from && on.hasPointerCapture(e.pointerId)) { pull(e, from, was); lie(on === hud); } }); on.addEventListener("lostpointercapture", () => { if (!from) return; from = undefined; store(KEPT, JSON.stringify(at)); }); };
  drag(hud, (e, from, was) => { at = { ...at, x: was.x + (e.clientX - from.clientX) / wide, y: was.y - (e.clientY - from.clientY) / high }; });
  drag(size, (e, from, was) => { const b = root.getBoundingClientRect(), mx = b.left + was.x * wide, my = b.bottom - was.y * high, far = (p: PointerEvent) => Math.hypot(p.clientX - mx, p.clientY - my); at = { ...at, k: Math.min(MOST, Math.max(LEAST, was.k * far(e) / Math.max(20, far(from)))) }; });
  size.title = "Drag to make it larger or smaller. Twice: as it was at first."; size.ondblclick = () => { at = { x: .5, y: .018 }; store(KEPT, ""); lie(); };

  /** A lever stands where the run says: its own reading, which comes after any delay, or else what was asked. The model's own levers and switches stand so too: a joint that carries the name of a control or of a setting. */
  const own = new Set(sim.readings.map((r) => r.id)), stands = (is: Read) => Object.fromEntries(controls.map((c) => [c.signal, own.has(c.signal) ? most(is[c.signal]!) : input.values[c.signal]!]));
  const led = joints.filter((j) => j.signal && typeof j.neutral === "number" && !o.joints[j.id]), lead = (now: Readonly<Record<string, number>>) => Object.fromEntries(led.map((j) => {
    const s = sim.settings.find((x) => x.id === j.signal), at = s?.options.find((x) => x.id === o.run().settings[s.id])?.label, v = s ? at === j.says?.[1] ? 1 : at === j.says?.[0] ? -1 : 0 : now[j.signal!] ?? 0, rest = j.neutral as number;
    return [j.id, rest + v * (v < 0 ? rest - j.lower : j.upper - rest)];
  }));
  /** When what it works with left the cab's picture for the first time: that is told once. */ let above: number | undefined; const tool = asset.manifest.components.find((c) => c.id === yard.holds)?.label.toLowerCase() ?? "load";
  // a guest's reading is as wide as its widest number on its scale, so that the line keeps its size while it changes
  const numbers = sim.readings.filter((r) => !r.unseen).slice(0, READINGS).map((r) => { const value = h("b"); reads.append(h("span", r.simple ? "dr-simple" : null, value, h("small", null, r.short ?? r.label))); value.title = r.label; if (r.simple) value.dataset.most = [r.from, r.to - 10 ** -r.digits].map((x) => told(r, x)).reduce((a, b) => b.length > a.length ? b : a); return { r, value }; }); reads.append(old);
  /** What cannot be switched now is grey: that comes and goes with a load or a height, with nobody at a switch. */
  const can = () => { for (const b of marks) { const no = String(!!o.run().cannot(b.dataset.set!, b.dataset.to!)); if (b.getAttribute("aria-disabled") !== no) b.setAttribute("aria-disabled", no); } };
  const changed = () => { const { settings } = o.run(), at = (s: Setting) => s.options.find((x) => x.id === settings[s.id])!;
    for (const { s, all, b, now } of rounds) { b.dataset.to = all[(all.indexOf(at(s)) + 1) % all.length]!.id; now.textContent = at(s).label; b.title = `${s.label}: ${at(s).label}`; b.setAttribute("aria-label", b.title); }
    for (const b of marks) b.setAttribute("aria-pressed", String(settings[b.dataset.set!] === b.dataset.to)); for (const { s, all, b } of rounds) b.setAttribute("aria-pressed", String(at(s) !== all[0])); can(); fresh = true;
    // what has no key here and is set otherwise than usual: a delay
    odd.textContent = sim.settings.filter((s) => !s.options.some((x) => x.by?.length) && settings[s.id] !== o.usual()[s.id]).map((s) => `${s.short ?? short(s.label)} ${s.options.find((x) => x.id === settings[s.id])!.label.replaceAll(" ", "\u00a0")}`).join(", "); odd.hidden = !odd.textContent; };

  // ---- a lesson: what its step uses is lit, and its line has the way out, and at its end the way on
  const light = () => { if (!lesson) return; for (const { all, at } of [...levers, ...plains]) { at.classList.toggle("dr-lit", all.some((c) => lesson.uses(c.signal))); for (const e of at.querySelectorAll<HTMLElement>("[data-signal]")) e.classList.toggle("dr-lit", lesson.uses(e.dataset.signal!)); } for (const b of marks) b.classList.toggle("dr-lit", lesson.uses(b.dataset.set!, alone.includes(b) ? undefined : b.dataset.to)); cam.classList.toggle("dr-lit", views.some((v) => v.id !== yard.eye && lesson.uses("view", v.id))); says.classList.toggle("dr-done", !lesson.step); };
  if (lesson) { const way = (label: string, href: string, cls?: string) => { const a = h("a", cls, label); a.href = href; return a; }, leave = way("Leave", lesson.leave, "dr-leave"); leave.title = "Leave the lesson"; says.append(h("nav", null, button("Again", () => (o.again[0] as HTMLElement).click()), lesson.next && !guided ? way("Next lesson", lesson.next) : null), leave); light(); }

  // ---- looking round: from outside a hand turns the picture and goes nearer, inside it turns the head, which comes back
  let from: [number, number] | undefined, rises = false;      // at the end of a round the view from outside goes up, to see what has been done
  canvas.onpointerdown = (e) => { rises = false; from = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); }; canvas.onlostpointercapture = () => { from = undefined; if (yard.eye !== OUTSIDE) wishes.look(0, 0); };
  canvas.onpointermove = (e) => { if (!from) return; const dx = e.clientX - from[0], dy = e.clientY - from[1]; fresh = true; if (yard.eye === OUTSIDE) { from = [e.clientX, e.clientY]; yard.round.turn -= dx * .3; yard.round.up = Math.min(80, Math.max(yard.lowest, yard.round.up + dy * .25)); } else wishes.look(Math.max(-1.6, Math.min(1.6, dx / 300)), Math.max(-1, Math.min(1, dy / 250))); };
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); if (yard.eye === OUTSIDE) { const [least, most] = yard.range; yard.round.away = Math.min(most, Math.max(least, yard.round.away * Math.exp(e.deltaY * .0012))); fresh = true; } }, { passive: false });

  const watch = new ResizeObserver(() => { const { width, height } = o.stage.getBoundingClientRect(); wide = Math.max(1, Math.round(width)); high = Math.max(1, Math.round(height)); renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(POINTS / (wide * high)))); renderer.setSize(wide, high, false); lie(); fresh = true; }); o.stage.prepend(root); watch.observe(o.stage); /* its words change after it is laid: it is laid again at its new size */ const laid = new ResizeObserver(() => lie()); laid.observe(hud);
  const { width, height } = o.stage.getBoundingClientRect(); wide = width; high = height; look((views.find((v) => v.id === o.eye) ?? views[0]!).id); changed(); hud.classList.add("dr-waits"); open(!simple, false);
  (window as unknown as { __drive: unknown }).__drive = { yard, renderer, input, get run() { return o.run(); }, again() { fresh = true; } };      // for tools that look at it
  return {
    steer(real, playing) { const was = input.device, now = input.step(real, playing); if (input.device !== was && input.device !== "Mouse") for (const l of levers) l.free(); dress(); if (playing) { o.run().steer?.(now); passed += real; } },
    begun(on) { fresh = true; if (on) hud.classList.add("dr-begun"); hud.classList.toggle("dr-waits", !on); if (on ? !asked : root.dataset.hand === "pad" && !asked) open(!on, false); },
    show(real, playing) {
      if (!playing && !fresh && !yard.turning) return; const run = o.run(), is = run.read(); fresh = false; sound?.hear(playing ? is : undefined);
      const now = stands(is); yard.follow({ ...Object.fromEntries(Object.entries(o.joints).map(([id, { by, times }]) => [id, most(is[by]!) * times])), ...lead(now) }, o.turns.map((t) => most(is[t.by]!) / 60), passed); passed = 0; if (glass) yard.dash?.show(glass.map((r) => [r.short ?? r.label, known(r, is[r.id]!)]), most(is[sim.dash!.back]!) < 0); yard.draw(wide, high, real);
      const silent = run.settings[ITSELF.link] === ITSELF.lost; if (!silent || !heard) heard = is; old.hidden = !silent;
      can(); for (const l of [...levers, ...plains]) l.show(now); for (const { r, value } of numbers) { const t = known(r, heard[r.id]!); if (value.textContent !== t) value.textContent = t; }
      if (lesson && playing) { const { at } = lesson; lesson.go(run, yard.eye); if (at !== lesson.at) { light(); rises = !lesson.step && yard.eye === OUTSIDE; } }
      if (rises) { yard.round.up += real * RISE; rises = yard.round.up < OVER; }
      // what asks for attention stands above: a lever that is held, a mistake of the lesson, or what the run warns of; under it the step, or else what has just happened
      const step = lesson?.step, notes = run.notes(), told = lesson ? notes.filter((n) => n.grave) : notes, note = state ? told.findLast((n) => run.time - n.t < STANDS) : standing(told, run.time), held = input.held.length ? `Let go of: ${input.held.join(", ")}` : "", pad = { none: input.device === "Game controller" ? "The controller is gone." : run.time > 0 ? "" : words.pad, away: words.away, strange: PAD_STRANGE, ready: "" }[input.pad];
      const waits = playing ? "" : [run.time > 0 ? words.again : lesson ? lesson.job.about : words.begin, pad].filter(Boolean).join(" "); if (yard.away) above ??= run.time; const lost = !waits && !lesson && yard.away && run.time - above! < STANDS ? `Most of the ${tool} is above the picture.` : "";
      const warns = waits || lesson && !step ? "" : held || lesson?.mistake(run.time) || (note?.grave ? note.text : ""), text = lesson && !(step && waits) ? lesson.says() : waits || lost || (note && !note.grave ? note.text : ""), at = step && !waits ? `${lesson!.at + 1} of ${lesson!.job.steps.length}` : "";
      for (const [e, t] of [[warn, warns], [place, at], [line, text]] as const) { if (e.textContent !== t) e.textContent = t; e.hidden = !t; } if (state) {
        // why it does what it does: the gravest thing that is not over, or else the last. What is told above is only what has just happened
        const still = notes.filter((n) => n.over === undefined), reason = still.findLast((n) => n.grave === 2) ?? still.at(-1), left = acts ? most(is[acts.id]!) : 0, was = why.textContent;
        for (const [e, t] of [[has, who!.options.find((x) => x.id === run.settings[who!.id])!.label], [why, reason?.text ?? ""], [soon, acts && left < acts.to ? `${acts.label} ${clock(Math.ceil(left))}` : ""]] as const) { if (e.textContent !== t) e.textContent = t; e.hidden = !t; } why.classList.toggle("dr-grave", !!reason?.grave); if (why.textContent !== was) lie(true);
      } next.hidden = !lost; says.hidden = !warns && !text;
    },
    begin() { rises = false; lesson?.begin(); light(); input.begin(); above = heard = undefined; for (const l of levers) l.free(); yard.begin(o.run()); changed(); hud.classList.add("dr-waits"); hud.classList.remove("dr-begun"); open(!simple, false); }, changed,
    stop() { sound?.stop(); watch.disconnect(); laid.disconnect(); input.dispose(); yard.dispose(); disposeRoomAsset(asset); renderer.dispose(); renderer.forceContextLoss(); root.remove(); shell.classList.remove("cp-driven", "cp-asked"); if (panel) panel.inert = inert; },
  };
}
