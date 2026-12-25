// The page in another page's frame (`?framed`): no map to start from; it waits to be told what to show: where the vehicles are (./others.ts draws them all) and which
// of them to be with (./ride.ts), by the page round it, which plays the session; and whether the person drives that one by hand from now on (./drive.ts, in the air
// ./pilot.ts), of which it tells the page round it where it is. The words, both ways (wiki 50-implementation, framed-page):
//   out  { type: "ready" }                                                                    once it listens; whoever hears it tells everything anew
//   in   { type: "set", eye: { from: "seat", vehicle: <id>, hand?: "drives" | "waits" }, vehicles: [<Place, ./track.ts>, …] }   again whenever a place changes; a vehicle left out is gone
//        … and with it, if there is traffic: cars: { when, marks: [[id, lon, lat, degrees, m/s], …], people: [the same, …] }, the cars and people about the vehicle (./told.ts); eye: { from: "behind", car: <id> } is with one of them
//        … and eye: { from: "shore", at: [lon, lat], vehicle: <id> } is on foot at the road nearest to there, and looks for that vehicle as one comes
//   out  { type: "at", vehicle, at: [lon, lat], speed }                                       where a hand has driven it, about once a second, and at the end where it was left
//   in   { type: "line", tracks, spans, masts, gates }                                      a line through the country (./course.ts); before anything on it, and only before the first picture
//   in   { type: "set", eye: { from: "body", body: <id> }, vehicles: [], when, rate, bodies, lit, shut }   what runs on it and stands beside it, and which body to be in (./bodies.ts)
//        … and with eye.hand: { at, says, keys: [{ id, label, key }, …] } the handle of that body is in the person's hands
//        … and with eye.desk: [[<Row, ./desk-screen.ts>, …], [<Row>, …]] what stands on the left and the right screen of its foremost cab
//   out  { type: "hand", body, does }                                                         what they ask of it: "up" or "down", one step of the handle, or the id of one of its keys; the page round this one does it, or not
//   in   { type: "places", sets: ["<place>/<set>", …] }                                     what is shown of the special places beside what always stands there (./register.ts), at any time and again whenever it changes; a set left out is taken away
//   in   { type: "rest" }                                                                     nobody looks: nothing is drawn, moved or built until the next set, which is taken as the first; not once a line is told
//   out  { type: "refused", vehicle, why }                                                    it cannot be driven there
// Only the page round it is heard, and only Leitbild's: whoever else frames this page shows a page that waits.
import type { Start } from "./builder.ts"; import { lonLat, mercator, national } from "../../packages/ground/frame.ts"; import { Aboard, Bodies, handleIn, sightIn } from "./bodies.ts"; import { Chase } from "./chase.ts"; import { deskIn } from "./desk-screen.ts"; import { Course, courseIn } from "./course.ts"; import { Drive } from "./drive.ts"; import { Goal } from "./goal.ts"; import { Others } from "./others.ts"; import { Pilot } from "./pilot.ts"; import { named, setsIn, show } from "./register.ts"; import { Ride } from "./ride.ts"; import { Behind, behindIn, carsIn, Told } from "./told.ts"; import { handIn, placesIn, restIn, seatIn, shoreIn, type Flat } from "./track.ts"; import { visit, Walk, type Spot, type Way } from "./visit.ts"; import type { Works } from "./works.ts"; import type { World } from "./world.ts";

const LEITBILD = /^(https:\/\/leitbild\.(app|ai)|http:\/\/(127\.0\.0\.1|localhost)(:\d+)?)$/;
/** m: a street this near to where the vehicle stands is the one it is driven on. */ const NEAR = 30;
/** ms a vehicle has to come to a stand once the hands are off it. */ const BRAKES = 10_000;
/** The levers stand in the lower corners where the frame is low, so that the vehicle between them stays in sight. */
const STYLE = `#start, #here { display: none !important; } #gone { top: calc(50% - 40px); transform: translate(-50%, -100%); }   /* over what the page waits for: the top is the frame owner's (the cab's strip) */
@media (max-height: 340px) {
  #zoom { top: 16px; transform: none; padding: 3px 2px; }
  #credits { inset: 0 auto auto 0; font-size: 8px; line-height: 1.2; padding: 1px 5px; border-radius: 0 0 6px 0; max-width: 100%; }
  .dr.dr .dr-hud { left: 0 !important; right: 0; bottom: 2px !important; transform: none; width: auto; max-width: none; font-size: 11px !important; flex-wrap: nowrap; justify-content: space-between; padding: 0 .3em; background: none; border: 0; box-shadow: none; -webkit-backdrop-filter: none; backdrop-filter: none; pointer-events: none; }
  .dr.dr .dr-hud > * { pointer-events: auto; } .dr.dr .dr-hud .dr-reads > span:nth-of-type(n + 2), .dr.dr .dr-hud .dr-size { display: none; } .dr.dr .dr-hud > :is(.dr-reads, .dr-marks) { text-shadow: 0 0 4px #000, 0 0 2px #000; } .dr.dr .dr-says { top: 26px; font-size: 12px; padding: 3px 9px; }
}`;
/** On foot, looking for something as one comes. */
class Ashore extends Walk { looks?: () => Flat | undefined; override begin(world: World, at: Spot) { super.begin(world, at); const to = this.looks?.(); if (to) this.at.turn = Math.atan2(to[0] - this.at.east, to[1] - this.at.north); } }
export async function framed(files: Parameters<typeof visit>[0] & Pick<Start, "course">, own: readonly Works[]) {
  const others = new Others(), goal = new Goal(), chase = new Chase(), wait = document.getElementById("wait")!, mine = () => others.of(others.seat!)!, ride = new Ride(others, chase), drive = new Drive(chase, { car: () => mine().load(), near: NEAR }), pilot = new Pilot(mine, chase), cars = new Told(files.people), behind = new Behind(cars, () => others.time()), aboard = new Aboard(new Chase(false, [.5, -.12], 40)), ashore = new Ashore(); let line: Bodies | undefined;
  document.head.append(Object.assign(document.createElement("style"), { textContent: STYLE })); const tell = (word: object) => window.parent.postMessage(word, "*"); aboard.asks = (does) => tell({ type: "hand", body: line?.seat, does });
  const page = await visit(files, [ride, drive, pilot, behind, aboard, ashore], { step(world, dt) { line?.step(world, dt, aboard.inside); others.step(world, dt, cars.about); if (others.heard) cars.step(world, dt, others.time()); const it = others.seat === undefined ? undefined : others.of(others.seat); goal.step(world, it && [page.at.east, page.at.north], it?.to); } }, own); wait.textContent = "Waiting for the ride …"; wait.hidden = false; wait.toggleAttribute("data-goes-on", true);
  /** Whether a hand is asked for; whether it was refused, until it is no longer asked for; what is being done about it, one thing after another. */ let hand: ReturnType<typeof handIn>, refused = false, doing = Promise.resolve(); /** How often nobody has looked: what was begun before is not gone on with after. The person cannot load this page again but by closing it, so one whose map has failed does it then. */ let rests = 0; /** Whom the page round this one wants to be with. */ let asked: string | undefined;
  const next = (f: () => Promise<unknown>) => { const r = rests; doing = doing.then(async () => { if (r === rests) await f(); }); }, rest = () => { if (page.failed) return location.reload(); rests++; asked = hand = undefined; refused = false; others.rest(); cars.rest(); page.rest(); };
  /** Says where the vehicle is that is driven by hand; not again while it stands. */
  let told = ""; const at = (speed: number) => { const { east, north } = page.at, p = lonLat(...mercator(east, north)), word = [...p, speed].join(); if (word === told) return; told = word; tell({ type: "at", vehicle: others.seat, at: p, speed }); };
  setInterval(() => { if (others.byHand) at((mine().flies ? pilot : drive).ms); }, 1000);
  /** The vehicle goes from whoever moves it into the person's hands once it stands where it was stopped; or back, and then stays where it was left. */
  const change = async () => {
    if (!hand) refused = false; if (!!hand === others.byHand || refused) return; const r = rests;
    if (others.byHand) { const by = mine().flies ? pilot : drive; by.brakes = true; for (const until = performance.now() + BRAKES; by.ms > .3 && !by.waits && r === rests && performance.now() < until;) await new Promise((r) => setTimeout(r, 50)); by.brakes = false; if (hand || r !== rests) return; told = ""; at(0); mine().keep(page.at, pilot.high); others.byHand = false; await page.swap(ride, page.at); return; }
    const by: Way = mine().flies ? pilot : drive; ride.note = "Braking, then it is yours"; await others.stands(); const why = hand && r === rests && (mine().floats ? "Nobody steers a vessel here." : page.live ? await page.swap(by, mine().middle) : "The picture has not come yet."); ride.note = ""; if (r !== rests) return;
    if (why) { refused = true; tell({ type: "refused", vehicle: others.seat, why }); } else if (hand) { told = ""; others.byHand = true; }
  };
  addEventListener("message", (m) => {
    if (m.source !== window.parent || !LEITBILD.test(m.origin)) return;
    const sets = setsIn(m.data); if (sets) { show(named(sets)); return; }
    const told = courseIn(m.data); if (told) { if (!line) { files.course = told; line = aboard.bodies = new Bodies(new Course(told), files.people); } return; }
    const sight = line && sightIn(m.data, line.course); if (line && sight) { const was = line.seat; line.hear(sight); aboard.desk = deskIn(m.data); if (aboard.takes(handleIn(m.data))) page.relever(); const at = line.spot(sight.seat); if (at && was !== sight.seat) doing = doing.then(() => page.go(at.e, at.n, aboard.title)); return; }
    if (restIn(m.data)) { if (!line) rest(); return; }
    const all = placesIn(m.data); if (!all) return; const about = carsIn(m.data), car = behindIn(m.data), seat = seatIn(m.data, all), shore = shoreIn(m.data), whom = shore ? "ashore at " + shore.at : car === undefined ? seat && "in " + seat : "behind " + car, fresh = whom !== asked; if (whom && whom !== asked) { if (asked) rest(); asked = whom; } /* whoever was wanted before is not waited for */ others.hear(all); /* units that stand were last told of long ago: the cars' own time is the fresh one */ if (about) others.word(about.when); cars.hear(about ?? { when: 0, cars: [] }); hand = handIn(m.data); drive.waits = pilot.waits = hand === "waits";
    if (car !== undefined) { if (car !== cars.seat) next(async () => { if (car === cars.seat) return; others.byHand = false; delete others.seat; cars.seat = car; const at = cars.spot(car, others.time()); if (at) await page.go(at.east, at.north, behind.title); else delete cars.seat; }); return; }
    if (shore) { if (fresh) next(() => { ashore.looks = () => others.spot(shore.vehicle); return page.go(...national(...shore.at as [number, number]), ashore.title); }); return; }
    if (seat && seat !== others.seat) next(async () => { if (seat === others.seat) return; others.byHand = false; delete cars.seat; others.seat = seat; await page.go(...others.spot(seat)! as [number, number], ride.title); }); next(change);
  });
  tell({ type: "ready" });
}
