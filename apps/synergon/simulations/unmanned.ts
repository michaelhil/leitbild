// What machines without a driver on board have in common, in the air and on the ground: who has the machine now and why, what it does by itself when link, battery or
// position go, the way it came, what its camera looks at, its pictures, its loads, and what is told of all that. It knows no machine and no way of moving: a simulation
// (flight, ground) asks it what is to be done, and moves. SI units and radians; x east, y north, z up, yaw 0 to the east.
import { STANDS, type Control, type Need, type Note, type Place, type Reading, type Setting, type Settings, type World } from "../shared/simulation.ts";
import { LOADS, solid, type Solid, type Where } from "./practice-place.ts";

export type Point = readonly [number, number, number];
/** What it does by itself in trouble, one word each, as its sheet of facts has it. */ export type Word = "hold" | "home" | "own-track" | "circle" | "land" | "warn" | "stop" | "glide" | "fall" | "none";
/** Who has it, or what it does by itself: where `flying` stands. */
export type State = "hand" | "rise" | "point" | "ground" | "down" | Exclude<Word, "warn" | "none">;
/** What is said of a machine beside its numbers: names and words, nothing else. */
export interface Row {
  /** What its energy is called. */ store: string; when: Readonly<Record<"link" | "low" | "critical" | "position" | "fence", Word>>;
  /** Without the link it flies circles for a while before it does the word. */ circles?: true;
  /** The joints its camera turns by, where it does, and whether it can draw near. */ camera: { pan?: string; tilt?: string; zooms?: true };
  /** Weights it always carries, and what can be put on it, each the name of a fact. `size`: the one that says how large it is. `heavy`: there to be refused, so no key leads to it. */
  fitted?: readonly string[]; loads: readonly { id: string; label: string; fact: string; own?: true; size?: string; heavy?: true }[];
}
export const need = (fact: string, unit: string, least: number, most: number, more: Pick<Need, "own" | "as"> = {}): Need => ({ fact, unit, least, most, ...more }), OWN = { own: true } as const, LIST = { as: "list" } as const; /** What every such simulation needs: of the machine, and (`OWN`) from its own component.toml. */
export const needsOf = (r: Row): Record<string, Need> => ({
  mass: need("mass", "kg", .1, 1e5), gross: need("gross-mass", "kg", .1, 1e5), low: need("battery-low", "%", 0, 100), critical: need("battery-critical", "%", 0, 100), wait: need("link-wait", "s", 0, 600), ...(r.circles ? { circling: need("link-circle-time", "s", 0, 3600) } : {}),
  view: need("view-widest", "rad", .01, 3), zoom: need("zoom", "1", 1, 200), tilts: need("camera-tilt", "rad", -3.2, 3.2, LIST), ...(r.camera.pan ? { pans: need("camera-pan", "rad", -7, 7, LIST) } : {}),
  ...Object.fromEntries([...(r.fitted ?? []).map((f) => ["fitted:" + f, need(f, "kg", 0, 1e5)]), ...r.loads.map((l) => ["load:" + l.id, need(l.fact, "kg", 0, 1e5, l.own ? OWN : {})]), ...r.loads.flatMap((l) => l.size ? [["size:" + l.id, need(l.size, "m", .01, 10, LIST)]] : [])]),
  swing: need("camera-turn", "rpm", .1, 100, OWN), zooming: need("zoom-time", "s", .1, 60, OWN), density: need("load-density", "kg/m3", 10, 1e4, OWN), reach: need("load-reach", "m", 1, 100, OWN),
});
/** The same as numbers, with whatever else the simulation needs. */
export interface Common { mass: number; gross: number; low: number; critical: number; wait: number; circling?: number; view: number; zoom: number; tilts: readonly number[]; pans?: readonly number[]; swing: number; zooming: number; density: number; reach: number; readonly [more: string]: number | readonly number[] | undefined }
const LABELS: Record<State, string> = { hand: "By hand", hold: "Holds", circle: "Circles", home: "Goes home", "own-track": "Back along its own track", rise: "Takes off", land: "Lands", point: "On its way to a point", stop: "Stopped for good", glide: "Glides", fall: "Falls", ground: "On the ground", down: "Down" };
/** The same in one word. */ const SHORT: Record<State, string> = { hand: "Hands", hold: "Hold", circle: "Circle", home: "Home", "own-track": "Back", rise: "Up", land: "Land", point: "Goes", stop: "Stopped", glide: "Glides", fall: "Falls", ground: "Stands", down: "Down" };
/** What a person may ask for, and by what; every other state comes by itself. */
const KEYS: Partial<Record<State, readonly string[]>> = { hand: [], hold: ["Space", "Digit3", "button1"], circle: ["KeyO", "button0"], home: ["KeyH", "Digit4", "button3"], "own-track": ["KeyH", "Digit4", "button3"], rise: ["KeyK", "Digit1", "button12"], land: ["KeyL", "Digit2", "button13"] };
const onOff = (id: string, label: string, by: readonly string[], on = "On", short = label): Setting => ({ id, label, short, options: [{ id: "off", label: "Off", by }, { id: "on", label: on, by }] });
/** The switches they share: who has it, what it carries, its camera, and what goes wrong. */
export const switches = (r: Row, who: string, states: readonly State[], says: Partial<Record<State, string>> = {}): Setting[] => [
  { id: "flying", label: who, options: states.map((id) => ({ id, label: says[id] ?? LABELS[id], short: SHORT[id], ...(KEYS[id]?.length ? { by: KEYS[id] } : {}) })) },
  ...(r.loads.length ? [{ id: "load", label: "Load", options: [{ id: "none", label: "None", by: ["KeyJ"] }, ...r.loads.map(({ id, label, heavy }) => ({ id, label, short: id[0]!.toUpperCase() + id.slice(1), ...(heavy ? {} : { by: ["KeyJ"] }) }))] }] : []),
  ...(r.camera.tilt ? [onOff("lock", "Keep looking there", ["KeyV", "button11"], "On", "Look there")] : []), onOff("picture", "Take a picture", ["KeyP", "button2"], "Now", "Picture"),
  { id: "link", label: "Radio link", short: "Link", options: [{ id: "on", label: "There" }, { id: "lost", label: "Lost" }] }, ...(r.when.position === "none" ? [] : [{ id: "position", label: "Its position", short: "Position", options: [{ id: "known", label: "Known" }, { id: "lost", label: "Lost" }] }]),
];
/** The camera's levers; `more`: names that also turn it to the right and to the left, where nothing else needs them. */
export const cameraLevers = (r: Row, more: readonly [readonly string[], readonly string[]] = [[], []]): Control[] => [
  ...(r.camera.tilt ? [{ signal: "look-up", label: "Camera, down and up", ends: ["Down", "Up"], from: -1, by: [["KeyG", "button6"], ["KeyT", "button7"]] } as const] : []), ...(r.camera.pan ? [{ signal: "look-aside", label: "Camera, right and left", ends: ["Right", "Left"], from: -1, by: [["KeyN", ...more[0]], ["KeyB", ...more[1]]] } as const] : []),
  ...(r.camera.zooms ? [{ signal: "look-near", label: "Zoom", ends: ["Wide", "Near"], from: -1, by: [["KeyZ", "button4"], ["KeyX", "button5"]] } as const] : []),
];
/** The far end of `acts-in`, s: nothing is coming. And how far is looked, m: what is farther counts as nothing there, and reads as twice as far. */
export const NOTHING = 600, SEES = 2e4;
export const readingsOf = (r: Row): Reading[] => [
  { id: "acts-in", label: "Acts by itself in", short: "by itself in", unit: "s", from: 0, to: NOTHING, digits: 0, unseen: true }, { id: "distance", label: "To what the camera looks at", short: "Looks at", unit: "m", from: 0, to: 200, end: SEES, digits: 1 }, { id: "zoom", label: "Zoom, times", unit: "1", from: 1, to: 34, digits: 1, unseen: true },
  { id: "camera-tilt", label: "Camera up", unit: "deg", from: -90, to: 90, digits: 0, unseen: true, ...(r.camera.tilt ? { joint: r.camera.tilt } : {}) }, { id: "camera-pan", label: "Camera to the left", unit: "deg", from: -180, to: 180, digits: 0, unseen: true, ...(r.camera.pan ? { joint: r.camera.pan } : {}) },
];
/** What is kept of all this between two steps: numbers, words and short lists. */
export interface Self {
  steps: number; due: number; set: Settings; notes: Note[]; told: Record<string, number>; levers: Record<string, number>; /** Levers that were moved when somebody asked for something else: each counts for nothing until it has been at rest. */ waits: string[]; home: Point;
  /** The trouble it acts for; nothing: somebody's wish. */ by: string; /** Since when, s, each trouble is there; below nought: it is not. */ since: Record<Trouble, number>;
  /** The point it goes to or holds, and how fast it may go there, m/s. */ goal: Point | null; pace: number; /** The way it came, a point every so often, the latest last. */ track: Point[];
  /** Where each load stands that it does not carry. */ stands: Record<string, Point>; /** Where the camera looks, against the level and the nose; the point it is kept on. */ pan: number; tilt: number; zoom: number; lock: Point | null; pictures: number;
}
type Trouble = "link" | "low" | "critical" | "position"; const TROUBLES: readonly Trouble[] = ["position", "link", "low", "critical"];
export const self = (r: Row, set: Settings, home: Point, text: string): Self => ({ steps: 0, due: 0, set: { ...(r.loads.length ? { load: "none" } : {}), lock: "off", picture: "off", link: "on", position: r.when.position === "none" ? "lost" : "known", ...set }, notes: [{ t: 0, over: 0, text }], told: {}, levers: {}, waits: [], home, by: "", since: { link: -1, low: -1, critical: -1, position: -1 }, goal: null, pace: 0, track: [], stands: Object.fromEntries(r.loads.flatMap((l, i) => l.id === set.load ? [] : [[l.id, [LOADS.x, LOADS.y + 1.2 * i, 0]]])), pan: 0, tilt: 0, zoom: 1, lock: null, pictures: 0 });
/** What it asks of the machine it is for, each as it is now. */
export interface Body {
  place(): Place; /** Where its camera is. */ eye(): Point; /** How far its sides are from its middle, m. */ wide: number; /** Per cent of its energy left, and seconds until only so much is. */ left(): number; lasts(share: number): number;
  /** Why it cannot do this now, in a word or two. */ no(to: State): string | undefined; /** Why nobody can load it now, and why a switch of its own cannot stand there. */ busy(load?: string): string | undefined; bars?(id: string, option: string): string | undefined;
}
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
/** What the world does to it, and nobody refuses; states that need to know where it is; those that a lost link or a low battery leaves as they are; those that end a flight. */
const WORLD = ["link", "position", "wind", "ground"], PLACED: readonly State[] = ["home", "own-track", "point"], ENDS: readonly State[] = ["land", "stop", "glide", "fall", "ground", "down"], GOING: readonly State[] = ["home", "own-track", ...ENDS];
const DOES: Record<Word, string> = { hold: "stays there", home: "goes home", "own-track": "goes back the way it came", circle: "circles", land: "lands where it is", stop: "stops for good", glide: "glides", fall: "falls", warn: "does nothing by itself", none: "does nothing by itself" };
/** The first box a line of sight meets, or the ground: how far, and what. Nothing within `most`. */
export function sight(from: Point, way: Point, where: Pick<Where, "high">, solids: readonly Solid[], most: number): { far: number; is: string } | undefined {
  let far = most, is = ""; for (const b of solids) {
    const c = Math.cos(b.yaw), q = Math.sin(b.yaw), dx = from[0] - b.x, dy = from[1] - b.y, at = [dx * c + dy * q, dy * c - dx * q, from[2] - (b.lo + b.hi) / 2], to = [way[0] * c + way[1] * q, way[1] * c - way[0] * q, way[2]], half = [b.a, b.b, (b.hi - b.lo) / 2]; let a = 0, z = far;
    for (let i = 0; i < 3; i++) { const u = to[i]! || 1e-12, p = (-half[i]! - at[i]!) / u, o = (half[i]! - at[i]!) / u; a = Math.max(a, Math.min(p, o)); z = Math.min(z, Math.max(p, o)); } if (a < z) { far = a; is = b.is; }
  }
  // over the ground in strides: as long as the gap allows on slopes up to some 55 degrees, and never shorter than a two-hundredth of the way; then halved back to where it went in
  const gap = (t: number) => from[2] + way[2] * t - where.high(from[0] + way[0] * t, from[1] + way[1] * t); for (let t = 0, last = 0; t < far;) { last = t; t = Math.min(far, t + Math.max(.05, t / 200, gap(t) / 2.5)); if (gap(t) < 0) { for (let i = 0; i < 20; i++) { const m = (last + t) / 2; if (gap(m) < 0) t = m; else last = m; } return { far: t, is: "ground" }; } }
  return is ? { far, is } : undefined;
}
/** The mind of one machine: it goes on from its record, and from nothing else. `pace`: how far apart the points of its own track are, m. */
export function mind(v: Common, r: Row, s: Self, where: Where, table: { settings: readonly Setting[]; controls: readonly Control[] }, step: number, pace: number, body: Body) {
  const now = () => Math.round(s.steps * step * 100) / 100, state = () => s.set.flying as State, lost = () => s.set.link === "lost", knows = () => r.when.position !== "none" && s.set.position !== "lost";
  const happened = (text: string, grave?: 1 | 2) => { s.notes.push({ t: now(), text, ...(grave ? { grave } : {}), over: now() }); };
  /** Said of a trouble: told when it comes, over when it is gone, and the same one still when it is back before anybody can have thought it gone. */
  const tell = (id: string, so: boolean, text: string, grave: 1 | 2 = 1) => { const n = s.notes[s.told[id] ?? -1], t = now(); if (!so) { if (n && n.over === undefined) n.over = t; } else if (n && n.text === text && (n.over === undefined || t - n.over < STANDS)) delete n.over; else { if (n && n.over === undefined) n.over = t; s.told[id] = s.notes.length; s.notes.push({ t, text, grave }); } };
  /** A lever as it reaches the machine. */ const hand = (signal: string) => lost() || s.waits.includes(signal) ? 0 : s.levers[signal] ?? 0, /** Those that steer it, and are not at rest. */ off = () => Object.keys(s.levers).filter((k) => !k.startsWith("look-") && Math.abs(s.levers[k]!) > .1), moved = () => off().some(hand);
  const turn = (to: State, by = "") => { s.set = { ...s.set, flying: to }; s.by = by; s.goal = null; };
  const refuses = (to: State) => PLACED.includes(to) && !knows() ? "it does not know where it is" : body.no(to), acts = (w: Word) => w !== "warn" && w !== "none", /* what falls does so when nothing is left, not before */ last: Word = r.when.critical === "fall" ? "warn" : r.when.critical;
  /** What comes nearest to the word: without a position there is no way home, so it lands; what cannot land circles. */ const best = (w: Word): State => { const to = w as State; return !refuses(to) ? to : !refuses("land") ? "land" : r.circles ? "circle" : "hold"; };
  /** What a link lost so long ago makes it do now, and in how many seconds the next thing. */
  const without = (ago: number): [State, number] => { const all = v.wait + (r.circles ? v.circling! : 0); return ago < v.wait ? ["hold", v.wait - ago] : ago < all ? ["circle", all - ago] : [best(r.when.link), NOTHING]; };
  const says: Record<Trouble, string> = { link: "", low: `${r.store} low: ${r.when.low === "home" ? "it goes home. Hold stops that." : acts(r.when.low) ? `it ${DOES[r.when.low]}.` : "time to turn back. It does not do so by itself."}`, critical: `${r.store} nearly empty: ${acts(last) ? `it ${DOES[last]}.` : r.when.critical === "fall" ? "end it now, or it falls." : "end it now. It does not do so by itself."}`, position: "Position lost: it no longer knows the way home." };
  /** Once a step, before it moves: what troubles there are, and what it does for them. The gravest comes last and wins. */
  function decide() {
    const t = now(), left = body.left(), is: Record<Trouble, boolean> = { link: lost(), low: left <= v.low, critical: left <= v.critical, position: r.when.position !== "none" && !knows() }, w = r.when; says.link = ENDS.slice(-2).includes(state()) ? s.notes[s.told.link ?? -1]?.text ?? "Link lost." : acts(w.link) ? `Link lost: it waits${r.circles && best(w.link) !== "circle" ? ", then circles" : ""}, then ${DOES[best(w.link) as Word]}.` : "Link lost.";
    for (const k of TROUBLES) {
      const fresh = is[k] && s.since[k] < 0; if (fresh) s.since[k] = t; else if (!is[k] && s.since[k] >= 0) { s.since[k] = -1; /* the picture is back: it waits for its pilot, but goes on home if that is what it was doing */ if (k === "link" && s.by === k && ["hold", "circle", "own-track"].includes(state())) turn("hold"); }
      tell(k, is[k], says[k], k === "critical" ? 2 : 1); const at = state(), on = at !== "ground" && at !== "down";
      if (k === "position") { if (fresh && PLACED.includes(at)) turn(best("hold"), k); } else if (k === "link") { if (is.link && on && acts(w.link) && (!GOING.includes(at))) { const to = without(t - s.since.link)[0]; if (to !== at) turn(to, k); } } else if (k === "low") { if (fresh && on && acts(w.low) && !GOING.includes(at)) turn(best(w.low), k); } else if (is.critical && acts(last) && !ENDS.includes(at)) turn(best(last), k);
    }
    const at = state(), takes = moved(); if (takes && (at === "hold" || at === "circle" || at === "point")) turn("hand"); tell("busy", takes && PLACED.includes(at) && at !== "point", "It goes home by itself. Hold gives it back to you.");
    if (w.link === "own-track" && knows() && at !== "own-track" && at !== "down") { const p = body.place(), l = s.track.at(-1); if (!l || Math.hypot(p.x - l[0], p.y - l[1], p.z - l[2]) > pace) { s.track.push([p.x, p.y, p.z]); if (s.track.length > 600) s.track.shift(); } }
  }
  /** The next point of the way it came. None where that began: there it stays as it is, for as long as the link is lost. */ const back = (): Point | undefined => { const p = body.place(); for (let l = s.track.at(-1); l; l = s.track.at(-1)) { if (Math.hypot(p.x - l[0], p.y - l[1], p.z - l[2]) > .7 * pace) return l; s.track.pop(); } return undefined; };
  /** Seconds until it does something by itself that nobody asked for. */
  const actsIn = () => { const at = state(); if (at === "ground" || at === "down") return NOTHING; const of = (w: Word, share: number, since: number) => acts(w) && since < 0 ? body.lasts(share) : NOTHING; return clamp(Math.min(lost() && acts(r.when.link) && !GOING.includes(at) ? without(s.since.link < 0 ? 0 : now() - s.since.link)[1] : NOTHING, GOING.includes(at) ? NOTHING : of(r.when.low, v.low, s.since.low), ENDS.includes(at) ? NOTHING : of(last, v.critical, s.since.critical)), 0, NOTHING); };
  // ---- loads
  const kg = (load = s.set.load) => load && load !== "none" ? v["load:" + load] as number : 0, weight = (load?: string) => v.mass + (r.fitted ?? []).reduce((a, f) => a + (v["fitted:" + f] as number), 0) + kg(load);
  /** How long, wide and high a load is: as stated (two numbers: a round one's length and diameter), or a cube by its weight. */ const bulk = (id: string): Point => { const a = v["size:" + id] as readonly number[] | undefined, c = Math.cbrt(kg(id) / v.density); return a ? [a[0]!, a[1]!, a[2] ?? a[1]!] : [c, c, c]; };
  /** The loads nobody carries, as things of the world. */ const things = (): World["things"] => Object.entries(s.stands).map(([id, [x, y]]) => { const size = bulk(id); return { id: "load-" + id, is: "load", at: { x, y, z: where.high(x, y), yaw: 0, pitch: 0, roll: 0 }, boxes: [{ at: [0, 0, size[2] / 2], size }] }; });
  /** All that can be run into or looked at. */ let all: readonly Solid[] = [...where.solids, ...things().flatMap(solid)]; const solids = () => all;
  function take(to: string) {
    const was = s.set.load!, p = body.place(), off = body.wide + .6 + (was === "none" ? 0 : bulk(was)[1]), { [to]: _, ...rest } = s.stands; s.stands = { ...rest, ...(was === "none" ? {} : { [was]: [p.x - Math.sin(p.yaw) * off, p.y + Math.cos(p.yaw) * off, 0] as Point }) }; s.set = { ...s.set, load: to }; all = [...where.solids, ...things().flatMap(solid)];
    happened(`${to === "none" ? "Load off" : "Load on, " + kg(to).toFixed(1) + " kg"}: it weighs ${weight().toFixed(1)} kg.`);
  }
  // ---- the camera: it takes the lean of the machine out again, as far as its joints go
  function camera() {
    const p = body.place(), [cp, sp, cr, sr, cy, sy] = [Math.cos(p.pitch), Math.sin(p.pitch), Math.cos(p.roll), Math.sin(p.roll), Math.cos(p.yaw), Math.sin(p.yaw)], u = [Math.cos(s.tilt) * Math.cos(s.pan), Math.cos(s.tilt) * Math.sin(s.pan), Math.sin(s.tilt)] as const;
    const x = u[0] * cp - u[2] * sp, h = u[0] * sp + u[2] * cp, y = u[1] * cr + h * sr, z = h * cr - u[1] * sr, TURN = 2 * Math.PI, aside = Math.atan2(y, x), near = aside + TURN * Math.round((s.pan - aside) / TURN), [pl, ph] = v.pans ?? [0, 0];
    const pan = clamp(near > ph! && ph! - pl! >= TURN ? near - TURN : near < pl! && ph! - pl! >= TURN ? near + TURN : near, pl!, ph!), tilt = clamp(v.pans ? Math.asin(clamp(z, -1, 1)) : Math.atan2(z, x), v.tilts[0]!, v.tilts.at(-1)!), a = Math.cos(tilt) * Math.cos(pan), b = Math.cos(tilt) * Math.sin(pan), c = Math.sin(tilt), k = b * sr + c * cr, l = b * cr - c * sr, m = a * cp + k * sp;
    return { pan, tilt, way: [m * cy - l * sy, m * sy + l * cy, k * cp - a * sp] as Point };
  }
  const looks = () => { const way = camera().way, eye = body.eye(), to = sight(eye, way, where, all, SEES); return to && { ...to, at: [eye[0] + way[0] * to.far, eye[1] + way[1] * to.far, eye[2] + way[2] * to.far] as Point }; };
  /** Moves it by its levers, or keeps it on its point; slower the nearer it has drawn. */
  function look() {
    const up = hand("look-up"), aside = hand("look-aside"), by = v.swing * Math.PI / 30 * step / s.zoom, p = body.place(), [pl, ph] = v.pans ?? [0, 0]; s.zoom = clamp(s.zoom * v.zoom ** (hand("look-near") * step / v.zooming), 1, v.zoom); if (s.lock && Math.abs(up) + Math.abs(aside) > .1) { s.lock = null; s.set = { ...s.set, lock: "off" }; }
    if (s.lock) { const e = body.eye(), [x, y, z] = [s.lock[0] - e[0], s.lock[1] - e[1], s.lock[2] - e[2]], a = Math.atan2(y, x) - p.yaw; s.tilt = Math.atan2(z, Math.hypot(x, y)); if (v.pans) s.pan = a + 2 * Math.PI * Math.round((s.pan - a) / (2 * Math.PI)); } else { s.tilt = clamp(s.tilt + up * by, Math.max(-Math.PI / 2, v.tilts[0]!), Math.min(Math.PI / 2, v.tilts.at(-1)!)); s.pan += aside * by; }
    /* what turns exactly once round has no end */ if (ph! - pl! > 6.28 && ph! - pl! < 6.29) s.pan -= 2 * Math.PI * Math.round(s.pan / (2 * Math.PI)); else s.pan = clamp(s.pan, pl!, ph!);
  }
  function picture() {
    const to = looks(), p = body.place(), at = knows() ? `${p.x.toFixed(0)} m east, ${p.y.toFixed(0)} north, ${(p.z - s.home[2]).toFixed(0)} up` : "place unknown", wide = to && 2 * to.far * Math.tan(v.view / 2) / s.zoom;
    s.pictures++; happened(`Picture ${s.pictures}: ${to ? `${to.is}, ${to.far.toFixed(1)} m away, ${wide!.toFixed(1)} m of it across` : "nothing there"}; zoom ${s.zoom.toFixed(1)}; from ${at}.`);
  }
  // ---- what a person asks for
  function cannot(id: string, option: string): string | undefined {
    const at = state(); if (WORLD.includes(id) || !table.settings.some((x) => x.id === id && x.options.some((o) => o.id === option)) || s.set[id] === option) return undefined; if (at === "down") return "it is down"; if (lost()) return "the link is lost";
    if (id === "flying") return !KEYS[option as State] ? "only by itself" : s.since.critical >= 0 && acts(last) ? `${r.store.toLowerCase()} nearly empty` : refuses(option as State);
    if (id === "lock" && option === "on") return looks() ? undefined : "nothing there"; if (id !== "load") return body.bars?.(id, option);
    const p = body.place(), l = s.stands[option]; return body.busy(option) ?? (weight(option) > v.gross + 1e-6 ? "too heavy" : l && Math.hypot(p.x - l[0], p.y - l[1]) > v.reach + body.wide ? "too far away" : undefined);
  }
  /** What cannot be is left, and why is told. What is neither shared nor refused only stands where it was put. */
  function set(change: Settings) {
    for (const [id, to] of Object.entries(change)) {
      const why = cannot(id, to); if (why) { const text = `${table.settings.find((x) => x.id === id)!.label}: ${why}.`, last = s.notes.at(-1)!; if (last.text !== text || now() - last.t >= STANDS) happened(text, 1); continue; } if (s.set[id] === to || !(id in s.set)) continue;
      if (id === "flying") { turn(to as State); /* what was asked for stands until a lever is moved anew */ s.waits = to === "hand" ? [] : off(); } else if (id === "load") take(to); else if (id === "picture") picture(); else { if (id === "lock") s.lock = to === "on" ? looks()!.at : null; s.set = { ...s.set, [id]: to }; }
    }
  }
  const steer = (levers: Readonly<Record<string, number>>) => { s.levers = Object.fromEntries(table.controls.map((c) => [c.signal, clamp(Number.isFinite(levers[c.signal]) ? levers[c.signal]! : 0, c.from, 1)])); s.waits = off().filter((k) => s.waits.includes(k)); };
  /** The shared readings, and the levers as the machine has them. */ const read = () => { const c = camera(), DEG = 180 / Math.PI; return { "acts-in": actsIn(), distance: looks()?.far ?? 2 * SEES, zoom: s.zoom, "camera-tilt": c.tilt * DEG, "camera-pan": c.pan * DEG, ...Object.fromEntries(table.controls.map((l) => [l.signal, hand(l.signal)])) }; };
  return { now, state, knows, lost, happened, tell, hand, moved, turn, decide, back, weight, kg, bulk, things, solids, look, camera, cannot, set, steer, read };
}
