// People who wait on the raised floors beside a told line (./course.ts, floors). They are scenery, as those on the footways are (./folk.ts), drawn as copies of the same two figures. The page
// round this one says when a body's doors are open (./bodies.ts); then those who wait at it get on, and some get off and walk away along the floor. Who stands where, and who gets off, comes from
// the floor's own id and border, so everybody sees the same ones. How many there are is ours: nobody has counted them.
import { inside, RAIL, type Course, type Laid } from "./course.ts"; import { load, looksOf, type Figures, type FolkFiles } from "./folk.ts"; import { chance } from "./town.ts"; import type { World } from "./world.ts";

/** m of a floor's edge to each who waits, more or fewer by half; on one floor never more than this; on a shorter edge nobody waits. */ const EACH = 25, MOST = 16, SHORT = 20;
/** m from the edge that they stand: behind its white line (./trackway.ts); from every other border; from each other; how far apart two stand who talk, and how many of ten do. */ const BACK = [1.4, 2.9] as const, RIM = .6, APART = 1.1, TALK = .85, TALKING = 3;
/** Of all floors about at most so many are drawn, the nearest; m from the eye: further than this none (as ./folk.ts draws them). */ const DRAWN = 60, GONE = 260;
export interface Waits { e: number; n: number; h: number; /** Which way they look, against the clock from east. */ yaw: number; looks: number }

const numberOf = (id: string) => { let n = 7; for (const c of id) n = (Math.imul(n, 31) + c.charCodeAt(0)) | 0; return n; };
/** Who waits on a floor, along the edges that people board from, more of them about the middle. */
export function waitingOn({ id, ring, edge }: Laid): Waits[] {
  const count = ring.length, pieces: { a: Laid["ring"][number]; l: number; t: [number, number]; from: number; b: Laid["ring"][number] }[] = []; let long = 0;
  const borders = ring.map((a, k) => { const b = ring[(k + 1) % count]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]), t: [number, number] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], board = edge[k]! && edge[(k + 1) % count]!; if (board) { pieces.push({ a, b, l, t, from: long }); long += l; } return { a, l, t, board }; });
  if (long < SHORT) return []; const r = chance(numberOf(id)), out: Waits[] = [], many = Math.min(MOST, Math.round(long / EACH * (.5 + r())));
  const off = (e: number, n: number, { a, l, t }: (typeof borders)[number]) => { const x = e - a[0], y = n - a[1], u = Math.max(0, Math.min(l, x * t[0] + y * t[1])); return Math.hypot(x - t[0] * u, y - t[1] * u); };
  const free = (e: number, n: number, beside?: Waits) => inside(e, n, ring) && borders.every((q) => off(e, n, q) >= (q.board ? BACK[0] - .05 : RIM)) && out.every((w) => w === beside || Math.hypot(w.e - e, w.n - n) >= APART);
  for (let tries = many * 8; tries > 0 && out.length < many; tries--) {
    const s = long * (r() + r()) / 2, back = BACK[0] + (BACK[1] - BACK[0]) * r(), turn = (r() - .5) * 1.9, talks = r() * 10 < TALKING, looks = Math.floor(r() * 1e6), other = Math.floor(r() * 1e6);
    const p = pieces.findLast((q) => q.from <= s)!, u = s - p.from, h = p.a[2] + (p.b[2] - p.a[2]) * u / p.l, at = (along: number) => [p.a[0] + p.t[0] * (u + along) - p.t[1] * back, p.a[1] + p.t[1] * (u + along) + p.t[0] * back] as const, [e, n] = at(0); if (!free(e, n)) continue;
    // over the edge is right of the way the border goes
    const track = Math.atan2(-p.t[0], p.t[1]), on = Math.atan2(p.t[1], p.t[0]), one: Waits = { e, n, h, yaw: track + turn, looks }; out.push(one);
    if (!talks || out.length >= many) continue; const [e2, n2] = at(TALK); if (!free(e2, n2, one)) continue; one.yaw = on - .35; out.push({ e: e2, n: n2, h, yaw: on + Math.PI + .35, looks: other });
  }
  return out;
}

/** A door that is open: where it lies on its track, on which side of that (1: right of the way its metres count), and the floor before it. */
export interface Door { track: string; m: number; side: 1 | -1; floor: Laid }
/** Where a door leads: m from the middle of the track of who is through it, of who stands before it; and what is walked along on by who got off. */
const THROUGH = .9, BEFORE = 3.1, ALONG = [2.4, 3.6] as const;
/** m/s and rad/s of who gets on or off; s between two through one door; m along the floor to a door that one still walks to; of ten who wait, so many wait for another train; so many get off by one door at most; m they walk before they are gone, if the floor is longer. */
const PACE = 1.35, TURNS = 6, NEXT = .9, REACHED = 45, OTHERS = 2, OFF = 2, LEAVES = 150;
type Place = readonly [e: number, n: number];
interface Person extends Waits { drawn: ReturnType<typeof looksOf>; gone: number; still: number; /** Where they walk, the first place first, and s until they begin. */ way: Place[]; wait: number; /** They are gone at the end of their way: they got on, by this body's door, or off and away. */ ends?: "on" | "off"; by?: string }
/** Those on one floor, and what they do while a body stands at it. */
export class Crowd {
  readonly all: Person[]; /** Whether anybody has got on or off since they were all there. */ moved = false; /** The bodies whose doors are open here. */ private readonly open_ = new Set<string>(); /** m the floor lies over where the wheels run. */ private readonly up: number;
  constructor(private readonly course: Course, private readonly floor: Laid) { this.all = this.fresh(); const [e, n, h] = floor.ring[0]!, q = course.near(e, n, 12); this.up = q ? h - q.h - RAIL : 0; }
  private fresh() { return waitingOn(this.floor).map((w): Person => ({ ...w, drawn: looksOf(w.looks), gone: 0, still: 1, way: [], wait: 0 })); }
  /** As it was at first, where nobody sees it and no doors are open: what a body with open doors begins there waits until somebody does. */
  again() { if (!this.moved || this.open_.size) return; this.moved = false; this.all.splice(0, Infinity, ...this.fresh()); }
  private at({ track, side }: Door, m: number, off: number): Place { const s = this.course.spot(track, m); return [s.e + s.dn * side * off, s.n - s.de * side * off]; }
  /** A body's doors open, and take so long, s: those who get off come first, then those who stand near by get on, one after another. */
  open(by: string, doors: readonly Door[], opens: number) {
    this.moved = true; this.open_.add(by); const free = doors.map(() => opens), r = chance(numberOf(this.floor.id + by));
    for (const [k, d] of doors.entries()) for (let n = Math.floor(r() * (OFF + 1)); n > 0; n--) {
      const [e, n0] = this.at(d, d.m, THROUGH), off = ALONG[0] + (ALONG[1] - ALONG[0]) * r(), ahead = r() < .5 ? -1 : 1, way: Place[] = [this.at(d, d.m, BEFORE - .8)], long = this.course.tracks.get(d.track)!.long, looks = Math.floor(r() * 1e6);
      for (let m = 3; m <= LEAVES; m += 5) { const to = d.m + ahead * m, p = this.at(d, to, off); if (to < 0 || to > long || !inside(...p, this.floor.ring)) break; way.push(p); }
      const s = this.course.spot(d.track, d.m); this.all.push({ e, n: n0, h: s.h, yaw: Math.atan2(way[0]![1] - n0, way[0]![0] - e), looks, drawn: looksOf(looks), gone: 0, still: 1, way, wait: free[k]!, ends: "off", by }); free[k] = free[k]! + NEXT;
    }
    const near = this.all.flatMap((p) => { if (p.way.length || p.looks % 10 < OTHERS) return []; let best: { k: number; far: number } | undefined; for (const [k, d] of doors.entries()) { const [e, n] = this.at(d, d.m, BEFORE), far = Math.hypot(e - p.e, n - p.n); if (far < REACHED && (!best || far < best.far)) best = { k, far }; } return best && this.course.near(p.e, p.n, 20)?.track.id === doors[best.k]!.track ? [{ p, ...best }] : []; }).sort((a, b) => a.far - b.far);
    for (const { p, k, far } of near) { const d = doors[k]!, there = Math.max(free[k]!, far / PACE); free[k] = there + NEXT; Object.assign(p, { way: [this.at(d, d.m, BEFORE), this.at(d, d.m, THROUGH)], wait: there - far / PACE, ends: "on", by }); }
  }
  /** Its doors shut: who is not at one yet stays where they are. */
  shut(by: string) { this.open_.delete(by); for (const p of this.all) if (p.ends === "on" && p.by === by && p.way.length > 1) { p.way = []; p.still = 1; delete p.ends; } }
  /** So many seconds on. */
  step(dt: number) {
    if (!this.moved || !dt) return; for (const p of this.all) {
      if (!p.way.length) continue; if (p.wait > 0) { p.wait -= dt; continue; }
      let left = PACE * dt; p.still = 0; p.gone += left; const [e0, n0] = p.way[0]!, turn = Math.atan2(n0 - p.n, e0 - p.e) - p.yaw, t = Math.atan2(Math.sin(turn), Math.cos(turn)); p.yaw += Math.max(-TURNS * dt, Math.min(TURNS * dt, t));
      while (left > 0 && p.way.length) { const [e, n] = p.way[0]!, far = Math.hypot(e - p.e, n - p.n); if (far <= left) { p.e = e; p.n = n; left -= far; p.way.shift(); } else { p.e += (e - p.e) / far * left; p.n += (n - p.n) / far * left; left = 0; } }
      // on the floor they walk as high as it lies at the track's side
      const q = this.course.near(p.e, p.n, 12); if (q) p.h += (q.h + RAIL + this.up - p.h) * Math.min(1, dt * 6);
    }
    for (let k = this.all.length - 1; k >= 0; k--) { const p = this.all[k]!; if (p.ends && !p.way.length) this.all.splice(k, 1); }
  }
}

export class Waiting {
  private floors: { id: string; e: number; n: number; half: number; crowd: Crowd }[]; private figures?: Figures; private asked = false; private some = false;
  constructor(private readonly course: Course, private readonly files?: FolkFiles) { this.floors = []; this.take(course.floors); }
  /** More of the line is there (course.take): people wait on its floors too. */
  take(floors: readonly Laid[]) { if (this.files) this.floors.push(...floors.map((f) => { const [w, s, e, n] = f.box; return { id: f.id, e: (w + e) / 2, n: (s + n) / 2, half: Math.hypot(e - w, n - s) / 2, crowd: new Crowd(this.course, f) }; }).filter((f) => f.crowd.all.length)); }
  /** A part of the line went (course.drop): nobody waits on its floors any more. */
  drop(floors: readonly Laid[]) { const gone = new Set(floors.map(({ id }) => id)); this.floors = this.floors.filter(({ id }) => !gone.has(id)); }
  /** The doors of a body are open, and later shut again. */
  open(by: string, doors: readonly Door[], opens: number) { for (const f of this.floors) { const at = doors.filter((d) => d.floor.id === f.id); if (at.length) f.crowd.open(by, at, opens); } }
  shut(by: string) { for (const f of this.floors) f.crowd.shut(by); }
  /** One picture, `dt` seconds of what is played on. The figures are asked for when the first floor with somebody on it comes near. */
  step(world: World, dt: number) {
    const c = world.country, eye = world.camera.position, out: { far: number; it: { looks: ReturnType<typeof looksOf>; x: number; y: number; z: number; yaw: number; gone: number; still: number } }[] = [];
    for (const f of this.floors) { const [X, Z] = c.into(f.e, f.n); if (Math.hypot(X - eye.x, Z - eye.z) > GONE + f.half) { f.crowd.again(); continue; } if (c.height(X, Z) === undefined) continue; f.crowd.step(dt); for (const q of f.crowd.all) { const [x, z] = c.into(q.e, q.n), far = Math.hypot(x - eye.x, z - eye.z); if (far < GONE) out.push({ far, it: { looks: q.drawn, x, y: q.h, z, yaw: q.yaw, gone: q.gone, still: q.still } }); } }
    if (out.length && !this.asked) { this.asked = true; load(this.files!, DRAWN).then((f) => { world.compile(f.group); this.figures = f; }, (e) => console.warn("the people could not be loaded: " + e.message)); }
    if (!this.figures || !out.length && !this.some) return; this.some = out.length > 0; this.figures.draw(world, out.sort((a, b) => a.far - b.far).slice(0, DRAWN).map((q) => q.it));
  }
}
