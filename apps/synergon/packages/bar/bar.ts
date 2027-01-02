// The bar of whatever is driven: one small see-through overlay over its picture, with the levers, which stand where they are told they stand, whoever moves them,
// the switches, the readings and the view; and above the picture one line that says what matters now. It is moved by its ground, made larger or smaller at its corner,
// and opens to show every switch. What a lever is comes from the table alone: a control on one axis of a controller's stick is drawn along that axis, two on the same
// stick are one stick, one that goes only one way is a pedal; a setting that has a key or a button is a switch here.
// It shows what the hand in use can reach, with that hand's signs: the controller, the keys, or the simple way (arrows, W A S D as the arrows, digits, the levers the table
// gives it too, and the readings the table marks for a guest). Its levers lie as a guest's controller has them, the arrows on the left stick: the two of a stick on one round
// stick, its letters at the rim, one that is held (a brake) a button beside the left one. The simple way is there until somebody opens the overlay: no key and no switch changes it.
// Where W A S D have levers of their own, the arrows are a second round stick, on the right.
// Who uses it: a component's machine (viewer/src/drive-stage.ts) and the page of Norway (worlds/norway/visit.ts). It knows neither, no machine by name, and draws no picture of the world.
import type { Control, Reading, Setting, Settings } from "../../shared/simulation.ts";
import { keyCap, told } from "./words.ts";
import { button, h, store, stored } from "./dom.ts";
import { ARROW, DriveInput, EASY, easily, onKeyboard, stickOf, type Wishes } from "./input.ts";
import css from "./bar.css" with { type: "text" };
import { padSign } from "./gamepad.ts";
import { type Glyph, icon, isGlyph } from "./icons.ts";
import { asksSetUp, deviceNames, type Helps, type Keys, ownKeys, ownMouse } from "@leitbild/view"; import { type Checklist, createChecklist, keysOfLine, type Listed, type Stand, standsOf, wordsOf } from "@leitbild/view/checklist"; import { openSetUp } from "@leitbild/view/set-up"; import { controlNamed } from "./levers.ts"; import { kept, shownOf } from "./own.ts";

/** At most so many readings in the overlay (the first four while it is small). */
const READINGS = 6;
/** The overlay: its letters, px, and how much larger they are for a guest; how small the words a guest sees on the line's buttons may become, px, before it lies otherwise; its size beside the
 *  usual one, least and most; where its place and size are kept. */
/** The smallest words on the buttons in it that can be seen, px: a key's sign is no word, and what else one can be is not looked for while driving. */
const seen = (hud: Element) => { let least = Infinity; const all = document.createTreeWalker(hud, NodeFilter.SHOW_TEXT); for (let t: Node | null; (t = all.nextNode());) { const e = t.parentElement!; if (/\p{L}{2}/u.test(t.textContent!) && e.offsetWidth && e.closest("button") && !e.closest("kbd, .dr-out, .dr-ways")) least = Math.min(least, parseFloat(getComputedStyle(e).fontSize)); } return least; };
const LETTERS = 13, WORDS = 18, GUEST = (wide: number) => Math.min(1.5, Math.max(1.15, wide / 960)), LEAST = .75, MOST = 2.4, LOW = 520, KEPT = "synergon.driveOverlay", FOLDED = "synergon.driveFolded";
const short = (label: string) => label.split(",")[0]!;
/** What a foot works: a controller's trigger, or a pedal of a station. The first number in it is its place from the left. */
const foot = (c: Control) => c.by[1].map((k) => /pedal_(\d)/.exec(k)?.[1]).find(Boolean) ?? (c.by[1].some((k) => /^button[67]$/.test(k)) ? "9" : undefined);
/** The hands that can be at work, and what each finds on its device under a name of the table. The line holds the signs of all; the style shows those of the hand in use. */
const HANDS = ["pad", "keys", "easy"] as const, GLYPH: Record<string, string> = { ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→", Space: "␣" }, WASD = Object.fromEntries(Object.entries(ARROW).map(([k, a]) => [a, k]));
const sign = (hand: typeof HANDS[number], k: string) => hand === "pad" ? padSign(k) : (hand === "easy" ? EASY.test(k) : !k.startsWith("Arrow")) ? GLYPH[k] ?? keyCap([k]) : undefined;
/** The same for a switch: its Space, which stops, is there in the simple way too. */ const SWITCH = (k: string) => k === "Space" ? "Digit␣" : k;
/** What the simple way writes for a key: its letter, W A S D for the arrows, unless the letters are `apart`. */
const letter = (by: readonly string[], apart: boolean) => { const k = by.find(onKeyboard); return k ? [h("kbd", "dr-easy", apart && k in GLYPH ? GLYPH[k]! : keyCap([WASD[k] ?? k])!)] : []; };
const signs = (by: readonly string[] = [], but?: string) => HANDS.flatMap((hand) => { const s = by.map((k) => sign(hand, k)).find(Boolean); return s && s !== but ? [h("kbd", "dr-" + hand, s)] : []; });
/** What every machine has: a key, which the simple way shows too, and a button. */
const fixed = (key: string, pad: string) => h("span", "dr-fixed", h("kbd", "dr-pad", padSign(pad)), h("kbd", "dr-keys dr-easy", keyCap([key])));
/** Marks what a hand cannot reach. */
const reach = <E extends HTMLElement>(e: E, names: readonly string[]) => { for (const hand of HANDS) if (!names.some((k) => sign(hand, k))) e.classList.add("dr-no-" + hand); return e; };

/** One lever as it is drawn: the controls it carries, and where its knob stands for their values (right and down, -1 to 1). */
interface Lever { at: HTMLElement; show(values: Readonly<Record<string, number>>): void; free(): void }
/** A control, the axis it lies on, even across and odd down (the axes of a controller's sticks, two to a stick), and which way its last end is on the screen. */
interface Along { c: Control; n: number; way: number; /** What a person finds on the controller for its last end, where it is pressed and lies on no stick. */ pad?: string }
const axisOf = (c: Control) => { for (const end of [1, 0] as const) for (const k of c.by[end]) { const m = /^(-?)axis(\d)$/.exec(k); if (m) return { n: Number(m[2]), way: (end ? 1 : -1) * (m[1] ? -1 : 1) }; } return undefined; };
/** One that lies on no axis stands upright, or across where its ends are the left and the right. */
const lies = ({ ends }: Control) => ends.includes("Left") ? { n: 0, way: ends[0] === "Left" ? 1 : -1 } : { n: 1, way: -1 };
/** What the other hands have of a lever, and what the simple way has: its arrows and digits, and its keys where the table gives it to the simple way too. */
const part = (c: Control, easy: boolean): Control => { const has = (k: string) => EASY.test(k) || easy && !!c.simple && onKeyboard(k); return { ...c, by: [c.by[0].filter((k) => has(k) === easy), c.by[1].filter((k) => has(k) === easy)] }; };
/** Where the simple way draws a lever: on the stick a guest's controller has for it, the arrows on the left one, or on the right one where the letters are `apart`. */
const plainly = (c: Control, apart: boolean): Along => { const on = (by: readonly string[]) => { const stick = by.flatMap(stickOf); return !stick.length ? by : apart ? stick.map((k) => k.replace("0", "2").replace("1", "3")) : stick; }; const pad = c.by[1].map(padSign).find(Boolean); return { c: part(c, true), ...(axisOf({ ...c, by: [on(c.by[0]), on(c.by[1])] }) ?? lies(c)), ...(pad ? { pad } : {}) }; };

function drawn(along: readonly Along[], input: DriveInput, easy = false): Lever {
  const kind = (e: PointerEvent) => e.pointerType === "mouse" ? "Mouse" as const : "Touch" as const, well = h("div", "dr-well"), hold = (pull: (e: PointerEvent, b: DOMRect) => void, free: (by: "Mouse" | "Touch") => void) => {
    // read against where the lever was when it was taken hold of: the first touch may start the run, and the line then lies anew
    let b: DOMRect; well.onpointerdown = (e) => { e.preventDefault(); e.stopPropagation(); well.setPointerCapture(e.pointerId); pull(e, b = well.getBoundingClientRect()); }; well.onpointermove = (e) => { e.stopPropagation(); if (well.hasPointerCapture(e.pointerId)) pull(e, b); }; well.onlostpointercapture = (e) => free(kind(e));
  };
  const tell = easy ? (by: readonly string[]) => letter(by, input.apart) : (by: readonly string[]) => signs(by), [first] = along;
  if (first!.c.from === 0 && (easy || !foot(first!.c))) {      // held as long as it is pressed, like a horn; in the simple way also a pedal, which goes down as a key moves it
    const { c } = first!, b = button(short(c.label), () => {}, easy ? "dr-press dr-plain" : "dr-press"); b.dataset.signal = c.signal; b.append(...tell(c.by[1]), ...(easy && first!.pad ? [h("kbd", "dr-pad", first!.pad)] : [])); b.onpointerdown = (e) => { b.setPointerCapture(e.pointerId); input.pull(c.signal, 1, kind(e), easy); }; b.onlostpointercapture = (e) => input.pull(c.signal, undefined, kind(e)); return { at: b, show(v) { b.classList.toggle("dr-on", (v[c.signal] ?? 0) > .5); }, free() {} };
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
  /* a stick of the simple way says under it what it is for */ const name = along.find((a) => a.c.stick)?.c.stick, plain = easy && h("div", outs.length ? "dr-lever dr-plain dr-ringed" : "dr-lever dr-plain", well, ...outs), at = plain ? name ? h("div", "dr-called", plain, h("small", "dr-name", name)) : plain : x && y ? h("div", "dr-lever", well, h("div", "dr-ends", word(y, -1, "↑"), word(x, -1, "←"), word(y, 1, "↓"), word(x, 1, "→"))) : x ? h("div", "dr-slot", well, h("div", "dr-words", word(x, -1), word(x, 1))) : h("div", "dr-lever", well, h("div", "dr-ends dr-one", word(y!, -1, "↑"), word(y!, 1, "↓")));
  return { at, show(v) { const [w, d] = room(), vx = x ? (v[x.c.signal] ?? 0) * x.way : 0, vy = y ? (v[y.c.signal] ?? 0) * y.way : 0, r = far(vx, vy); knob.style.transform = `translate(${(vx / r * w).toFixed(1)}px, ${(vy / r * d).toFixed(1)}px)`; for (const e of ends) for (const on of [e.at, e.out]) on?.classList.toggle("dr-on", (v[e.signal] ?? 0) * e.to > .05); }, free() {} };
}

/** What is driven, and what the page around it can do. `root`: where it is laid, over the picture. `guided`: a lesson that is driven the simple way. */
export interface Driven {
  root: HTMLElement; /** What is driven, in words, for "Set up controls"; and the names one's own keys for it are kept by, its own first (left out: what it is called). */ called: string; kinds?: readonly string[]; controls: readonly Control[]; settings: readonly Setting[]; readings: readonly Reading[]; guided?: boolean; /** All controls with all their keys, where a lesson leaves some out: they say on which stick each lies. */ whole?: readonly Control[];
  /** How the settings stand now, and why one cannot have an option now. */ now(): Settings; cannot(setting: string, option: string): unknown;
  /** `choose` is told one position. */ wishes: Omit<Wishes, "choose"> & { choose(setting: string, option: string): void };
  /** Where it looks from now, and where C looks from next; left out: there is one view. */ eye?(): { label: string; next: string; icon: Glyph };
  /** The page's own buttons: to go and to wait; to start again from somewhere; what else one can be, at its end; and to start again at once. */ go?: readonly Node[]; again?: readonly (Node | undefined)[]; ways?: readonly Node[]; anew?(): void;
  /** Seconds a key takes to move a lever to its end, and back; left out: as a hand does it. */ pace?: { readonly rise: number; readonly fall: number };
  /** One line on top of it. */ above?: HTMLElement; /** The longest a reading can be written, where that is not a number on its scale. */ widest?: Readonly<Record<string, readonly string[]>>;
  /** Lists of what has to be so, which somebody may open: none is there by itself. */ lists?: readonly Listed[]; /** How a reading or a switch of it stands now, for the lines of a list that the machine itself knows. */ reads?(variable: string): Stand | undefined;
  /** Something on it has changed. */ fresh?(): void;
}
/** What every bar has on a key of its own, which nothing else can be given; the sound where there is one. */
const ALWAYS = (o: Driven) => [{ does: "Go on, or wait", by: ["Enter", "button9"] }, ...(o.eye ? [{ does: "Look from the next place", by: ["KeyC", "button8"] }] : []), { does: "Look to the left and to the right", by: ["button14", "button15"] }, { does: "Sound on or off", by: ["KeyM"] }].map(({ does, by }) => ({ does, controls: by.map((n) => controlNamed(n)!) }));
/** The line above the picture: a warning, the place in what is learned, what is told, and that C looks from elsewhere. It stays while the bar is made anew. */
const lineOf = () => { const warn = h("strong"), place = h("b"), line = h("span"), next = fixed("KeyC", "button8"), says = h("div", "dr-says", warn, place, line, next); says.hidden = true; return { says, warn, place, line, next }; };
/** The bar, and "Set up controls" behind its cog. When somebody gives a key to something else the bar is made anew with what works now, and stands as it stood. */
export function openBar(given: Driven) {
  let list: Checklist | undefined, unfolds: boolean | undefined; const o: Driven = { ...given, fresh() { given.fresh?.(); list?.draws(); } }, lists = o.lists?.length ? () => list?.opens(!list.isOpen()) : undefined;
  const own = ownKeys(window), names = deviceNames(window), told = lineOf(), kinds = o.kinds ?? [o.called], was: { size?: readonly [number, number, number?]; changed?: string; light?: Parameters<Bar["light"]>; begun?: boolean; ready?: true } = {}; let bar = make(o, own.read(), kinds, told, () => setUp(), lists), closes: (() => void) | undefined;
  const setUp = () => {
    if (closes) return; bar.input.leave(); const { kept: { real, simple } } = bar, easy = !!simple && !bar.isOpen(), { hand, ours } = easy ? simple : real;
    closes = openSetUp({ page: window, hand: () => hand, called: easy ? `${o.called}, the simple way` : o.called, ...(simple ? { note: easy ? "Its real levers have keys of their own: make the overlay larger first, then open this again." : "These are its real levers. The simple way has keys of its own: make the overlay smaller first, then open this again." } : {}), sets: [ours], besides: [...ALWAYS(o), { does: "Set up controls", controls: ["?"] }], own, names, mouse: { own: ownMouse(window) }, closed: () => { closes = undefined; } });
  };
  const asks = (e: KeyboardEvent) => { if (asksSetUp(window, e)) { e.preventDefault(); setUp(); } }; addEventListener("keydown", asks);
  const ends = own.heard(() => { const isOpen = bar.isOpen(), isFolded = bar.isFolded(); bar.stop(); bar = make(o, own.read(), kinds, told, setUp, lists); bar.listed(!!list?.isOpen()); if (was.size) bar.size(...was.size); if (was.changed !== undefined) bar.changed(was.changed); if (was.begun !== undefined) bar.begun(was.begun); if (was.ready) bar.ready(); bar.open(isOpen); bar.fold(isFolded); if (was.light) bar.light(...was.light); o.fresh?.(); });
  if (o.lists?.length) {
    // joined, a line has the keys of its levers as they are now, and the overlay is folded for as long; separate, it stays as it is
    const word = (one: Helps) => { const { action, held } = one.reach.work; return held ? o.controls.find((c) => c.signal === action)?.lever ?? action : action.replaceAll("-", " "); };
    list = createChecklist({ page: window, lists: o.lists,
      keys: (line) => { const { input, kept: { real, simple } } = bar, { hand, ours } = simple && !bar.isOpen() ? simple : real; return keysOfLine(wordsOf(line, kinds), hand, [...own.read(), ours], input.device === "Game controller", (one, far) => bar.works(one, far), word); }, knows: (line) => standsOf(line, kinds, (variable) => o.reads?.(variable)),
      changed() { const isOpen = !!list?.isOpen(), joins = isOpen && !!list?.isJoined(); if (joins && unfolds === undefined) { unfolds = !bar.isFolded(); bar.fold(true); } else if (!joins && unfolds !== undefined) { bar.fold(!unfolds); unfolds = undefined; } o.root.dataset.list = joins ? "joined" : isOpen ? "separate" : ""; bar.listed(isOpen); } });
    o.root.append(list.at);
  }
  return {
    /** What the hands ask, of the bar that is there now. */ input: new Proxy({} as DriveInput, { get: (_, k) => { const v = Reflect.get(bar.input, k, bar.input) as unknown; return typeof v === "function" ? v.bind(bar.input) : v; } }), says: told.says,
    named: () => bar.named(), changed(otherwise = "") { bar.changed(was.changed = otherwise); }, moved() { bar.moved(); }, size(w: number, d: number, foot = 0) { was.size = [w, d, foot]; bar.size(w, d, foot); }, ready() { was.ready = true; bar.ready(); },
    step: (real: number, playing: boolean) => bar.step(real, playing), show(...a: Parameters<Bar["show"]>) { bar.show(...a); list?.stands(); }, say(...a: Parameters<Bar["say"]>) { bar.say(...a); }, light(...a: Parameters<Bar["light"]>) { was.light = a; bar.light(...a); }, begun(on: boolean) { was.begun = on; bar.begun(on); }, begin() { was.begun = false; bar.begin(); },
    stop() { removeEventListener("keydown", asks); ends(); closes?.(); list?.stops(); bar.stop(); told.says.remove(); },
  };
}
type Bar = ReturnType<typeof make>;
function make(o: Driven, own: readonly Keys[], kinds: readonly string[], { says, warn, place, line, next }: ReturnType<typeof lineOf>, setUp: () => void, lists?: () => void) {
  const mine = kept(o, kinds, own), { controls } = mine, shown = shownOf(mine), isOwn = shown.controls !== controls;
  const { root, guided = false } = o, simple = controls.some((c) => c.simple || c.by.flat().some((k) => k.startsWith("Arrow"))), input = new DriveInput(controls, mine.settings, { ...o.wishes, choose: (id, among) => choose(id, among) }, undefined, o.pace, mine);
  const reads = h("div", "dr-reads"), old = h("em", "dr-old", "Last known"); old.hidden = true; let wide = 1, high = 1, under = 0;
  const switches = shown.settings.filter((s) => s.options.some((x) => x.by?.length)).map((s): Setting => ({ ...s, options: s.options.map((x) => x.by ? { ...x, by: x.by.map(SWITCH) } : x) }));
  const choose = (id: string, among: readonly string[]) => o.wishes.choose(id, among[(among.indexOf(o.now()[id]!) + 1) % among.length]!);
  const cam = button("", () => o.wishes.view(), "dr-eye"), named = () => { if (!o.eye) return; const now = o.eye(), t = `View: ${now.label}. Press for ${now.next} (C)`; cam.replaceChildren(icon(now.icon)); cam.title = t; cam.setAttribute("aria-label", t); };

  // ---- the overlay: go and wait, the directions, what steers, the pedals from the left, the stick, the readings, the view; opened, also all words, keys and switches
  const lines = shown.controls.map((c) => part(c, false)).filter((c) => c.by.flat().length), sticks = [0, 2].flatMap((n) => { const on = lines.filter((c) => [n, n + 1].includes(axisOf(c)?.n ?? -1)); return on.length ? [on] : []; }), rest = lines.filter((c) => !sticks.flat().includes(c)).sort((a, b) => (foot(a) ?? "") < (foot(b) ?? "") ? -1 : 1), levers = [...sticks, ...rest.map((c) => [c])].map((all) => { const l = drawn(all.map((c) => ({ c, ...(axisOf(c) ?? lies(c)) })), input); reach(l.at, all.flatMap((c) => c.by.flat())); return { all, ...l }; });
  // the simple way's levers, those of the left stick and those of the right: the two of a stick on one round stick, one alone by itself; one that is held beside the left stick
  const whole = o.whole ?? o.controls, apart = isOwn ? easily(whole, o.settings).apart : input.apart, offered = simple ? (isOwn ? shown.simple : whole).filter((c) => c.simple || c.by.flat().some((k) => EASY.test(k))).map((c): Along => { const there = plainly(c, apart); return isOwn && !axisOf(c) ? { ...there, ...(({ n, way }) => ({ n, way }))(plainly(whole.find((x) => x.signal === c.signal) ?? c, apart)) } : there; }) : [], plains: (Lever & { all: Control[] })[] = [], side = (s: number) => {
    const all = offered.filter((a) => (a.c.from === 0 ? 0 : Math.floor(a.n / 2)) === s), pairs = all.filter((a) => a.c.from < 0 && a.n === 2 * s + 1).flatMap((y) => { const x = all.find((a) => a.c.from < 0 && a.n === 2 * s && a.c.stick === y.c.stick); return x ? [[y, x]] : []; });
    const made = (along: Along[]) => { const l = drawn(along, input, true); l.at.classList.add("dr-no-keys", "dr-no-pad"); plains.push({ all: along.map((a) => a.c), ...l }); return l.at; };
    return [...pairs.map(made), ...all.filter((a) => !pairs.flat().includes(a)).map((a) => made([a]))];
  }, left = side(0), right = side(1);
  const some = (is: (c: Control) => boolean) => levers.filter(({ all }) => is(all[0]!)).map((l) => l.at), stick = (n: number) => some((c) => Math.floor((axisOf(c)?.n ?? -2) / 2) === n), feet = some((c) => !axisOf(c) && c.from === 0 && !!foot(c)), presses = some((c) => !axisOf(c) && c.from === 0 && !foot(c)), slides = some((c) => !axisOf(c) && c.from < 0);
  // a setting of two positions is one button, named for the position it has a key for (not for "Off", where both have it); pressed, it goes there, or back. One of more, each with its key, is a row; where the
  // machine goes to some of them by itself, the others are a button each; where one key goes on to the next, one button, which says where it stands. The simple way goes only where its key goes:
  // whoever presses twice means it twice
  const mark = (s: Setting, x: Setting["options"][number], among: readonly string[], but = x.label[0], ...text: (Node | string)[]) => { const easy = x.by?.find((n) => EASY.test(n)), b = button("", () => { input.wake(); choose(s.id, easy && root.dataset.hand === "easy" ? among.filter((id) => s.options.find((y) => y.id === id)!.by?.includes(easy)) : among); }), k = signs(x.by, but), ahead = (e: Element) => e.className === "dr-easy" || guided && e.className === "dr-pad"; b.append(...k.filter(ahead), ...text, ...k.filter((e) => !ahead(e))); b.dataset.set = s.id; b.dataset.to = x.id; if (easy && /\d$/.test(easy)) b.style.setProperty("--easy", easy.at(-1)!); b.setAttribute("aria-label", `${s.label}: ${x.label}`); b.title = b.getAttribute("aria-label")!; return b; }, picture = (s: Setting) => isGlyph(s.glyph) ? [h("span", "dr-pic", icon(s.glyph))] : [];
  const keyed = (s: Setting) => s.options.filter((x) => x.by?.length), round = (s: Setting) => { const all = keyed(s); return s.options.length > 2 && all.length > 1 && all.every((x) => x.by![0] === all[0]!.by![0]); }, row = (s: Setting) => s.options.length > 2 && !round(s) && keyed(s).length === s.options.length;
  const each = switches.filter((s) => s.options.length > 2 && !round(s) && !row(s)).flatMap((s) => keyed(s).map((x) => reach(mark(s, x, [x.id], "", h("span", "dr-long", x.label), h("span", "dr-short", x.short ?? x.label)), x.by!))), rounds = switches.filter(round).map((s) => { const all = keyed(s), now = h("span", "dr-now"); return { s, all, now, b: reach(mark(s, all[0]!, all.map((x) => x.id), "", h("span", null, s.short ?? s.label), now), all[0]!.by!) }; });
  const many = switches.filter(row).map((s) => reach(h("div", "dr-switch", ...s.options.map((x) => mark(s, x, [x.id], undefined, h("b", null, x.label[0]!), h("span", null, x.label.slice(1))))), s.options.flatMap((x) => x.by ?? []))), two = switches.filter((s) => s.options.length === 2).map((s) => { const x = keyed(s).find((x) => x.label !== "Off") ?? keyed(s)[0]!, other = s.options.find((y) => y !== x)!; const b = mark(s, x, [x.id, other.id], undefined, ...picture(s), h("span", "dr-long", /^(On|Off)$/.test(x.label) ? s.label : x.label), h("span", "dr-short", s.short ?? s.label)), k = x.by?.find((n) => EASY.test(n));
    /* in the simple way a picture says what it does, and its name is said only to those who cannot see it */ if (isGlyph(s.glyph) && k) Object.assign(b.dataset, { long: b.title, short: `${s.short ?? s.label} (${k.at(-1)})` }); return reach(b, s.options.flatMap((x) => x.by ?? [])); }), alone = [...two, ...rounds.map((r) => r.b)] as HTMLElement[], marks = [...many.flatMap((p) => [...p.children] as HTMLElement[]), ...each, ...alone];
  // whoever drives may have nothing left to do, have tipped it over, or walk away: the same start again is one press, away from the four
  const anew = o.anew && button("", o.anew, "dr-anew"); if (anew) { anew.append(icon("turn"), h("span", null, "Start again")); anew.title = "Start again"; anew.setAttribute("aria-label", anew.title); }
  const odd = h("div", "dr-odd"); odd.hidden = true; const marks4 = h("div", "dr-marks", ...each, ...alone, ...presses), more = button("", () => open(!hud.classList.contains("dr-open")), "dr-more"), /* it opens where it has something more to show */ opens = !!switches.length || !!o.again, size = h("div", "dr-size"), cog = button("", setUp), folder = button("", () => { fold(!hud.classList.contains("dr-folded")); store(FOLDED, hud.classList.contains("dr-folded") ? "yes" : ""); }), lister = lists && button("", lists, "dr-lister"), edge = h("div", "dr-edge", lister, cog, folder), hud = h("section", "dr-hud", o.go || many.length ? h("div", "dr-go", ...o.go ? [...o.go, fixed("Enter", "button0")] : [], ...many) : null, h("div", "dr-hands", ...stick(2), ...stick(0), ...feet, ...stick(1), ...left), slides.length ? h("div", "dr-slides", ...slides) : null, reads, odd, o.eye ? h("div", "dr-eyes", h("div", "dr-called", cam, h("small", "dr-name", "View")), fixed("KeyC", "button8")) : null,
    marks4, right.length ? h("div", "dr-second", ...right) : null, o.again ? h("div", "dr-again", h("small", null, "Start again"), ...o.again) : null, anew ?? null, o.ways ? h("div", "dr-ways", ...o.ways) : null, opens && more, size, o.above, edge); more.append(icon("chevron")); cog.append(icon("settings")); if (lister) { lister.append(icon("ticks")); lister.title = "Checklist"; lister.setAttribute("aria-label", "Checklist"); lister.setAttribute("aria-expanded", "false"); } cog.title = "Set up controls: what every key and button does, and your devices. Key: ?"; cog.setAttribute("aria-label", "Set up controls"); hud.classList.toggle("dr-whole", !opens); hud.setAttribute("aria-label", "Levers and readings"); root.append(hud); hud.addEventListener("pointermove", (e) => e.stopPropagation());
  // a button that is clicked does not take the keyboard: Space and Enter stay what they are for the machine
  hud.addEventListener("mousedown", (e) => e.preventDefault());
  let asked = false; const open = (on: boolean, by = true) => { asked = by && on; hud.classList.toggle("dr-open", on); more.title = on ? "Smaller" : "All levers and switches"; more.setAttribute("aria-label", more.title); more.setAttribute("aria-expanded", String(on)); dress(); lie(); };
  /** Folded away, only what must be seen stays: what it says, the button it waits for, and what opens it again. The keys and the controller go on. */
  const fold = (on: boolean) => { if (on) for (const l of levers) l.free(); hud.classList.toggle("dr-folded", on); folder.replaceChildren(icon(on ? "levers" : "minus")); folder.title = on ? "Show the levers" : "Fold the levers away. Their keys go on working."; folder.setAttribute("aria-label", on ? "Show the levers" : "Fold the levers away"); folder.setAttribute("aria-expanded", String(!on)); lie(); };
  // the hand in use: the simple one while the overlay is closed, for every device; opened, what moved a lever last
  let worn = ""; const dress = () => { const pad = input.device === "Game controller", closed = simple && !hud.classList.contains("dr-open"), hand = closed ? "easy" : pad ? "pad" : "keys", now = [hand, input.device, input.pad].join(); input.simple = closed; if (now === worn) return; worn = now; o.fresh?.(); root.classList.toggle("dr-padded", pad); if (root.dataset.hand !== hand) { root.dataset.hand = hand; named(); for (const b of marks) if (b.dataset.short) { b.title = b.dataset[hand === "easy" ? "short" : "long"]!; b.setAttribute("aria-label", b.title); } lie(); } };
  // where it lies (its middle across, its foot up from the bottom, as parts of the picture) and how large it is: for a finger larger, and in a picture lower than LOW so much smaller that it leaves the picture most of its height; kept for the next time
  const usual = () => ({ x: .5, y: .018, k: Math.max(LEAST, Math.min(1.7, high / LOW, Math.max(matchMedia("(pointer: coarse)").matches ? 1.25 : .95, wide / 1350))) }); let at: { x: number; y: number; k?: number } = { x: .5, y: .018 };
  try { const was = JSON.parse(stored(KEPT) ?? "") as typeof at; if ([was.x, was.y].every(Number.isFinite)) at = was; } catch { /* as usual */ }
  /** Its size and rows, then its place; `moved`: only its place has changed. */
  const lie = (moved = false) => { if (!moved) { hud.classList.toggle("dr-sized", !!at.k); hud.style.fontSize = LETTERS * (root.dataset.hand === "easy" ? GUEST(wide) : 1) * (at.k ?? usual().k) + "px"; fit(); } const w = hud.offsetWidth / 2 + 6, t = hud.offsetHeight + 6 + (Math.max(o.above ? o.above.offsetHeight + 6 : 0, hud.classList.contains("dr-folded") ? 0 : edge.offsetHeight)); /* a list that is open ends above it */ root.style.setProperty("--dr-tall", `${t}px`); hud.style.left = Math.min(Math.max(wide - w, wide / 2), Math.max(Math.min(w, wide / 2), at.x * wide)) + "px"; hud.style.bottom = Math.max(6 + under, Math.min(high - t, at.y * high)) + "px"; };
  // closed and too long for the window: closer together first, then as much smaller as it takes (more than once, as a button for a finger keeps its least size). For a guest
  // the first way to lie in which the words he sees on its buttons keep WORDS, else the last: in one row; the four on a row of their own; the rest above the four between
  // the levers. All three with every sign first; then all three without the keys' signs round the sticks, where they have pictures; then also without Start again's word
  const fit = () => {
    const base = hud.style.fontSize, LESS = ["dr-bare", "dr-wordless"]; hud.classList.remove("dr-tight", "dr-two", "dr-three", ...LESS); if (at.k || hud.classList.contains("dr-open") || hud.classList.contains("dr-folded")) return;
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


  // a guest's reading is as wide as its widest number on its scale, so that the line keeps its size while it changes
  const numbers = o.readings.filter((r) => !r.unseen).slice(0, READINGS).map((r) => { const value = h("b"); reads.append(h("span", r.simple ? "dr-simple" : null, value, h("small", null, r.short ?? r.label))); value.title = r.label; if (r.simple) value.dataset.most = (o.widest?.[r.id] ?? [r.from, r.to - 10 ** -r.digits].map((x) => told(r, x))).reduce((a, b) => b.length > a.length ? b : a); return { r, value }; }); reads.append(old);
  /** What cannot be switched now is grey: that comes and goes with a load or a height, with nobody at a switch. */
  const can = () => { for (const b of marks) { const no = String(!!o.cannot(b.dataset.set!, b.dataset.to!)); if (b.getAttribute("aria-disabled") !== no) b.setAttribute("aria-disabled", no); } };
  const changed = (otherwise = "") => { const settings = o.now(), at = (s: Setting) => s.options.find((x) => x.id === settings[s.id])!;
    for (const { s, all, b, now } of rounds) { b.dataset.to = all[(all.indexOf(at(s)) + 1) % all.length]!.id; now.textContent = at(s).label; b.title = `${s.label}: ${at(s).label}`; b.setAttribute("aria-label", b.title); }
    for (const b of marks) b.setAttribute("aria-pressed", String(settings[b.dataset.set!] === b.dataset.to)); for (const { s, all, b } of rounds) b.setAttribute("aria-pressed", String(at(s) !== all[0])); can(); o.fresh?.();
    // what has no key here and is set otherwise than usual: a delay
    odd.textContent = otherwise; odd.hidden = !otherwise; };
  const style = h("style", null, css); root.prepend(style); root.classList.add("dr"); root.insertBefore(says, hud); /* its words change after it is laid: it is laid again at its new size */ const laid = new ResizeObserver(() => lie()); laid.observe(hud);

  return {
    input, kept: mine, named, changed, fold, listed(on: boolean) { lister?.setAttribute("aria-expanded", String(on)); },
    /** Somebody works one thing from elsewhere on the page: a lever for as long as it is held, as a key does it, or a switch. */
    works({ reach: { work, end } }: Helps, far: 0 | 1) {
      if (work.held) input.pull(work.action, far ? Number(work.ends![end]) : undefined, "Mouse", true);
      else if (far) { const all = o.settings.find((s) => s.id === work.action)!.options, to = work.id.slice(`set ${work.action} `.length), has = all.filter((x) => x.by?.length); input.wake(); choose(work.action, to ? [to] : (has.length ? has : all).map((x) => x.id)); }
    },
    isOpen: () => !simple || hud.classList.contains("dr-open"), isFolded: () => hud.classList.contains("dr-folded"), open(on: boolean) { if (on !== hud.classList.contains("dr-open")) open(on); }, /** Its place again, where the line on top of it has other words. */ moved() { lie(true); }, /** The picture is so large now, px; `foot`: so much of it below is somebody else's. */ size(w: number, d: number, foot = 0) { wide = w; high = d; under = foot; lie(); },
    /** It is there from now on: the pictures and the words are as things stand. */ ready() { named(); open(!simple, false); /* whoever has no key and no controller has only what is drawn: for a finger it is never folded at first */ fold(!!stored(FOLDED) && !matchMedia("(pointer: coarse)").matches); },
    /** Reads the hands, and says what they ask of every lever. */
    step(real: number, playing: boolean) { const was = input.device, now = input.step(real, playing); if (input.device !== was && input.device !== "Mouse") for (const l of levers) l.free(); dress(); return now; },
    /** Where every lever stands, and what every reading says; `stale`: nobody hears from it any more, so these are the last; `without`: what does nothing now, by signal and id, is not there. */
    show(now: Readonly<Record<string, number>>, says: (r: Reading) => string, stale = false, without?: ReadonlySet<string>) { old.hidden = !stale; can(); for (const l of [...levers, ...plains]) { l.show(now); l.at.classList.toggle("dr-gone", !!without && l.all.every((c) => without.has(c.signal))); } for (const { r, value } of numbers) { const t = says(r); value.parentElement!.classList.toggle("dr-gone", !!without?.has(r.id)); if (value.textContent !== t) value.textContent = t; } },
    /** The line above the picture: a warning, the place in what is learned, and what is told; `view`: that C looks from elsewhere. */
    say(warns: string, at: string, text: string, view = false) { for (const [e, t] of [[warn, warns], [place, at], [line, text]] as const) { if (e.textContent !== t) e.textContent = t; e.hidden = !t; } next.hidden = !view; says.hidden = !warns && !text; },
    /** What a step of a lesson uses is lit; `view`: looking from elsewhere too. */
    light(uses: (signal: string, option?: string) => boolean, view: boolean) { for (const { all, at } of [...levers, ...plains]) { at.classList.toggle("dr-lit", all.some((c) => uses(c.signal))); for (const e of at.querySelectorAll<HTMLElement>("[data-signal]")) e.classList.toggle("dr-lit", uses(e.dataset.signal!)); } for (const b of marks) b.classList.toggle("dr-lit", uses(b.dataset.set!, alone.includes(b) ? undefined : b.dataset.to)); cam.classList.toggle("dr-lit", view); },
    /** The run goes on, or waits; another has begun. */
    begun(on: boolean) { if (on) hud.classList.add("dr-begun"); hud.classList.toggle("dr-waits", !on); if (on ? !asked : root.dataset.hand === "pad" && !asked) open(!on, false); },
    begin() { input.begin(); for (const l of levers) l.free(); hud.classList.add("dr-waits"); hud.classList.remove("dr-begun"); open(!simple, false); },
    stop() { laid.disconnect(); input.dispose(); hud.remove(); style.remove(); },
  };
}
