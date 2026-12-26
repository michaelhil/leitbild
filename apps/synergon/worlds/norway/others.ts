// Every vehicle the page round this one tells of (./framed.ts): each stands or goes where it is (./moving.ts), with its own model, and one of them may be sat in
// (./ride.ts). All are drawn at one moment, a little late (LATE), so that the next place, one a second, has always come.
import { Floating } from "./floating.ts"; import { Moving, Roads, type Seen } from "./moving.ts"; import type { Flat, Place } from "./track.ts"; import type { World } from "./world.ts";

/** ms behind the teller: a second to the next place, a second that `Track.gently` looks ahead, and half a second for the line. With less the picture jerks at every place. */
export const LATE = 2500;
/** m from the eye: a vehicle that moves nearer than this has the sun's shadows drawn anew; the square they are drawn for ends about there (./world.ts `look`). */
const SHADOW = 150;
/** Milliseconds since 1970 with their fractions: whole ones, five a picture, would make a vehicle tremble. */
const clock = () => performance.timeOrigin + performance.now();
interface One { at: Moving; /** Its model fetched and put into the world; whether there is one. */ joined?: Promise<boolean> }

export class Others {
  /** The one that is sat in: always drawn, and kept when it is no longer told of. */ seat?: string; /** Whether the one in the seat drives it: then nobody moves it here. */ byHand = false;
  private readonly all = new Map<string, One>(); private readonly late: number[] = []; private roads?: Roads; /** What the vessels among them are. */ private sails: ReadonlySet<string> = new Set();
  /** All the vehicles there are now; one that is not named any more is gone. */
  hear(places: readonly Place[], now = clock()) {
    if (places.length) this.word(Math.max(...places.map((p) => p.when)), now);
    for (const p of places) { let one = this.all.get(p.id); if (!one) this.all.set(p.id, one = { at: p.floats ? new Floating() : new Moving() }); one.at.hear(p); }
    this.sails = new Set(places.flatMap((p) => p.floats && p.model ? [p.model] : [])); const named = new Set(places.map((p) => p.id)); for (const [id, { at }] of this.all) if (!named.has(id) && id !== this.seat) { at.car?.root.removeFromParent(); this.all.delete(id); }
  }
  /** Nobody looks and nobody is sat in: all of them are told of anew when somebody does. */
  rest() { delete this.seat; this.byHand = false; this.hear([]); this.late.length = 0; }
  /** A word has come about a moment of the teller's clock. */
  word(when: number, now = clock()) { this.late.push(now - when); if (this.late.length > 40) this.late.shift(); }
  /** Whether any has come yet. */ get heard() { return this.late.length > 0; }
  of(id: string) { return this.all.get(id)?.at; }
  /** The moment that is drawn now, by the teller's clock: the quickest of the last messages says how far that differs from ours. */
  time(now = clock()) { return now - Math.min(...this.late) - LATE; }
  /** Waits until the one that is sat in stands where it was last told to be, for `most` ms, or nobody sits in it any more. */
  async stands(most = 6000) { const end = performance.now() + most, { seat } = this; while (seat !== undefined && this.seat === seat && !this.of(seat)!.arrived(this.time()) && performance.now() < end) await new Promise((go) => setTimeout(go, 100)); }
  /** Where one is now, for the page to go to. */
  spot(id: string): Flat | undefined { return this.of(id)?.spot(this.time()); }
  /** Has a vehicle's model fetched and puts it into the world; says whether the library has one to show. */
  join(world: World, id: string): Promise<boolean> {
    const one = this.all.get(id)!; return one.joined ??= one.at.load().then((car) => { if (!car || this.all.get(id) !== one) return false; one.at.into(this.roads ??= new Roads(world.country.ways)); world.compile(car.root); world.scene.add(car.root); return true; });
  }
  /** One picture: whoever is within reach, where the ground stands, is put where it is; the others are out of sight. `cars`: the traffic about them, whose cars pull over for them. */
  step(world: World, dt: number, cars: Iterable<Seen> = []) {
    world.standing.sails = this.sails; if (!this.late.length) return; const t = this.time(), eye = world.camera.position, c = world.country;
    for (const [id, { at }] of this.all) {
      if (this.byHand && id === this.seat) { world.moved = true; continue; }
      const [x, z] = c.into(...at.spot(t)), far = Math.hypot(x - eye.x, z - eye.z), shown = id === this.seat || at.near(world, x, z, far);
      if (at.car) at.car.root.visible = shown; if (!shown) { at.anew(); continue; } if (!at.car?.root.parent) { void this.join(world, id); continue; }
      if (at.step(world, dt, t, cars) && far < SHADOW + at.car.length / 2) world.moved = true;
    }
  }
}
