// What runs on a told line (./course.ts), and what stands beside it: bodies that somebody else moves, the lamps on their masts, the barriers across a road. The page round this one
// says a few times a second which pieces of track each body's way leads over, how far along them its front is, how fast it goes and how much faster it gets; in between it runs on here by that,
// at most `ON` long, and what the next word corrects it takes up gently. `Aboard` is the way of being in one: its foremost cab, or behind it.
import * as THREE from "three"; import type { Chase, Seen } from "./chase.ts"; import { Consist, type Car as Laid } from "./consist.ts"; import { LineSound, type Heard } from "./line-sound.ts"; import { Signs } from "./signs.ts"; import { Waiting, type Door } from "./waiting.ts"; import type { FolkFiles } from "./folk.ts"; import type { Colour, Course, CourseWord, Mast, Spot as Place, Stretch } from "./course.ts"; import { keyedLevers } from "../../packages/bar/levers.ts"; import { LOOK, LOOKS } from "./ride.ts"; import type { Desk } from "./desk-screen.ts"; import { standIn } from "./stand-in.ts"; import type { Control, Reading } from "../../shared/simulation.ts"; import { RAIL } from "./course.ts"; import { Faces, Trackway } from "./trackway.ts"; import { crown, halfOf, MOUTH } from "./tunnel.ts"; import type { Hands, Look, Spot, Way } from "./visit.ts"; import type { World } from "./world.ts";

/** ms a body runs on without a word; then it stands, and the picture says so. */ export const ON = 1500;
/** 1/s: how fast what the last word corrects is taken up; m: more than that is a jump. */ const EASE = 3, JUMP = 40;
/** ms until a model that did not come is asked for again. */ const RETRY = 15_000;
/** m from the eye: masts and barriers are drawn, a moving body has the sun's shadows drawn anew. */ const BESIDE = 1600, SHADOW = 200; /** m from the middle of a track where a floor lies whose people get on there. */ const STEP = 2.4;
/** m from which on another train is not heard. */ const FAR = 500;
/** m: land lower than this over the rail, over a car's middle or so far to its side, does not hide the car: as high as a track's tunnel is. */ const ROOF = crown(halfOf("rail")) + .3, SIDE = 1.8;
/** Dots: a lamp that burns is never drawn smaller, so that red is told from green as far off as an eye would. */ export const DOTS = 3.2;
type Piece = readonly [track: string, from: number, to: number];
export interface Body { id: string; way: Piece[]; /** m along the way to its front; m it has run in all. */ front: number; run: number; speed: number; gain: number; /** What pulls (to 1) or brakes it (to -1) now, whoever asked for it. */ pull?: number; long: number; /** The component of the library that is drawn for it; a plain stand-in without one. */ model?: string; /** Its doors are open. */ open?: true }
export interface Sight { /** ms of the teller's clock, and how fast that runs: 0 while nothing moves. */ when: number; rate: number; bodies: Body[]; lit: Record<string, string>; shut: string[]; seat: string; /** The body somebody is in is heard. */ sound: boolean }
const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
/** What a message says of them, or nothing if it is not in this form or names a track the line has not. */
export function sightIn(data: unknown, course: Course): Sight | undefined {
  const d = data as { type?: unknown; eye?: { from?: unknown; body?: unknown; sound?: unknown }; when?: unknown; rate?: unknown; bodies?: unknown; lit?: unknown; shut?: unknown } | null; if (!d || typeof d !== "object" || d.type !== "set" || d.eye?.from !== "body" || typeof d.eye.body !== "string" || !num(d.when) || !num(d.rate) || d.rate < 0 || !Array.isArray(d.bodies) || d.bodies.length > 200 || !d.lit || typeof d.lit !== "object" || !Array.isArray(d.shut)) return undefined;
  const good = (b: Partial<Body>) => b && typeof b.id === "string" && [b.front, b.run, b.speed, b.gain, b.long].every(num) && b.speed! >= 0 && b.long! > 5 && b.long! < 1000 && (b.open === undefined || b.open === true) && (b.pull === undefined || num(b.pull) && Math.abs(b.pull) <= 1) && (b.model === undefined || typeof b.model === "string" && /^[a-z0-9-]{1,60}$/.test(b.model)) && Array.isArray(b.way) && b.way.length > 0 && b.way.length < 100 && b.way.every((p) => Array.isArray(p) && course.tracks.has(p[0]) && num(p[1]) && num(p[2]) && p[1] !== p[2]);
  return { when: d.when, rate: d.rate, bodies: d.bodies.filter(good) as Body[], lit: d.lit as Record<string, string>, shut: d.shut as string[], seat: d.eye.body, sound: d.eye.sound === true };
}
/** What a person who is in a body moves it by: a handle that stays where it is put, from -1 to 1, what it says there, and what else has a key. The teller moves the handle: here it is only asked for. */
export interface Handle { at: number; says: string; /** What its places mean, written with where it stands. */ means?: string; keys: { id: string; label: string; key: string; /** Heard here for as long as it is held. */ sounds?: "horn" }[]; /** Its own levers and the look, where it is no handle that is moved step by step: then those are in the bar, and `feels` is told how far each is moved. */ levers?: readonly Control[] }
/** Keys that are taken: the handle's, and those every bar has. */ const TAKEN = ["KeyW", "KeyS", "KeyA", "KeyD", "KeyC", "KeyM"];
/** The handle a message gives into the person's hands, or nothing: then they only ride. */
export function handleIn(data: unknown): Handle | undefined {
  const h = (data as { eye?: { hand?: unknown } }).eye?.hand as Partial<Handle> | undefined; if (!h || typeof h !== "object" || !num(h.at) || typeof h.says !== "string" || !Array.isArray(h.keys)) return undefined;
  return { at: Math.max(-1, Math.min(1, h.at)), says: h.says.slice(0, 40), keys: h.keys.filter((k) => k && typeof k.id === "string" && typeof k.label === "string" && typeof k.key === "string" && /^(Key[A-Z]|Space|Backspace)$/.test(k.key) && !TAKEN.includes(k.key)).slice(0, 5).map(({ id, label, key, sounds }) => ({ id, label: label.slice(0, 24), key, ...(sounds === "horn" ? { sounds } : {}) })) };
}
/** Where a place `m` metres along a body's way is, and which way the body goes there. */
export function along(course: Course, way: readonly Piece[], m: number): Place { let k = 0; while (k < way.length - 1 && m > Math.abs(way[k]![2] - way[k]![1])) { m -= Math.abs(way[k]![2] - way[k]![1]); k++; } const [track, from, to] = way[k]!, s = Math.sign(to - from), p = course.spot(track, from + s * m); return s > 0 ? p : { ...p, de: -p.de, dn: -p.dn, climb: -p.climb }; }
/** Where a way leads over gaps in the rails, m along it. */
export const gapsAlong = (course: Course, way: readonly Piece[]): number[] => { let run = 0; return way.flatMap(([track, from, to]) => { const start = run; run += Math.abs(to - from); return course.gaps(track).filter((m) => m >= Math.min(from, to) && m < Math.max(from, to)).map((m) => start + Math.abs(m - from)); }); };
/** Whether a place on the line lies in a tunnel and more than MOUTH metres from where one looks into it: on, and back, it is a tunnel there too. The picture of a tunnel begins there to be another from outside than from inside (./tunnel.ts). */
export const deep = (course: Course, { e, n, de, dn }: Pick<Place, "e" | "n" | "de" | "dn">): boolean => { const l = Math.hypot(de, dn) || 1; return [0, MOUTH, -MOUTH].every((m) => { const q = course.near(e + de / l * m, n + dn / l * m, 5); return !!q && course.carried(q.track.id, q.m)?.[3] === "tunnel"; }); };
/** How far a body has come by `ms` after a word, m, and how fast it goes then: it does not run backwards when it brakes to a stand. */
export function onward({ run, speed, gain }: Pick<Body, "run" | "speed" | "gain">, ms: number) { let t = Math.max(0, Math.min(ON, ms)) / 1000; if (gain < 0) t = Math.min(t, speed / -gain); return { run: run + speed * t + gain * t * t / 2, speed: Math.max(0, speed + gain * t) }; }
/** The teller's clock as it is read here: the quickest of the last words says how far it is from ours. */
export class Teller {
  private readonly late: number[] = []; private last?: { when: number; rate: number };
  hear(when: number, rate: number, now: number) { if (!this.last || this.last.rate !== rate || when < this.last.when) this.late.length = 0; this.last = { when, rate }; this.late.push(now * rate - when); if (this.late.length > 40) this.late.shift(); }
  /** ms of the teller's clock since the last word. */
  since(now: number) { return !this.last || !this.last.rate ? 0 : Math.max(0, now * this.last.rate - Math.min(...this.late) - this.last.when); }
}
/** One car: where its two bogies stand is where it stands. The stand-in's first one shows its desk to who sits in it, and its shell to all others. */
interface Car extends Laid { shell?: THREE.Object3D; cab?: THREE.Object3D }
interface Run { told: Body; /** On which side its doors open: that of the floor it stands at. */ side?: "left" | "right"; /** They have been told to shut. */ shuts?: true; run?: number; /** m it had run when it was last heard. */ heard?: number; speed: number; cars: Car[]; /** Of the first car: its length, m, and the driver's eye in its frame. */ long: number; eye: [number, number, number]; /** The library's train, once it is there. */ consist?: Consist; /** When it was last asked for, ms; never again once it does not fit. */ asked?: number }
const LAMP: Record<Colour, number> = { red: 0xff2a18, yellow: 0xffb300, green: 0x18f08c }, DARK = 0x15181b, POST: [number, number, number] = [.45, .47, .48], BLACK: [number, number, number] = [.018, .019, .021];
interface Lamps { mast: Mast; e: number; n: number; root: THREE.Group; discs: { on: THREE.Mesh; colour: Colour }[] }
interface Barrier { id: string; track: string; e: number; n: number; shutsS: number; root?: THREE.Group; arms: THREE.Object3D[]; lamps: THREE.Mesh[]; /** 0 down, 1 up; s it has been asked to shut. */ up: number; asked: number }

export class Bodies {
  seat?: string; readonly trackway: Trackway; private readonly signs: Signs; private readonly waiting: Waiting; private readonly all = new Map<string, Run>(); private readonly teller = new Teller(); private sight?: Sight; private lamps: Lamps[] = []; private gates: Barrier[] = []; private readonly disc = new THREE.CircleGeometry(.1, 20).rotateY(-Math.PI / 2); private readonly paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6 }); private readonly lit = Object.fromEntries((["red", "yellow", "green"] as const).map((c) => [c, new THREE.MeshBasicMaterial({ color: LAMP[c], toneMapped: false, fog: false })])) as Record<Colour, THREE.MeshBasicMaterial>; private joined = false; /** Models of which it was said already that they are not drawn. */ private readonly missed = new Set<string>();
  /** `people`: where the figures of those who wait lie; without them nobody waits. */
  constructor(readonly course: Course, people?: FolkFiles) { this.trackway = new Trackway(course); this.signs = new Signs(course, BESIDE); this.waiting = new Waiting(course, people); this.put(course.word); }
  /** The masts and barriers of a part of the line stand. */
  private put({ masts, gates }: Pick<Stretch, "masts" | "gates">) { const { course } = this; this.lamps.push(...masts.map((mast) => this.mast(mast, this.disc))); this.gates.push(...gates.map((g) => { const s = course.spot(g.track, g.m); return { id: g.id, track: g.track, e: s.e, n: s.n, shutsS: g.shutsS, arms: [], lamps: [], up: 1, asked: 0 }; })); }
  /** One more stretch of the line, as it is told a stretch at a time: its tracks, floors, boards, masts and barriers are there from now. */
  take(more: CourseWord) { const came = this.course.take(more); this.trackway.take(came); this.signs.take(came.signs); this.waiting.take(came.floors); this.put(came); }
  /** Tracks that lie far behind go, with all that stands on them. A track that a body in sight still runs over stays. */
  drop(tracks: readonly string[]) {
    const held = new Set((this.sight?.bodies ?? []).flatMap(({ way }) => way.map(([track]) => track))), went = this.course.drop(tracks.filter((id) => !held.has(id))), is = new Set(went.tracks), free = (o: THREE.Object3D | undefined) => o?.removeFromParent();
    this.trackway.drop(went); this.signs.drop(went.tracks); this.waiting.drop(went.floors);
    this.lamps = this.lamps.filter((l) => { if (!is.has(l.mast.track)) return true; free(l.root); return false; }); this.gates = this.gates.filter((g) => { if (!is.has(g.track)) return true; free(g.root); return false; });
  }
  /** What there is now: a body no longer named is gone. */
  hear(s: Sight, now = performance.now()) {
    this.teller.hear(s.when, s.rate, now); if (!this.sight) for (const g of this.gates) if (s.shut.includes(g.id)) { g.up = 0; g.asked = 1e3; } this.sight = s; this.seat = s.seat; const named = new Set(s.bodies.map((b) => b.id)); for (const [id, r] of this.all) if (!named.has(id)) { for (const c of r.cars) c.root.removeFromParent(); this.all.delete(id); this.waiting.shut(id); }
    for (const b of s.bodies) { const had = this.all.get(b.id); if (had) had.told = b; else { const n = Math.max(1, Math.round(b.long / 21)), pitch = b.long / n; const run: Run = { told: b, speed: 0, long: pitch, eye: [pitch / 2 - 2.1, 0, 2.75], cars: Array.from({ length: n }, (_, k) => ({ fore: (k + .14) * pitch, aft: (k + .86) * pitch, ...standIn(pitch, k === 0 ? "front" : k === n - 1 ? "rear" : "between") })) }; this.all.set(b.id, run); } const r = this.all.get(b.id)!; if (b.model && !r.consist && now - (r.asked ?? -Infinity) > RETRY) { r.asked = now; void this.drawn(r, b.model); } }
  }
  /** The library's train takes the place of the stand-in as soon as it is here. One that does not come is asked for again; one of another length would lie where the teller has no train, so the stand-in stays. */
  private async drawn(run: Run, model: string) {
    const c = await Consist.of(model).catch((e: unknown) => { console.warn(e); return undefined; }), long = run.told.long, short = !c ? "is not in the library, or no train" : Math.abs(c.length - long) > 1 ? `is ${c.length.toFixed(1)} m long, the body ${long.toFixed(1)} m` : undefined;
    if (short) { if (c) run.asked = Infinity; if (!this.missed.has(model)) { this.missed.add(model); console.warn(`${model} ${short}: a plain train is drawn instead`); } return; }
    if (!c || this.all.get(run.told.id) !== run) return; for (const { root } of run.cars) root.removeFromParent(); run.consist = c; run.cars = [...c.cars]; run.eye = c.eye; run.long = c.cars[0]!.fore + c.cars[0]!.aft;
  }
  of(id: string | undefined) { return id === undefined ? undefined : this.all.get(id); }
  /** The body somebody is in: how fast it goes, m/s; ms since the last word when that is too long ago. */
  get speed() { return this.of(this.seat)?.speed ?? 0; } get silent() { const s = this.teller.since(performance.now()); return s > ON ? s : 0; } get stands() { return this.sight?.rate === 0; } get sound() { return this.sight?.sound === true; }
  /** Where the middle of its first car is, on the national grid. */
  spot(id: string): Place | undefined { const r = this.of(id); const car = r?.cars[0]; return r && car && this.place(r, (car.fore + car.aft) / 2); }
  /** Whether its first car lies deep in a tunnel, where nobody outside sees it. */
  deep(id: string) { const p = this.spot(id); return !!p && deep(this.course, p); }
  /** What of the line and of others is heard with a body, from a place of the scene. */
  hears(r: Run, inside: boolean, ear: { x: number; y: number; z: number }): Pick<Heard, "knocks" | "tunnel" | "other"> { const at = this.spot(r.told.id), other = this.other(r, ear); return { knocks: this.knocks(r, ear), tunnel: !!at && (inside ? this.inTunnel(at) : deep(this.course, at)), ...(other ? { other } : {}) }; }
  private inTunnel({ e, n }: Place) { const q = this.course.near(e, n, 5); return !!q && this.course.carried(q.track.id, q.m)?.[3] === "tunnel"; }
  /** The bogies of a body that ran over a gap in the rails since this was last asked: how far each is from who hears it, m. */
  private knocks(r: Run, { x, y, z }: { x: number; y: number; z: number }): number[] { const now = r.run ?? r.told.run, was = r.heard ?? now; r.heard = now; return now - was > JUMP ? [] : gapsAlong(this.course, r.told.way).flatMap((m) => { const at = r.told.run + m - r.told.front; return r.cars.flatMap(({ fore, aft, root: { position: p } }, k) => [fore, aft].filter((back, i) => was - back < at && now - back >= at && !(i === 0 && k && Math.abs(r.cars[k - 1]!.aft - back) < 1)).map(() => Math.hypot(p.x - x, p.y - y, p.z - z))); }); }
  /** The nearest other body: how fast it goes and how far its nearest car is from a place of the scene. */
  private other(than: Run, { x, y, z }: { x: number; y: number; z: number }) { let best: { speed: number; off: number } | undefined; for (const r of this.all.values()) if (r !== than) for (const { root: { position: p, visible } } of r.cars) { const off = Math.hypot(p.x - x, p.y - y, p.z - z); if (visible && off < FAR && (!best || off < best.off)) best = { speed: r.speed, off }; } return best; }
  private place(r: Run, back: number) { return along(this.course, r.told.way, r.told.front + (r.run === undefined ? 0 : r.run - r.told.run) - back); }
  /** One picture. */
  step(world: World, dt: number, inside: boolean) {
    const c = world.country, eye = world.camera.position, since = this.teller.since(performance.now()), below = c.inTube(eye); this.trackway.step(world, this.joined ? 2 : 30); this.joined = true; for (const l of this.lamps) if (!l.root.parent) world.scene.add(l.root);
    for (const [id, r] of this.all) {
      const want = onward(r.told, since), off = r.run === undefined ? 0 : want.run - r.run; r.speed = since > ON ? 0 : want.speed;
      if (r.run === undefined || Math.abs(off) > JUMP) r.run = want.run; else { const next = r.run + r.speed * dt, left = want.run - next; r.run = Math.max(r.run, next + left * Math.min(1, dt * EASE)); }
      for (const [k, car] of r.cars.entries()) { const a = this.place(r, car.fore), b = this.place(r, car.aft), [x, z] = c.into((a.e + b.e) / 2, (a.n + b.n) / 2), far = Math.hypot(x - eye.x, z - eye.z), g = car.root; if (!g.parent) { world.compile(g); world.scene.add(g); }
        g.visible = id === this.seat || c.height(x, z) !== undefined; g.position.set(x, (a.h + b.h) / 2 + RAIL, z); g.rotation.set(0, Math.atan2(a.n - b.n, a.e - b.e), Math.atan2(a.h - b.h, car.aft - car.fore), "YZX"); g.updateMatrixWorld(); if (car.cab) { const sat = inside && id === this.seat && k === 0; car.cab.visible = sat; car.shell!.visible = !sat; } if (g.visible && !below && deep(this.course, { e: (a.e + b.e) / 2, n: (a.n + b.n) / 2, de: a.e - b.e, dn: a.n - b.n }) && [0, SIDE, -SIDE].some((o) => { const h = c.height(x + Math.sin(g.rotation.y) * o, z + Math.cos(g.rotation.y) * o); return h !== undefined && h < g.position.y + ROOF; })) g.visible = false; if (far < SHADOW && r.speed > 0) world.moved = true; }
      if (r.consist) this.doors(id, r, r.consist, dt);
      r.consist?.step(dt, r.speed, (back) => { const p = this.place(r, back); return Math.atan2(p.dn, p.de); }, r.cars.map((c) => c.root.rotation.y));
    }
    // a lamp that burns is as large as it is, and never smaller than a few dots
    const dot = 2 * Math.tan(world.camera.fov * Math.PI / 360) / world.renderer.domElement.height, on = performance.now() % 1000 < 500; for (const l of this.lamps) { const [x, z] = c.into(l.e, l.n), far = Math.hypot(x - eye.x, z - eye.z); l.root.visible = far < BESIDE && c.height(x, z) !== undefined; if (!l.root.visible) continue; l.root.position.x = x; l.root.position.z = z; const says = this.sight?.lit[l.mast.id] ?? "", size = Math.max(1, DOTS * dot * far / .2); l.discs.forEach((d, k) => { d.on.visible = says[k] === "l" || says[k] === "b" && on; d.on.scale.setScalar(size); }); }
    this.signs.step(world); this.waiting.step(world, dt * (this.sight?.rate ?? 0)); for (const g of this.gates) this.gate(g, world, dt, on);
  }
  /** A body's doors, on the side where most of them lie at a floor, while it is told that they are open; and who gets on and off there. */
  private doors(id: string, r: Run, c: Consist, dt: number) {
    const told = r.told.open === true && r.speed === 0;
    if (told && !r.side) {
      const [left, right] = ([-1, 1] as const).map((s) => c.doors.flatMap((back): Door[] => { const p = this.place(r, back), q = this.course.near(p.e, p.n, 3); if (!q) return []; const t = this.course.spot(q.track.id, q.m), side = p.de * t.de + p.dn * t.dn < 0 ? -s as 1 | -1 : s, e = p.e + p.dn * s * STEP, n = p.n - p.de * s * STEP, floor = this.course.floor(e, n, .6); return floor ? [{ track: q.track.id, m: q.m, side, floor }] : []; })) as [Door[], Door[]], all = left.length > right.length ? left : right;
      if (all.length) { r.side = all === left ? "left" : "right"; this.waiting.open(id, all, c.opens); }
    }
    if (told) delete r.shuts; else if (r.side && !r.shuts) { r.shuts = true; this.waiting.shut(id); }
    for (const [k, side] of (["left", "right"] as const).entries()) { const to = told && r.side === side ? 1 : 0, was = c.open[k]!; c.open[k] = to > was ? Math.min(1, was + dt / c.opens) : Math.max(0, was - dt / c.opens); }
    if (!told && r.side && !c.open[0] && !c.open[1]) { delete r.side; delete r.shuts; }
  }
  /** A mast on the right of whoever reads it, its boards towards them. */
  private mast(mast: Mast, disc: THREE.BufferGeometry): Lamps {
    const s = this.course.spot(mast.track, mast.m), de = s.de * mast.faces, dn = s.dn * mast.faces, e = s.e + dn * 2.75, n = s.n - de * 2.75, root = new THREE.Group(), f = new Faces(), discs: Lamps["discs"] = [], out = new THREE.MeshBasicMaterial({ color: DARK }); let top = mast.boards.length > 1 || mast.boards[0]!.length > 2 ? 5.4 : 4.6; f.block([-.07, -1.5, -.07], [.07, top - .2, .07], POST);
    for (const board of mast.boards) { const high = board.length * .36 + .2; f.block([-.12, top - high, -.27], [-.06, top, .27], BLACK); board.forEach((colour, k) => { const y = top - .28 - k * .36; for (const lit of [false, true]) { const o = new THREE.Mesh(disc, lit ? this.lit[colour] : out); o.position.set(lit ? -.15 : -.13, y, 0); root.add(o); if (lit) { o.renderOrder = 2; discs.push({ on: o, colour }); } } f.block([-.3, y + .11, -.12], [-.12, y + .13, .12], BLACK); }); top -= high + .15; }
    const pole = new THREE.Mesh(f.shape(), this.paint); pole.castShadow = true; root.add(pole); root.position.y = s.h; root.rotation.y = Math.atan2(dn, de); return { mast, e, n, root, discs };
  }
  /** Half barriers, one for each side of the road, right of whoever drives up to the track; made once the road there is known. */
  private gate(g: Barrier, world: World, dt: number, on: boolean) {
    const c = world.country, [x, z] = c.into(g.e, g.n), eye = world.camera.position, seen = Math.hypot(x - eye.x, z - eye.z) < BESIDE && c.height(x, z) !== undefined; if (g.root) g.root.visible = seen; if (!seen) return;
    if (!g.root) { let dir: [number, number] | undefined, least = 9; for (const { line } of c.streets()) for (let k = 1; k < line.length; k++) { const [a, b] = [line[k - 1]!, line[k]!], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); if (!l) continue; const u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l / l)), d = Math.hypot(x - a[0] - dx * u, z - a[1] - dz * u); if (d < least) { least = d; dir = [dx / l, dz / l]; } }
      const t = this.course.word.gates.find((q) => q.id === g.id)!, s = this.course.spot(t.track, t.m); dir ??= [s.dn, s.de]; const slant = Math.max(.35, Math.abs(dir[0] * s.dn + dir[1] * s.de)), far = 4.2 / slant; g.root = new THREE.Group(); for (const way of [1, -1]) { const side = new THREE.Group(), fx = dir[0] * way, fz = dir[1] * way, post = new Faces(), arm = new Faces(), px = -fx * far - fz * 3.6, pz = -fz * far + fx * 3.6; side.position.set(px, (c.height(x + px, z + pz) ?? s.h), pz); side.rotation.y = Math.atan2(-fz, fx);
        post.block([-.15, -.5, -.15], [.15, 1.1, .15], POST); post.block([-.06, 1.1, -.06], [.06, 2.7, .06], POST); post.block([-.1, 2, -.35], [-.05, 2.5, .35], BLACK); for (let k = 0; k < 7; k++) arm.block([-.04, -.06, -.5 * (k + 1)], [.04, .06, -.5 * k], k % 2 ? [.7, .03, .02] : [.85, .7, .05]); const a = new THREE.Mesh(arm.shape(), this.paint), p = new THREE.Mesh(post.shape(), this.paint); a.position.set(-.2, 1, 0); a.castShadow = p.castShadow = true; for (const w of [-.18, .18]) { const l = new THREE.Mesh(new THREE.CircleGeometry(.09, 16).rotateY(-Math.PI / 2), this.lit.red); l.position.set(-.12, 2.25, w); side.add(l); g.lamps.push(l); } side.add(a, p); g.arms.push(a); g.root.add(side); } world.compile(g.root); world.scene.add(g.root); }
    g.root.position.set(x, 0, z); const shut = this.sight?.shut.includes(g.id) ?? false, live = this.sight?.rate ? dt : 0; g.asked = shut ? g.asked + live : 0; if (!shut) g.up = Math.min(1, g.up + live / 7); else if (g.asked > g.shutsS * .35) g.up = Math.max(0, g.up - live / (g.shutsS * .4)); g.arms.forEach((a) => { a.rotation.x = g.up * 1.45; }); g.lamps.forEach((l, k) => { l.visible = (shut || g.up < 1) && on === (k % 2 === 0); });
  }
}
/** s: a handle that is held goes on by itself after so long, a step every so often; it rests for so long where it stands in the middle, so that who eases off the power does not brake. */ const FIRST = .5, EACH = .22, REST = .8;
const HANDLE: Control = { signal: "handle", label: "Handle", ends: ["Brake", "Power"], from: -1, lever: "go", by: [[], []], simple: true, stick: "Handle" }, STANDS: Reading = { id: "handle", label: "Where the handle stands", short: "Now", unit: "", from: 0, to: 1, digits: 0, simple: true };
/** Being in one of the bodies: its foremost cab, or behind it. Who has its handle asks the teller to move it: a step for each press of W or S, and on for as long as one is held. */
export class Aboard implements Way {
  readonly title = "Ride the line"; readonly road = false; private hand?: Handle; private pushed = 0; private wait = 0; private rested = false; private readonly down = new Set<string>(); /** Told what a hand asks for: "up", "down", or one of the handle's keys by its id; `held`: a step that comes of a key held on, not of a press. */ asks: (does: string, held?: boolean) => void = () => {}; /** Told picture by picture how far the hand's own levers are moved. */ feels: (at: Hands["at"]) => void = () => {};
  get controls(): readonly Control[] { return this.hand?.levers ?? (this.hand ? keyedLevers([HANDLE, ...this.hand.keys.map((k): Control => ({ signal: `hand ${k.id}`, label: k.label, ends: ["Off", "On"], from: 0, by: [[], [k.key]], simple: true })), ...LOOKS]) : LOOK); }
  get readings() { return this.hand ? [this.hand.means ? { ...STANDS, label: `${STANDS.label}: ${this.hand.means}` } : STANDS] : []; } readonly widest = { handle: ["Emergency brake"] }; /** What stands on the screens before the driver. */ desk?: Desk; /** Where the handle stands, -1 to 1, for whoever only rides: with it in the hands, the handle says so itself. */ lever = 0; /** What the cab says in a sentence: it stands over the picture where the page has nothing of its own to say. */ said = ""; /** What the page says of the time and the line, where it knows that better than by the bodies alone (./session/hears.ts); "": nothing to say of them. */ word?: string; /** Of the page that is told it. */ bodies!: Bodies;
  private readonly heard = new LineSound();
  constructor(private readonly chase: Chase) { globalThis.addEventListener?.("keydown", (x) => { const e = x as KeyboardEvent; if (e.code === "KeyM" && !document.querySelector("dialog[open]") && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && this.lead) this.asks("sound"); }); }
  /** The handle is given into the person's hands, or taken; true: there are other levers now. */
  takes(hand: Handle | undefined) { const of = (h?: Handle) => JSON.stringify(h?.keys), other = of(hand) !== of(this.hand) || hand?.levers !== this.hand?.levers; this.hand = hand; if (other) { this.pushed = 0; this.down.clear(); } return other; }
  private feel(dt: number, at: Hands["at"]) {
    const v = at.handle ?? 0, way = Math.abs(v) > .3 ? Math.sign(v) : 0, push = (held = false) => this.asks(way > 0 ? "up" : "down", held); if (way !== this.pushed) { this.pushed = way; this.wait = FIRST; this.rested = this.hand!.at === 0; if (way) push(); } else if (way && (this.wait -= dt) <= 0) { if (this.hand!.at === 0 && !this.rested) { this.rested = true; this.wait = REST; } else { this.wait = EACH; push(true); } }
    for (const { id } of this.hand!.keys) { const on = (at[`hand ${id}`] ?? 0) > .5; if (on && !this.down.has(id)) { this.down.add(id); this.asks(id); } else if (!on) this.down.delete(id); }
  }
  private get lead() { return this.bodies?.of(this.bodies.seat); }
  /** What is heard: the teller says how hard it pulls or brakes, for a brake may go on that no hand asked for; else how fast it gets faster does. */
  private sounds(r: Run, world: World) { const g = r.told.gain, inside = this.inside; this.heard.hear(this.bodies.sound && !this.bodies.stands && !this.bodies.silent ? { speed: r.speed, pull: r.told.pull ?? (Math.abs(g) < .05 ? 0 : Math.max(-1, Math.min(1, g / .8))), inside, ...this.bodies.hears(r, inside, world.camera.position), horn: this.hand?.keys.some((k) => k.sounds === "horn" && this.down.has(k.id)) ?? false } : undefined, r.consist?.hums); }
  get inside() { return this.chase.eye().icon === "view-cab"; }
  get at(): Spot { const s = this.bodies.seat === undefined ? undefined : this.bodies.spot(this.bodies.seat); return s ? { east: s.e, north: s.n, turn: Math.atan2(s.de, s.dn) } : { east: 0, north: 0, turn: 0 }; }
  eye() { return this.chase.eye(); } view() { this.chase.view(); }
  private seen({ cars, long, eye }: Run): Seen { const v = new THREE.Vector3(), { root } = cars[0]!; return { length: long, mid: 0, eye, at: ([X, Y, Z]) => { v.set(X, Z, -Y).applyMatrix4(root.matrixWorld); return [v.x, v.y, v.z]; } }; }
  zoom(to?: number) { const l = this.lead; return l && this.chase.zoom(this.seen(l), to); }
  begin(world: World) { world.nearest = .2; }
  /** Somebody walks or flies on: no hand is on it any more. */ leave() { if (this.hand?.levers) this.feels({}); }
  step(world: World, dt: number, h: Hands): Look {
    if (this.hand?.levers) this.feels(dt ? h.at : {}); else if (this.hand && dt) this.feel(dt, h.at); const r = this.bodies.of(this.bodies.seat); if (!r) { const p = world.camera.position, d = world.camera.getWorldDirection(new THREE.Vector3()); return { eye: [p.x, p.y, p.z], aim: [p.x + d.x, p.y + d.y, p.z + d.z], fov: world.camera.fov, note: "The train is not on the line." }; }
    this.sounds(r, world); if (r.consist) { r.consist.handle = this.hand?.at ?? this.lever; r.consist.desk = this.desk; } const car = this.seen(r), teller = this.bodies.silent ? "No word from the scene. The picture stands still." : this.bodies.stands ? "The scene is paused." : "", note = (this.word ?? teller) || (!this.inside && this.bodies.deep(r.told.id) ? "The train is in a tunnel." : this.said); return { ...this.chase.step(world, dt, car, r.cars[0]!.root.rotation.y, h), note, ...(this.hand ? { stands: { handle: this.hand.at }, says: { handle: this.hand.says } } : {}) };
  }
}
