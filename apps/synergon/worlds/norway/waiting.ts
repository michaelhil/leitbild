// People who wait on the raised floors beside a told line (./course.ts, floors). They are scenery, as those on the footways are (./folk.ts), drawn as copies of the same two figures: the page
// round this one tells of no travellers and of no open doors, so nobody gets on or off. Who stands where comes from the floor's own id and border, so everybody sees the same ones.
// How many there are is ours: nobody has counted them.
import { inside, type Course, type Laid } from "./course.ts"; import { load, looksOf, type Figures, type FolkFiles } from "./folk.ts"; import { chance } from "./town.ts"; import type { World } from "./world.ts";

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

export class Waiting {
  private readonly floors: { e: number; n: number; half: number; all: (Waits & { drawn: ReturnType<typeof looksOf> })[] }[]; private figures?: Figures; private asked = false; private some = false;
  constructor(course: Course, private readonly files?: FolkFiles) { this.floors = files ? course.floors.map((f) => { const [w, s, e, n] = f.box; return { e: (w + e) / 2, n: (s + n) / 2, half: Math.hypot(e - w, n - s) / 2, all: waitingOn(f).map((q) => ({ ...q, drawn: looksOf(q.looks) })) }; }).filter((f) => f.all.length) : []; }
  /** One picture. The figures are asked for when the first floor with somebody on it comes near. */
  step(world: World) {
    const c = world.country, eye = world.camera.position, out: { far: number; it: { looks: ReturnType<typeof looksOf>; x: number; y: number; z: number; yaw: number; gone: number; still: number } }[] = [];
    for (const f of this.floors) { const [X, Z] = c.into(f.e, f.n); if (Math.hypot(X - eye.x, Z - eye.z) > GONE + f.half || c.height(X, Z) === undefined) continue; for (const q of f.all) { const [x, z] = c.into(q.e, q.n), far = Math.hypot(x - eye.x, z - eye.z); if (far < GONE) out.push({ far, it: { looks: q.drawn, x, y: q.h, z, yaw: q.yaw, gone: 0, still: 1 } }); } }
    if (out.length && !this.asked) { this.asked = true; load(this.files!, DRAWN).then((f) => { world.compile(f.group); this.figures = f; }, (e) => console.warn("the people could not be loaded: " + e.message)); }
    if (!this.figures || !out.length && !this.some) return; this.some = out.length > 0; this.figures.draw(world, out.sort((a, b) => a.far - b.far).slice(0, DRAWN).map((q) => q.it));
  }
}
