// What the page makes of a session's answers, without a page and without a server: an answer laid over what is held, the place a look tells on this
// page's grid, what a "3d" visual lets it draw, and which moment it draws.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { handedOn } from "./told.ts";
import { national } from "../../../packages/ground/frame.ts";
import { createMoment } from "./between.ts"; import { askAround, ASKS, givenIn, inFrame, LEFT_OUT, renewedIn, waysShown, type Asking } from "./in-frame.ts"; import { heapedIn, slidAt, slidIn } from "./carried.ts"; import { allIn, laidOver, Line, NOT_GIVEN, visualsOver, type Data, type Held, type Use, type Visuals, type Watch } from "./line.ts"; import { Words } from "./words.ts"; import { heardOf, loudAt, MOST as HEARD_AT_ONCE, readsAt } from "./hearing.ts"; import { flatOf, northAt, placeOf, saysAt } from "./place.ts"; import { bodyOf, differs, jointed, shining, isBody, momentOf, nearOf, posed, roadsOf, shownOf, sightOf, trackOf, type Shown, lyingIn, WATER, withNear, soundOf } from "./visual.ts"; import { nextOf, bodied, HIGHEST, overlooking } from "./along.ts"; import { behind, framedSight, wantsMore } from "./on-line.ts"; import { placed } from "./words.ts"; import { driven, Levers, leversIn } from "./levers.ts"; import { tableOf } from "../../../packages/bar/levers.ts"; import { LOOKS } from "../ride.ts"; import { sightIn } from "../bodies.ts"; import { Course, courseIn } from "../course.ts";

const CAR: Visuals = { "3d": { size: [4.5, 1.8, 1.5], colour: "#1f6f8b", steps: .1, shows: { length: "length", label: "label", speed: "speed" } }, map: { symbol: "car" } };
const CAR_KEPT_OF = { visuals: CAR };

test("an answer says what differs: variables by name, a component that went as null", () => {
  const first: Use = { of: "traffic/roads", contains: { a: { of: "traffic/car", variables: { speed: 3, heading: 10 } }, b: { of: "traffic/car", variables: { speed: 1 } } } };
  const next = laidOver(first, { contains: { a: { variables: { speed: 4 } }, b: null, c: { of: "traffic/car" } } }), all = allIn("/roads", next);
  expect([...all.keys()]).toEqual(["/roads", "/roads/a", "/roads/c"]);
  expect(all.get("/roads/a")!.variables).toEqual({ speed: 4, heading: 10 });
  expect(all.get("/roads")!.contains).toEqual(["/roads/a", "/roads/c"]);
  expect(allIn("/", { contains: { desk: {} } }).has("/desk")).toBe(true);
});

test("a place told in degrees lies on the national grid, turned from true north to the left", () => {
  const lon = 11.39, lat = 59.125, [east, north] = national(lon, lat), p = placeOf({ lon, lat, turn: 0 })!;
  expect(p.east).toBeCloseTo(east, 6); expect(p.north).toBeCloseTo(north, 6);
  // true north on the grid is nearly, not quite, grid north: west of the middle line it leans to the east
  expect(p.yaw).toBeCloseTo(northAt(lon, lat), 9); expect(Math.abs(p.yaw - Math.PI / 2)).toBeLessThan(.08); expect(p.yaw).toBeLessThan(Math.PI / 2);
  // a quarter turn to the left of north looks west
  expect(placeOf({ lon, lat, turn: 90 })!.yaw - p.yaw).toBeCloseTo(Math.PI / 2, 9);
  // a metre true north of it lies where its yaw at turn 0 points
  const [e1, n1] = national(lon, lat + 1 / 111_412); expect(Math.atan2(n1 - north, e1 - east)).toBeCloseTo(p.yaw, 4);
  expect(placeOf({ pos: [1, 2, 0] })).toBeUndefined(); expect(placeOf(undefined)).toBeUndefined();
});

test("only what says a body and is somewhere is drawn; what the picture follows is named by the visual", () => {
  const held = (more: Partial<Held>): Held => ({ name: "/roads/blue car", of: "traffic/vehicle", contains: [], ...more });
  const s = shownOf(held({ parameters: { label: "Blue car", length: 7 }, variables: { at: { lon: 11.39, lat: 59.125, turn: 30 }, speed: -2.5 } }), CAR)!;
  expect(s).toMatchObject({ name: "/roads/blue car", speed: -2.5, length: 7, label: "Blue car" });
  // where it is now counts before where it was put; with neither it is nowhere
  expect(shownOf(held({ at: { lon: 11.4, lat: 59.1 } }), CAR)!.length).toBe(4.5);
  expect(shownOf(held({ at: { lon: 11.4, lat: 59.1 }, variables: { at: { lon: 11.39, lat: 59.125 } } }), CAR)!.place.east).toBeCloseTo(national(11.39, 59.125)[0], 6);
  // put in metres into something on the earth, it is where the look counts it; one that says no place of its own is not where that lies
  expect(shownOf(held({ at: { pos: [5, 0, 0] }, where: { lon: 11.4, lat: 59.1, turn: 0 } }), CAR)!.place.east).toBeCloseTo(national(11.4, 59.1)[0], 6);
  expect(shownOf(held({ where: { lon: 11.4, lat: 59.1 } }), CAR)).toBeUndefined();
  expect(shownOf(held({}), CAR)).toBeUndefined();
  // a visual for the map alone gives this page nothing to draw
  expect(shownOf(held({ at: { lon: 11.4, lat: 59.1 } }), { map: { symbol: "car" } })).toBeUndefined(); expect(shownOf(held({ at: { lon: 11.4, lat: 59.1 } }), undefined)).toBeUndefined();
  expect(momentOf(CAR, 12.37)).toBeCloseTo(12.3, 9); expect(momentOf(CAR, 12.3)).toBeCloseTo(12.3, 9); expect(momentOf(undefined, 12.37)).toBe(12.37);
});

test("the body a visual names is this page's library's by the last part of its name; a car that names none is a plain car, anything longer a body", () => {
  const held = (of: string): Held => ({ name: "/x", of, contains: [], at: { lon: 11.4, lat: 59.1 } }), with3d = (more: object): Visuals => ({ "3d": { size: [4.5, 1.8, 1.5], ...more } });
  expect(bodyOf(with3d({ body: "railway/electric-regional-train" }))).toBe("electric-regional-train");
  expect(bodyOf(with3d({ body: "double-ended-car-ferry" }))).toBe("double-ended-car-ferry");
  // what is no name of a component is no body: nothing of it goes into an address
  for (const body of ["../secret", "a b", "A/B", "a//b", "", 7, { of: "x" }]) expect(bodyOf(with3d({ body }))).toBeUndefined();
  expect(bodyOf(with3d({}))).toBeUndefined(); expect(bodyOf(undefined)).toBeUndefined();
  // a scenario says it for one use, as a parameter the visual follows; where that is set it counts before what the visual names for good
  const follows = with3d({ body: "double-ended-car-ferry", colour: "#102030", shows: { body: "body" } });
  const car = shownOf(held("traffic/vehicle"), CAR)!, patrol = shownOf({ ...held("traffic/vehicle"), parameters: { body: "emergency/police-patrol-car" } }, follows)!;
  expect(shownOf(held("traffic/vehicle"), follows)!.body).toBe("double-ended-car-ferry"); expect(shownOf({ ...held("traffic/vehicle"), parameters: { body: "../x" } }, follows)!.body).toBeUndefined();
  expect(car).toMatchObject({ size: [4.5, 1.8, 1.5], colour: "#1f6f8b" }); expect(car.body).toBeUndefined(); expect(isBody(car)).toBe(false);
  expect(patrol).toMatchObject({ body: "police-patrol-car", colour: "#102030" }); expect(isBody(patrol)).toBe(true);
  // a train or a ship that names no body is a box of its size, not a car; a size that says only how long is as wide and high as a car
  const ship = shownOf(held("sea/ship"), { "3d": { size: [142.9, 20.7, 23.5], colour: "red" } })!, long = shownOf(held("x"), { "3d": { size: [30] } })!;
  expect(isBody(ship)).toBe(true); expect(ship.colour).toBeUndefined(); expect(long.size).toEqual([30, 1.8, 1.5]);
  // its length, where the visual follows one, is the first of its size
  expect(shownOf({ ...held("x"), parameters: { length: 9 } }, { "3d": { size: [4.5, 2, 2], shows: { length: "length" } } })!.size).toEqual([9, 2, 2]);
});

test("the road a vehicle is on is taken only as the visual names it and as an edition calls a road; the engine's edition is the checksum of its list", () => {
  const held = (more: Partial<Held>): Held => ({ name: "/roads/blue car", of: "traffic/vehicle", contains: [], ...more });
  const ROAD: Visuals = { "3d": { size: [4.5, 1.8, 1.5], shows: { on: "on", along: "along" } } }, at = { lon: 11.39, lat: 59.125 };
  expect(shownOf(held({ variables: { at, on: "4711:120", along: 37.5 } }), ROAD)!.on).toEqual({ road: "4711:120", along: 37.5 });
  // off the road it says neither; a text that is no road of an edition, or no metres, is no road
  expect(shownOf(held({ variables: { at } }), ROAD)!.on).toBeUndefined();
  expect(shownOf(held({ variables: { at, on: "main street", along: 3 } }), ROAD)!.on).toBeUndefined();
  expect(shownOf(held({ variables: { at, on: "4711:120" } }), ROAD)!.on).toBeUndefined();
  // a visual that does not name them: the variables are not read
  expect(shownOf(held({ variables: { at, on: "4711:120", along: 37.5 } }), { "3d": { size: [4.5, 1.8, 1.5] } })!.on).toBeUndefined();
  expect(roadsOf({ "3d": { roads: { file: "maps/edition.json", checksum: "sha256:ab12" } } })).toBe("ab12");
  expect(roadsOf({ "3d": { roads: { file: "maps/edition.json" } } })).toBeUndefined();
  expect(roadsOf({ "3d": { size: [1, 1, 1] } })).toBeUndefined();
});

test("the moment drawn lies a little behind the newest time told, runs as fast as the session, and never goes back", () => {
  let behind = .12; const m = createMoment(() => behind); expect(m.at(0)).toBeUndefined();
  for (let k = 0; k <= 10; k++) m.hear(5 + k * .1, 100 + k * .1);
  expect(m.runs).toBeCloseTo(1, 6); expect(m.at(101)).toBeCloseTo(5.88, 6); expect(m.at(101.05)).toBeCloseTo(5.93, 6);
  // an answer that was slow on its way does not pull the moment back
  m.hear(6.1, 101.25); expect(m.at(101.26)).toBeGreaterThan(5.93);
  // a session set to run four times as fast
  const fast = createMoment(() => behind); for (let k = 0; k <= 10; k++) fast.hear(k * .4, k * .1); expect(fast.runs).toBeCloseTo(4, 6); expect(fast.at(1)).toBeCloseTo(4 - .12 * 4, 6);
  behind = 0; expect(fast.at(1.01)).toBeCloseTo(4.04, 6);
  // a time that came a little late says nothing; one far back means the session began anew
  expect(fast.hear(3.5, 1.02)).toBe(false); expect(fast.hear(0, 1.03)).toBe("anew"); expect(fast.at(1.03)).toBeCloseTo(0, 6);
});

test("going along: between two words a component is where it was on the way to where it is; the next one is the next name that is drawn", () => {
  const at = (name: string, east: number, yaw: number, speed: number): Shown => ({ name, place: { east, north: 10, yaw }, speed, length: 4.5, size: [4.5, 1.8, 1.5], middle: 0, up: 0, says: {} });
  const a = { time: 1, all: [at("/roads/b", 100, 3.1, 4), at("/roads/a", 0, 0, 0)] }, b = { time: 1.1, all: [at("/roads/b", 104, -3.1, 6), at("/roads/c", 50, 0, 1)] };
  const half = placed("/roads/b", { a, b, part: .5 })!;
  expect(half.place.east).toBe(102); expect(half.speed).toBe(5);
  // it turns the short way round, over the back, not the long way through the front
  expect(Math.abs(half.place.yaw)).toBeGreaterThan(3.1);
  // past the second word it goes on as it went; one that came stands where it came, one that went where it was; one never named is nowhere
  expect(placed("/roads/b", { a, b, part: 2 })!.place.east).toBe(108);
  expect(placed("/roads/c", { a, b, part: .5 })!.place.east).toBe(50); expect(placed("/roads/a", { a, b, part: .5 })!.place.east).toBe(0); expect(placed("/roads/x", { a, b, part: .5 })).toBeUndefined();
  expect(nextOf(["/roads/b", "/roads/a", "/roads/c"], "/roads/a")).toBe("/roads/b"); expect(nextOf(["/roads/b", "/roads/a"], "/roads/b")).toBe("/roads/a");
  expect(nextOf(["/roads/b", "/roads/a"], undefined)).toBe("/roads/a"); expect(nextOf(["/roads/b"], "/roads/gone")).toBe("/roads/b"); expect(nextOf([], "/roads/a")).toBeUndefined();
});

test("a train: its visual names the sight and its track's the action; the sight is read as the page's told line reads one, and more track is asked for in time", () => {
  const TRAIN: Visuals = { "3d": { body: "railway/electric-regional-train", size: [105.5, 3.2, 4.3], shows: { label: "label", sight: "sight" } } };
  expect(sightOf(TRAIN)).toBe("sight"); expect(sightOf(CAR)).toBeUndefined(); expect(trackOf({ "3d": { track: "tell" } })).toBe("tell"); expect(trackOf(TRAIN)).toBeUndefined(); expect(trackOf({ "3d": { track: 7 } })).toBeUndefined();
  // a stretch as the session tells it: "type" is added, and the page's own reader takes it
  const flat = (from: number) => [11.2 + from, 59.2, 20, 11.21 + from, 59.2, 20, 11.22 + from, 59.2, 21];
  const told = { tracks: { "a-1": { long: 1130, at: flat(0) }, "a-b": { long: 1130, at: flat(.02) }, "b-1": { long: 1130, at: flat(.04) } }, spans: [], masts: [], signs: [], gates: [], gaps: [], floors: [], next: "b-c" };
  const word = courseIn({ ...told, type: "line" })!, course = new Course(word); expect(Object.keys(word.tracks)).toEqual(["a-1", "a-b", "b-1"]);
  const sight = { own: "train-1", when: 2900, rate: 1, lit: {}, shut: [], bodies: [{ id: "train-1", way: [["a-1", 264.5, 570]], front: 155.5, run: 0, speed: 0, gain: 0, long: 105.5, model: "electric-regional-train" }, { id: "train-2", way: [["far-off", 0, 300]], front: 100, run: 0, speed: 3, gain: 0, long: 105.5 }] };
  // who looks is the body the sight calls its own; a body on a track this page has not been told yet is left out, not guessed
  const read = sightIn(framedSight(sight), course)!;
  expect(read).toMatchObject({ seat: "train-1", when: 2900, rate: 1, sound: true }); expect(read.bodies.map((b) => b.id)).toEqual(["train-1"]); expect(read.bodies[0]!.model).toBe("electric-regional-train");
  for (const no of [undefined, null, 7, [], { bodies: [] }, { own: 7 }]) expect(framedSight(no)).toBeUndefined();
  // more is wanted where little track is known after the one the train's front is on, or that one is not known; a train that says no track asks for nothing
  const order = Object.keys(word.tracks), long = (id: string): number => course.tracks.get(id)?.long ?? 0, after = order.slice(1).reduce((sum, id) => sum + long(id), 0);
  expect(after).toBeGreaterThan(0); expect(wantsMore(order[0], order, long, after)).toBe(false); expect(wantsMore(order[0], order, long, after + 1)).toBe(true);
  expect(wantsMore(order.at(-1), order, long, 1)).toBe(true); expect(wantsMore("b-1", order, long, 1)).toBe(true);
  expect(wantsMore(undefined, order, long)).toBe(false); expect(wantsMore("", order, long)).toBe(false); expect(wantsMore(7, order, long)).toBe(false);
  // a stretch is dropped once the front is two stretches on: the one just behind stays, and a track in no stretch drops nothing
  const three = [["a-1", "a-b"], ["b-1", "b-c"], ["c-1"]];
  expect(behind("a-b", three)).toBe(0); expect(behind("b-1", three)).toBe(0); expect(behind("c-1", three)).toBe(1); expect(behind("nowhere", three)).toBe(0); expect(behind(undefined, three)).toBe(0);
});

test("a machine whose engine tells how it is tilted and where its joints are: put as told, posed by what its visual follows, its hands under the names its action takes", () => {
  const LOADER: Visuals = { "3d": { body: "machine/wheel-loader", size: [9.18, 3.4, 3.71], middle: .5, steps: .1, shows: { label: "label", speed: "ahead", pitch: "pitch", roll: "roll", lifted: "lifted", bend: "bend", "wheel-front-left": "turns of the front left wheel" } } };
  const held: Held = { name: "/loader", of: "quarry/wheel-loader", contains: ["/loader/stone-work"], parameters: { label: "Loader" }, variables: { at: { lon: 11.4742, lat: 59.0045, up: .02, turn: 236.9 }, pitch: 5, roll: -2, ahead: -1.5, speed: 5.4, lifted: .4, bend: 12, "turns of the front left wheel": .49, does: "x" } };
  const s = shownOf(held, LOADER)!;
  expect(s).toMatchObject({ body: "wheel-loader", speed: -1.5, label: "Loader", middle: .5, up: .02 });
  // nose down is told as more; the page turns a nose up as more
  expect(s.tilt!.pitch).toBeCloseTo(-5 * Math.PI / 180); expect(s.tilt!.roll).toBeCloseTo(-2 * Math.PI / 180);
  // the numbers its visual follows, each by the picture's name: not what the component tells besides, and not under the variable's name
  expect(s.says).toEqual({ speed: -1.5, pitch: 5, roll: -2, lifted: .4, bend: 12, "wheel-front-left": .49 });
  // one whose visual names no tilt is laid on the page's ground as before, its place the middle of its size, and what its place says of `up` moves nothing
  const car = shownOf({ name: "/car", of: "traffic/car", contains: [], variables: { at: { lon: 11.39, lat: 59.125, up: 3 }, speed: 2 } }, CAR)!; expect(car.tilt).toBeUndefined(); expect(car.middle).toBe(0); expect(car.says).toEqual({ speed: 2 });
  // a tilt that is named and not told yet is level; a place that says no `up` is on the ground
  const bare = shownOf({ ...held, variables: { at: { lon: 11.4742, lat: 59.0045 } } }, LOADER)!; expect(bare.tilt).toEqual({ pitch: 0, roll: 0 }); expect(bare.up).toBe(0);
  const joints = { J_lift: { by: "lifted", times: 1 }, J_steer: { by: "bend", times: Math.PI / 180 }, J_wheel: { by: "wheel-front-left", times: 2 * Math.PI }, J_none: { by: "not told", times: 1 } };
  const was = { lifted: .2, bend: 10, "wheel-front-left": .49 }, now = { lifted: .4, bend: 12, "wheel-front-left": -.49 }, half = posed(joints, was, now, .5);
  expect(half.J_lift).toBeCloseTo(.3); expect(half.J_steer).toBeCloseTo(11 * Math.PI / 180); expect(half).not.toHaveProperty("J_none");
  // a wheel goes the short way round: from .49 of a turn on to .51, which is told as -.49. Half way it is at half a turn, whichever way that is said
  expect(Math.cos(half.J_wheel!)).toBeCloseTo(-1); expect(Math.sin(half.J_wheel!)).toBeCloseTo(0); expect(Math.abs(half.J_wheel!)).toBeCloseTo(Math.PI);
  expect(posed(joints, undefined, now, .3).J_lift).toBeCloseTo(.4); expect(posed(joints, was, now, 2).J_lift).toBeCloseTo(.4);
  // a picture is owed only while a joint is on its way: a number no joint goes by does not ask for one
  expect(differs(joints, was, now)).toBe(true); expect(differs(joints, now, { ...now, fuel: 3 })).toBe(false); expect(differs(joints, undefined, now)).toBe(false);
  // a body is posed only where a joint of it goes by something the visual follows: a car's wheels go by its speed as before
  expect(jointed(joints, s.says)).toBe(true); expect(jointed(joints, car.says)).toBe(false); expect(jointed({}, s.says)).toBe(false); expect(jointed(undefined, s.says)).toBe(false);
});

/** A lever as a definition says it: it goes back to 0 by itself. */ const spec = (lever: string, limits: [number, number], says?: [string, string]) => ({ sort: "number", limits, "springs to": 0, lever, means: "", ...(says ? { says } : {}) });
test("what a hand works in a machine: what the definitions of it and of what is in it say a lever works, as far as the role may request it; one that is drawn and has none of its own is only ridden", async () => {
  const ACTIONS: Record<string, unknown> = { "quarry/wheel-loader": { levers: { with: { turn: spec("turn", [-1, 1], ["Turn right", "Turn left"]), go: spec("go", [-1, 1], ["Back", "Ahead"]), lift: spec("lift", [-1, 1], ["Lower", "Raise"]), tilt: spec("tilt", [-1, 1], ["Tip out", "Roll back"]), brake: spec("brake", [0, 1]) } }, weigh: {} }, "quarry/stone-work": { dig: { lever: "own 1" }, empty: { lever: "own 2" } } };
  const line = { actions: async (of: string) => ACTIONS[of], kinds: async (of: string) => new Map([[of, { of: "machine/loader" }], ["machine/loader", {}]]) } as unknown as Line, all = (may: string[]) => new Map<string, Held>([["/loader", { name: "/loader", of: "quarry/wheel-loader", contains: ["/loader/stone-work", "/loader/cab"], "may be requested": may }], ["/loader/stone-work", { name: "/loader/stone-work", of: "quarry/stone-work", contains: [], "may be requested": ["dig"] }], ["/loader/cab", { name: "/loader/cab", contains: [] }]]);
  const hand = await leversIn(line, all(["levers", "weigh"]), "/loader"); expect(hand.works.map((w) => [w.component, w.lever])).toEqual([["/loader", "turn"], ["/loader", "go"], ["/loader", "lift"], ["/loader", "tilt"], ["/loader", "brake"], ["/loader/stone-work", "own 1"]]); expect(hand.ofs).toEqual(["quarry/wheel-loader", "machine/loader"]);
  expect(driven(hand.works, "/loader")).toBe(true); expect(driven((await leversIn(line, all([]), "/loader")).works, "/loader")).toBe(false); expect((await leversIn(line, new Map(), "/loader")).works).toEqual([]);
  // the two of a stick share it under one name; the arms have the right stick, so the look has the arrows alone
  const table = tableOf(hand, LOOKS), of = (signal: string) => table.find((c) => c.signal === signal)!; expect([of("lever go").stick, of("lever turn").stick, of("lever lift").stick, of("lever tilt").stick]).toEqual(["Drive", "Drive", "Lift, Tilt", "Lift, Tilt"]);
  expect(of("lever lift").by[1]).toEqual(["KeyI", "-axis3"]); expect(of("lever turn").by).toEqual([["KeyD", "axis0"], ["KeyA", "-axis0"]]); expect(of("camera-round").by).toEqual([["ArrowLeft"], ["ArrowRight"]]);
  const names = table.flatMap((c) => c.by.flat()); expect(names.filter((n, i) => names.indexOf(n) < i)).toEqual([]);
});

test("a lever is said at once when it is taken hold of and let go, and in steps while it moves; one that goes over to its other end stays the same request", () => {
  const sent: unknown[] = [], line = { hold: (_s: string, _f: string, _c: string, _a: string, now: object) => { sent.push(now); return { change: (x: object) => { sent.push(x); }, close: () => { sent.push("let go"); } }; }, request: async () => ({ done: true }) } as unknown as Line;
  const levers = new Levers(line, { session: "s", cab: "/car/cab" }, { works: [{ id: "steer.wheel", lever: "turn", component: "/car", action: "steer", name: "wheel", held: true, rest: 0, ends: [-1, 1], label: "Wheel", says: ["Right", "Left"] }], ofs: [] }, () => {}), feels = (v: number, now: number) => levers.feels({ "lever turn": v }, now);
  feels(.01, 0); expect(sent).toEqual([]); feels(.2, 1); feels(.4, 10); feels(.61, 40); expect((sent as { wheel: number }[]).map((x) => +x.wheel.toFixed(2))).toEqual([.2, .6]); sent.length = 0;
  feels(-.5, 80); expect(sent).not.toContain("let go"); expect((sent.at(-1) as { wheel: number }).wheel).toBe(-.5); levers.off(); expect(sent.at(-1)).toBe("let go");
});

test("where what is inside is: worked out from the look's own place and each place on the way, as the session's own sum has it", () => {
  // the numbers are the session's own for this scenario (`further`, `atOf` and `told` of packages/scenario/src/where.ts, run once on it): a machine
  // moved and turned by its engine with parts two deep, one that stands as put, one whose engine says a place on the earth, and things in metres
  const use: Use = { contains: { work: { at: { lon: 11.4741, lat: 59.0042, up: 109.1 }, contains: {
    loader: { at: { pos: [12, -7, .4], turn: 30 }, variables: { at: { pos: [20.5, 3.25, 1.2], turn: 127.5 } }, contains: { boom: { at: { pos: [2.1, 0, 1.6] }, contains: { bucket: { at: { pos: [3.3, .2, -.9], turn: 15 } } } } } },
    parked: { at: { pos: [12, -7, .4], turn: 30 }, contains: { seat: { at: { pos: [.5, .4, 2] } } } },
    truck: { at: { pos: [1, 1, 0] }, variables: { at: { lon: 11.4748, lat: 59.0046, up: 110.2, turn: 250 } }, contains: { body: { at: { pos: [-1.5, 0, 1.1], turn: 0 } } } } } },
    table: { at: { pos: [4, 2, 0], turn: 90 }, contains: { cup: { at: { pos: [1, 0, .8] } } } }, loose: { contains: { thing: {} } } } };
  const all = allIn("/", use), where = (name: string) => all.get(name)!.where;
  expect(where("/")).toBeUndefined(); expect(where("/work")).toEqual({ lon: 11.4741, lat: 59.0042, up: 109.1, turn: 0 });
  expect(where("/work/loader")).toEqual({ lon: 11.474456718, lat: 59.004229175, up: 110.3, turn: 127.5 });
  expect(where("/work/loader/boom")).toEqual({ lon: 11.474434473, lat: 59.004244132, up: 111.9, turn: 127.5 });
  expect(where("/work/loader/boom/bucket")).toEqual({ lon: 11.474396755, lat: 59.004266541, up: 111, turn: 142.5 });
  expect(where("/work/parked")).toEqual({ lon: 11.474308811, lat: 59.004137161, up: 109.5, turn: 30 }); expect(where("/work/parked/seat")).toEqual({ lon: 11.474312865, lat: 59.004142515, up: 111.5, turn: 30 });
  // one whose engine says a place on the earth is there by that, and is told no `where`; what is in it is counted from there
  expect(where("/work/truck")).toBeUndefined(); expect(where("/work/truck/body")).toEqual({ lon: 11.474808927, lat: 59.004612653, up: 111.3, turn: 250 });
  // nothing around says a place on the earth: metres from "/"; and nothing says where at all: no `where`
  expect(where("/table")).toEqual({ pos: [4, 2, 0], turn: 90 }); expect(where("/table/cup")).toEqual({ pos: [4, 3, .8], turn: 90 }); expect(where("/loose/thing")).toBeUndefined();
  // a degree is as many metres as the earth has there (WGS 84), not as a ball has: the session's three cases, a scenario not turned and a thing put so many metres east and north in it
  for (const [lon, lat, east, north, toLon, toLat] of [[10, 59, 50, 50, 10.000869939, 59.000448853], [10.6535, 59.4323, -120, 200, 10.651385582, 59.434095290], [25.7, 71.1, 1000, -350, 25.727649637, 71.096863114]] as const)
    expect(allIn("/", { contains: { s: { at: { lon, lat }, contains: { thing: { at: { pos: [east, north, 0] } } } } } }).get("/s/thing")!.where).toEqual({ lon: toLon, lat: toLat, up: 0, turn: 0 });
  // a look at the machine alone begins with the `where` the look tells of it: its parts come to the same places, within what its rounding and
  // the earth's bend leave over some metres (2 cm), and the look's own `where` stays as told
  const alone = allIn("/work/loader", { ...use.contains!.work!.contains!.loader!, where: { lon: 11.474456718, lat: 59.004229175, up: 110.3, turn: 127.5 } });
  expect(alone.get("/work/loader")!.where).toEqual({ lon: 11.474456718, lat: 59.004229175, up: 110.3, turn: 127.5 });
  for (const name of ["/work/loader/boom", "/work/loader/boom/bucket"]) { const a = placeOf(alone.get(name)!.where)!, b = placeOf(where(name))!; expect(Math.hypot(a.east - b.east, a.north - b.north)).toBeLessThan(.02); expect(a.yaw).toBeCloseTo(b.yaw, 9); expect((alone.get(name)!.where as { up: number }).up).toBeCloseTo((where(name) as { up: number }).up, 9); }
  // a moved machine tells only itself: laid over what was held, its parts are somewhere else at once
  const moved = allIn("/", laidOver(use, { contains: { work: { contains: { loader: { variables: { at: { pos: [21.5, 3.25, 1.2], turn: 127.5 } } } } } } }));
  const was = placeOf(where("/work/loader/boom/bucket"))!, now = placeOf(moved.get("/work/loader/boom/bucket")!.where)!; const went = Math.hypot(now.east - was.east, now.north - was.north);
  // a metre of the session is one on the earth as `lon` and `lat` are measured; the page's grid is under a thousandth off that here
  expect(went).toBeGreaterThan(.999); expect(went).toBeLessThan(1.001);
  expect(moved.get("/work/parked/seat")!.where).toEqual(where("/work/parked/seat"));
  // and what is drawn reads it: a part with a body is put where the sum says
  expect(shownOf(all.get("/work/parked")!, CAR)!.place.east).toBeCloseTo(national(11.474308811, 59.004137161)[0], 6);
});

test("stone in a machine: how full it is and what falls from it are read from its visual, and the heap in a tipping body holds as much as a level load", () => {
  // the two numbers come as every number a "3d" visual shows does, by the picture's names
  const machine: Visuals = { "3d": { body: "machine/tipper-truck", size: [8.71, 2.55, 3.13], shows: { speed: "ahead", full: "full", falls: "falls" } } };
  const says = shownOf({ name: "/truck", contains: [], of: "quarry/tipper-truck", variables: { at: { lon: 11.4748, lat: 59.0046, up: 0, turn: 250 }, ahead: 0, full: .62, falls: 840 } }, machine)!.says;
  expect(says.full).toBe(.62); expect(says.falls).toBe(840);
  // one that says neither is drawn with no stone and no fall
  expect(shownOf({ name: "/car", contains: [], variables: { at: { lon: 11.4748, lat: 59.0046 }, speed: 3 } }, CAR)!.says.full).toBeUndefined();
  // the page's own heap in a body of 58 by 24 squares, level at 0.62 m (in hundred-thousandths of a metre): as much as lies level, a quarter higher in the middle, half as high in the corners
  const n = 58, m = 24, level = 62_000, heights = new Int32Array(n * m); heapedIn(heights, n, m, level);
  expect(heights.reduce((sum, h) => sum + h, 0) / (n * m) / level).toBeCloseTo(1, 3);
  expect(heights[12 * n + 29]! / level).toBeCloseTo(1.25, 2); expect(heights[0]! / level).toBeCloseTo(.5, 1); expect(Math.min(...heights)).toBeGreaterThan(0);
  heapedIn(heights, n, m, 0); expect(Math.max(...heights)).toBe(0);
});

test("the page's heap in a tipping body: as before until the body is tipped past the slope the stone holds, then against the tail, as much as before", () => {
  // the library's truck: a body of 58 by 24 squares of 0.1 m, sides of 1 m, stone that holds 36 degrees; heights in hundred-thousandths of a metre
  const n = 58, m = 24, unit = 1e-5, side = 100_000, most = 1.25 * side, climbs = (tip: number) => (Math.tan(36 * Math.PI / 180) - Math.tan(tip * Math.PI / 180)) * .1 / unit;
  const sum = (h: Int32Array) => h.reduce((a, b) => a + b, 0), middle = (h: Int32Array) => { let at = 0; for (let y = 0; y < m; y++) for (let x = 0; x < n; x++) at += h[y * n + x]! * (x + .5); return at / sum(h) * .1; };
  const laid = (full: number, tip: number) => { const h = new Int32Array(n * m); slidIn(h, n, m, full * side, climbs(tip), most); return h; }, heap = (full: number) => { const h = new Int32Array(n * m); heapedIn(h, n, m, full * side); return h; };
  // level, and on the way up while the stone still holds: the same heap to the unit
  for (const full of [.2, .6, 1]) for (const tip of [0, 6, 12]) expect([full, tip, [...laid(full, tip)]]).toEqual([full, tip, [...heap(full)]]);
  // tipped to 45 degrees with the body half full: hardly any is lost, the front of the floor is bare, the tail holds more, and where stone lies under the most it falls towards the front
  const was = heap(.5), now = laid(.5, 45); expect(Math.abs(sum(now) - sum(was)) / sum(was)).toBeLessThan(.002); expect(middle(now)).toBeLessThan(middle(was) - 1);
  for (let y = 0; y < m; y++) { expect(now[y * n + n - 1]).toBe(0); expect(now[y * n]).toBeGreaterThan(was[y * n]!); for (let x = 1; x < n; x++) if (now[y * n + x]! > 0 && now[y * n + x - 1]! < most) expect(now[y * n + x]! - now[y * n + x - 1]!).toBeLessThanOrEqual(Math.ceil(climbs(45)) + 4); }
  // the further it is tipped, the nearer the tail; none higher than the most, and what has no room under it is not laid
  let before = Infinity; for (const tip of [20, 28, 36, 44, 50]) { const h = laid(.8, tip), at = middle(h); expect(at).toBeLessThanOrEqual(before + 1e-9); before = at; expect(Math.max(...h)).toBeLessThanOrEqual(most); expect(Math.min(...h)).toBeGreaterThanOrEqual(0); }
  const full = laid(1, 50); expect(sum(full)).toBeLessThan(sum(heap(1))); expect(Math.max(...full)).toBe(most);
  // an empty body holds nothing however it stands
  expect(Math.max(...laid(0, 45))).toBe(0);
  // what has run to the tail stays there while the body comes down, with less and less in it; stone that comes in, and an empty body, begin anew
  let slid = 0, held = 0; const tipped: number[] = []; for (const [level, tip] of [[50, 0], [50, .3], [48, .6], [30, .87], [28, .5], [27, 0], [27, 0], [40, 0], [40, .2], [0, .87], [0, .1]] as const) { slid = slidAt(slid, tip, level, held); held = level; tipped.push(slid); }
  expect(tipped).toEqual([0, .3, .6, .87, .87, .87, .87, 0, .2, .87, .1]);
});


test("a unit that names no body and is no car by its size is a box of its own, and its lamps are those its engine says", () => {
  // as a unit of the dispatch says it: wider and higher than a car, and a list of the names lit
  const UNIT: Visuals = { "3d": { size: [6.5, 2.2, 2.7], colour: "#1f6f8b", shows: { label: "label", speed: "goes at", body: "described-by", lamps: "lamps" } } };
  const unit = (more: Partial<Held>): Held => ({ name: "/exercise/a", of: "dispatch/unit", contains: [], at: { lon: 11.39, lat: 59.125 }, ...more });
  const truck = shownOf(unit({ variables: { "goes at": 15, lamps: ["head", "blue"] } }), UNIT)!, ambulance = shownOf(unit({ parameters: { "described-by": "emergency/emergency-ambulance" }, variables: { lamps: [] } }), UNIT)!;
  expect(truck.body).toBeUndefined(); expect(isBody(truck)).toBe(true); expect(truck).toMatchObject({ speed: 15, lamps: ["head", "blue"], colour: "#1f6f8b" });
  expect(ambulance).toMatchObject({ body: "emergency-ambulance", lamps: [] });
  // a car that tells no lamps says none: the page then lights what it can tell by itself; what is no list of names is not read
  expect(shownOf(unit({}), CAR)!.lamps).toBeUndefined(); expect(shownOf(unit({ variables: { lamps: "head" } }), UNIT)!.lamps).toBeUndefined(); expect(shownOf(unit({ variables: { lamps: ["head", 3] } }), UNIT)!.lamps).toEqual(["head"]);
  // no car by its width or its height alone; a car's size is a car
  const sized = (size: number[]) => isBody(shownOf(unit({}), { "3d": { size } })!);
  expect([sized([4.5, 1.8, 1.5]), sized([6.9, 2.1, 2]), sized([7.1, 1.8, 1.5]), sized([4.5, 2.2, 1.5]), sized([4.5, 1.8, 2.1])]).toEqual([false, false, true, true, true]);
  // an indicator is on for half of each blink, the other lamps for all of it; the blue lights flash by the body's own halves
  const at = (seconds: number) => [...shining(["head", "left", "blue"], seconds)];
  expect(at(0)).toEqual(["head", "left", "blue"]); expect(at(.4)).toEqual(["head", "blue"]); expect(at(.7)).toEqual(["head", "left", "blue"]); expect([...shining([], 3)]).toEqual([]);
});

test("visuals that come after the word: a session that stands is drawn without another answer, at the same moment", async () => {
  const UNIT: Visuals = { "3d": { size: [6.5, 2.2, 2.7], colour: "#1f6f8b", shows: { label: "label", speed: "goes at" } } }, held: Held = { name: "/exercise/truck-1", of: "dispatch/unit", contains: [], parameters: { label: "Truck 1" }, variables: { at: { lon: 11.39, lat: 59.12, turn: 0 } } };
  const watch: Watch = { is: "open", time: 12.34, components: new Map([[held.name, held]]), close() {} }; let told = () => {}, give = (_: Visuals) => {}, asked = 0;
  const line = { watch: async (_s: string, _r: string, t: () => void) => { told = t; return watch; }, visuals: () => { asked++; return new Promise<Visuals>((r) => { give = r; }); } } as unknown as Line;
  const words = new Words(line, .15, () => undefined); await words.open("s", "/desk"); told();
  // the one answer of a session that stands came before the visuals: nothing of it can be drawn yet
  expect(words.newest).toEqual({ time: 12.34, all: [] }); expect(asked).toBe(1);
  give(UNIT); await Promise.resolve(); await Promise.resolve();
  expect(words.newest?.time).toBe(12.34); expect(words.newest?.all.map((x) => [x.name, x.label, x.size])).toEqual([["/exercise/truck-1", "Truck 1", [6.5, 2.2, 2.7]]]); expect(asked).toBe(1);
  expect(words.between()?.b.all.length).toBe(1);
});

test("what a definition says for one sort of view stands in place of its parent's whole: a site with an empty 3d is not drawn", () => {
  const unit: Visuals = { "3d": { size: [6.5, 2.2, 2.7], colour: "#1f6f8b", shows: { label: "label", heading: "heading" } }, map: { mark: "dot" } };
  const site = visualsOver(unit, { "3d": {} }), truck = visualsOver(unit, { "3d": { size: [8.7, 2.55, 3.1] } });
  expect(site).toEqual({ "3d": {}, map: { mark: "dot" } }); expect(truck["3d"]).toEqual({ size: [8.7, 2.55, 3.1] }); expect(visualsOver(unit, undefined)).toEqual(unit); expect(visualsOver(undefined, { map: {} })).toEqual({ map: {} });
  const held: Held = { name: "/exercise/brekke-depot", of: "dispatch/depot", contains: [], parameters: { label: "Brekke depot" }, variables: { at: { lon: 11.3944, lat: 59.1229, turn: 0 } } };
  expect(shownOf(held, site)).toBeUndefined(); expect(shownOf(held, unit)?.size).toEqual([6.5, 2.2, 2.7]);
});

test("in another page's frame the page offers the session's own way alone, and the place's name is left out", () => {
  for (const framed of ["session=a&role=%2Fdesk&framed", "session=a&framed=", "framed&session=a"]) expect(inFrame(new URLSearchParams(framed))).toBe(true);
  for (const alone of ["session=a&role=%2Fdesk", "session=framed", ""]) expect(inFrame(new URLSearchParams(alone))).toBe(false);
  expect(waysShown(true, ["Walk", "Drive", "Fly"], "Ride (session)")).toEqual(["Ride (session)"]); expect(waysShown(false, ["Walk", "Drive", "Fly"], "Ride (session)")).toEqual(["Walk", "Drive", "Fly", "Ride (session)"]);
  // the name of the place is the element the visitor's page calls "here" (../page.html)
  expect(LEFT_OUT).toContain("#here"); expect(readFileSync(new URL("../page.html", import.meta.url), "utf8")).toContain('<div id="here"');
});

test("in a frame the page asks the page right round it who the person is, and reads the answer of that page at the addresses it is told alone", async () => {
  const site = "https://host.test", sites = ["https://host-two.test", site], proof = { proof: "p1", name: "visitor-7", until: 2_000_000 };
  const made = () => { const parent = { posted: [] as [unknown, string][], postMessage(m: unknown, to: string) { this.posted.push([m, to]); } }; let hears: ((e: { source: unknown; origin: string; data: unknown }) => void) | undefined, late: (() => void) | undefined, waits = 0;
    const w: Asking = { parent, addEventListener: (_n, h) => { hears = h; }, removeEventListener: (_n, h) => { if (hears === h) hears = undefined; }, setTimeout: (does, ms) => { late = does; waits = ms; return 0; } };
    return { w, parent, tell: (e: { source: unknown; origin: string; data: unknown }) => hears?.(e), late: () => late?.(), waits: () => waits, listens: () => hears !== undefined }; };
  // asked of that site alone, with the model's words; the answer of the page round it at that site is taken, and nobody listens after
  const a = made(), first = askAround(a.w, sites); expect(a.parent.posted).toEqual(sites.map((at) => [ASKS, at])); expect(ASKS).toEqual({ asks: "proof" }); expect(a.waits()).toBe(5000);
  a.tell({ source: {}, origin: site, data: proof }); a.tell({ source: a.parent, origin: "https://other.test", data: proof }); a.tell({ source: a.parent, origin: site, data: { proof: "p1" } }); expect(a.listens()).toBe(true);
  a.tell({ source: a.parent, origin: site, data: { ...proof, more: 1 } }); expect(await first).toEqual(proof); expect(a.listens()).toBe(false);
  // at either address it is asked and answered; a third one is not asked, and what it says is not read, nor what only begins or ends like one of the two
  for (const at of sites) { const c = made(), of = askAround(c.w, sites); for (const other of ["https://third.test", site + ".evil.test", "https://evil-host.test", "http://host.test", "null", ""]) c.tell({ source: c.parent, origin: other, data: { ...proof, name: "somebody else" } });
    expect(c.parent.posted.map(([, to]) => to)).toEqual(sites); expect(c.listens()).toBe(true); c.tell({ source: c.parent, origin: at, data: proof }); expect(await of).toEqual(proof); expect(c.listens()).toBe(false); }
  const third = made(), refused = askAround(third.w, sites); third.tell({ source: third.parent, origin: "https://third.test", data: proof }); third.late(); expect(await refused).toBeUndefined();
  // no answer in time: nothing, and the page says so and does not come in as another visitor (./line.ts)
  const b = made(), none = askAround(b.w, sites); b.late(); expect(await none).toBeUndefined(); expect(b.listens()).toBe(false);
  // a page round it that cannot be posted to
  expect(await askAround({ ...made().w, parent: { postMessage() { throw new Error("no"); } } }, sites)).toBeUndefined();
  for (const no of [undefined, null, 7, "p", {}, { proof: "p", name: "n" }, { proof: 1, name: "n", until: 2 }]) expect(givenIn(no)).toBeUndefined();
  // renewed at three quarters of its day, never sooner than in a minute or later than in eighteen hours
  expect(renewedIn(24 * 3600_000, 0)).toBe(18 * 3600); expect(renewedIn(4000_000, 0)).toBe(3000); expect(renewedIn(10_000, 0)).toBe(60); expect(renewedIn(0, 5000)).toBe(60);
});

test("in a frame the agent is the person at the page round it: the proof is held in the page alone, asked for anew when it is refused, and no role is given back", async () => {
  const sent: { url: string; auth: string | null; body: Record<string, unknown> }[] = [], stored: string[] = [], asked: string[] = []; let refuse = 0, n = 0;
  const g = globalThis as unknown as Record<string, unknown>, had = { fetch: g.fetch, location: g.location, localStorage: g.localStorage };
  g.location = { href: "https://design.test/worlds/norway/session.html", origin: "https://design.test", reload() { asked.push("reload"); } };
  g.localStorage = { getItem: () => null, setItem: (k: string) => { stored.push(k); }, removeItem: (k: string) => { stored.push(k); } };
  g.fetch = async (url: string, how: { headers?: Record<string, string>; body?: string }) => { sent.push({ url, auth: how.headers?.authorization ?? null, body: JSON.parse(how.body ?? "{}") }); if (refuse-- > 0) return new Response("{}", { status: 401 }); return new Response(JSON.stringify({ done: true, n: 1, time: 0 })); };
  try {
    const line = new Line("https://host.test/messages", "https://host.test/letting-in", async (site) => { asked.push(site); return { proof: `p${++n}`, name: "visitor-7", until: Date.now() + 24 * 3600_000 }; });
    await line.letIn(); expect(asked).toEqual(["https://host.test"]); expect(sent).toEqual([]);   // nothing is posted to /letting-in: this page does not come by itself
    expect((await line.request("s", undefined, "/train/cab", "take")).done).toBe(true); expect(sent.at(-1)).toMatchObject({ url: "https://host.test/messages", auth: "Bearer p1", body: { do: "request", action: "take" } });
    // refused once: asked anew of the page round it, and the message goes once more with the new proof
    refuse = 1; expect((await line.request("s", "/train/cab", "/train", "drive")).done).toBe(true); expect(asked).toEqual(["https://host.test", "https://host.test"]); expect(sent.slice(-2).map((x) => x.auth)).toEqual(["Bearer p1", "Bearer p2"]);
    // the role is the person's at the page round this one too: leaving is answered here and never sent
    const before = sent.length; expect((await line.request("s", undefined, "/train/cab", "leave")).done).toBe(true); expect(sent.length).toBe(before);
    expect(stored).toEqual([]); expect(asked).not.toContain("reload");
    // no answer from the page round it: it says so, and is let in by nobody
    const alone = new Line("https://host.test/messages", "https://host.test/letting-in", async () => undefined); await expect(alone.letIn()).rejects.toThrow(NOT_GIVEN); expect(sent.length).toBe(before);
  } finally { Object.assign(g, had); }
});

test("a type somebody kept for fewer is asked for through the session it is in, and what is for all is not", async () => {
  const asked: Record<string, unknown>[] = [], g = globalThis as unknown as Record<string, unknown>, had = { fetch: g.fetch, location: g.location };
  g.location = { href: "https://host.test/worlds/norway/session.html", origin: "https://host.test" };
  // a server that lets the kept type be seen only through the session "s", as the session server does for whoever may come in there
  const held: Record<string, unknown> = { "agent/one/red car#1": { of: "traffic/car#1", visuals: { map: { symbol: "red" } } }, "traffic/car#1": CAR_KEPT_OF };
  g.fetch = async (_url: string, how: { body?: string }) => { const m = JSON.parse(how.body ?? "{}") as Record<string, unknown>, name = String(m.name); if (m.do !== "look at definitions") return new Response(JSON.stringify({ done: true, seen: [] }));
    asked.push(m); return new Response(JSON.stringify(name.startsWith("agent/") && m.session !== "s" ? { done: false, because: "name", why: "There is no such definition for you." } : { done: true, seen: held[name] })); };
  try {
    const line = new Line("https://host.test/messages", "https://host.test/letting-in"), kept = "agent/one/red car#1";
    // in no session yet, and then in another one than the type is in: refused, and not asked for twice
    expect(await line.visuals(kept)).toBeUndefined(); await line.roles("other"); expect(await line.visuals(kept)).toBeUndefined(); expect(await line.visuals(kept)).toBeUndefined();
    expect(asked).toEqual([{ do: "look at definitions", name: kept }, { do: "look at definitions", name: kept, session: "other" }]);
    // in the session it is in: seen, over the visuals of what it is of; the refusals of before are forgotten, and what is for all names no session
    await line.roles("s"); asked.length = 0; expect(await line.visuals(kept)).toEqual({ ...CAR_KEPT_OF.visuals, map: { symbol: "red" } });
    expect(asked).toEqual([{ do: "look at definitions", name: kept, session: "s" }, { do: "look at definitions", name: "traffic/car#1" }]);
    // looked at again from the same session: nothing is asked for anew
    await line.roles("s"); await line.visuals(kept); await line.actions(kept); expect(asked).toHaveLength(2);
  } finally { Object.assign(g, had); }
});

test("the next one to go along with: those with a body of their own first, then the plain ones, each by name", () => {
  const all = [{ name: "/roads/car 7" }, { name: "/exercise/air-ambulance/air-1" }, { name: "/exercise/police/patrol-1", body: "patrol-car" }, { name: "/exercise/ambulance/amb-1", body: "ambulance" }], names = all.map((s) => s.name), first = bodied(all);
  expect([...first].sort()).toEqual(["/exercise/ambulance/amb-1", "/exercise/police/patrol-1"]);
  // a role that looks on begins with a vehicle one knows, not with a plain box that sorts before it
  expect(nextOf(names, undefined, false, first)).toBe("/exercise/ambulance/amb-1"); expect(nextOf(names, "/exercise/ambulance/amb-1", false, first)).toBe("/exercise/police/patrol-1");
  expect(nextOf(names, "/exercise/police/patrol-1", false, first)).toBe("/exercise/air-ambulance/air-1"); expect(nextOf(names, "/exercise/air-ambulance/air-1", false, first)).toBe("/roads/car 7");
  // after the last: the first again, or the view from above where the role has one
  expect(nextOf(names, "/roads/car 7", false, first)).toBe("/exercise/ambulance/amb-1"); expect(nextOf(names, "/roads/car 7", true, first)).toBeUndefined();
  // with nobody put first it is the order of the names, as before
  expect(nextOf(names, undefined)).toBe("/exercise/air-ambulance/air-1"); expect(nextOf(names, undefined, false, new Set())).toBe("/exercise/air-ambulance/air-1");
  // a role's view opens from a height meant for a map as well: above what this page can show it begins with a component
  expect(HIGHEST).toBeLessThan(8100); expect(HIGHEST).toBeGreaterThan(100);
});

test("what a release tells the page of its files is handed on whole, without the site of the sessions", () => {
  const told = { facts: "/maps/n", heights: "https://h.test", builder: "b.js", sets: { "halden-harbour.json": "halden-harbour.eca55c43eb.json" }, later: 7, sessions: "https://host.test", askedAt: ["https://host.test"] };
  expect(handedOn(told, 12, ["p"])).toEqual({ facts: "/maps/n", heights: "https://h.test", builder: "b.js", sets: { "halden-harbour.json": "halden-harbour.eca55c43eb.json" }, later: 7, level: 12, places: ["p"], told: false });
});

test("the eye on board is where the visual says a seat, at the other end and turned round while it goes stern first; without a seat the page chooses", () => {
  const FERRY: Visuals = { "3d": { size: [142.9, 20.7, 23.5], seat: { ahead: 1.6, right: .75, up: 21.6 }, shows: { heading: "heading", draught: "draught", astern: "astern" } } };
  const held = (astern: boolean) => ({ name: "/ferry", of: "sea/car-ferry", contains: [], parameters: { draught: 4.5 }, variables: { at: { lon: 10.4897, lat: 59.4112 }, heading: 149.3, astern } });
  expect(shownOf(held(false), FERRY)!.seat).toEqual({ ahead: 1.6, right: .75, up: 21.6, turned: false }); expect(shownOf(held(true), FERRY)!.seat!.turned).toBe(true);
  expect(shownOf(held(true), { "3d": { size: [142.9, 20.7, 23.5] } })!.seat).toBeUndefined();
});

test("what a unit sees near it is drawn as plain cars, each on its road, and one with no place is not", () => {
  const UNIT: Visuals = { "3d": { size: [5.9, 2.2, 2.7], shows: { near: "near" } } }, at = { lon: 11.39, lat: 59.125, turn: 90 };
  const held: Held = { name: "/amb-1", of: "dispatch/ambulance", contains: [], variables: { at, near: { list: [{ name: "/roads/car-1", at, speed: 9, on: "12:0", along: 4, lamps: ["head"] }, { name: "/roads/car-2", at: null, speed: 0 }] } } };
  expect(nearOf(held, UNIT).map((s) => [s.name, s.speed, s.on, s.lamps, isBody(s)])).toEqual([["/roads/car-1", 9, { road: "12:0", along: 4 }, ["head"], false]]);
  expect(nearOf({ ...held, variables: { at } }, UNIT)).toEqual([]);
  // One the role is told of by itself is drawn once, as it is told.
  const own = shownOf(held, UNIT)!, [car] = nearOf(held, UNIT);
  expect(withNear([own], [car!, car!]).map((s) => s.name)).toEqual(["/amb-1", "/roads/car-1"]); expect(withNear([{ ...car!, speed: 1 }], [car!]).map((s) => s.speed)).toEqual([1]);
});

test("where a unit goes is a place on the grid for the page's mark, and none where it is told nowhere", () => {
  const UNIT: Visuals = { "3d": { size: [5.9, 2.2, 2.7], shows: { "goes to": "goes to" } } }, at = { lon: 11.39, lat: 59.125 };
  const goes = (to: Data) => shownOf({ name: "/amb-1", of: "dispatch/ambulance", contains: [], variables: { at, "goes to": to } }, UNIT)!.to;
  expect(flatOf(goes({ to: "Kitchen", lon: 11.4, lat: 59.13 }))).toEqual(national(11.4, 59.13) as [number, number]); expect(goes(null)).toBeUndefined(); expect(goes({ to: "Contact 3" })).toBeUndefined(); expect(flatOf(undefined)).toBeUndefined();
});

test("a vessel whose visual shows its draught lies in the water and on no ground: its body at the water, a box its draught under it", () => {
  const FERRY: Visuals = { "3d": { body: "double-ended-car-ferry", size: [142.9, 20.7, 23.5], shows: { length: "length", speed: "speed", draught: "draught" } } };
  const held = { name: "/ferry", of: "sea/car-ferry", contains: [], parameters: { draught: 4.5, length: 142.9 }, variables: { at: { lon: 10.4897, lat: 59.4112 }, speed: 0 } };
  const s = shownOf(held, FERRY)!; expect(s.draught).toBe(4.5); expect(s.up).toBe(0);
  // the library's body has its floor at the waterline it was built for; a box has its floor at its keel
  expect(lyingIn(s, true)).toBe(WATER); expect(lyingIn(s, false)).toBe(WATER - 4.5); expect(WATER).toBe(0);
  // a draught that is shown and not told is none: at the water, never on the bed of the sea
  const bare = shownOf({ ...held, parameters: { length: 142.9 } }, FERRY)!; expect(bare.draught).toBe(0); expect(lyingIn(bare, false)).toBe(WATER);
  // one whose visual shows no draught lies on the ground as before, whatever its definition says of a draught
  const onLand: Visuals = { "3d": { size: [142.9, 20.7, 23.5], shows: { length: "length", speed: "speed" } } }, dry = shownOf(held, onLand)!; expect(dry.draught).toBeUndefined(); expect(lyingIn(dry, true)).toBeUndefined();
});

test("near where a machine goes its mark says the words its engine tells for there; farther off, and where none are told, how far it is", () => {
  const TRUCK: Visuals = { "3d": { size: [8.71, 2.55, 3.13], shows: { "goes to": "goes to" } } }, at = { lon: 11.474222, lat: 59.00436 };
  const goes = (to: Data) => shownOf({ name: "/truck", of: "quarry/tipper-truck", contains: [], variables: { at, "goes to": to } }, TRUCK)!.to, place = { lon: 11.474726, lat: 59.004665, to: "Tipping place" }, to = goes({ ...place, within: 12, there: "Tip here" })!;
  expect(saysAt({ east: to.east + 11, north: to.north }, to)).toBe("Tip here"); expect(saysAt({ east: to.east, north: to.north - 13 }, to)).toBeUndefined();
  // one without the other is neither: the mark is as before
  for (const less of [{}, { within: 12 }, { there: "Tip here" }, { within: 0, there: "Tip here" }] as Record<string, Data>[]) { const bare = goes({ ...place, ...less })!; expect(bare).toMatchObject({ east: to.east, north: to.north }); expect(saysAt(bare, bare)).toBeUndefined(); }
  expect(saysAt(to, undefined)).toBeUndefined();
});

test("what is heard of a machine: each voice follows the variable its definition names; a signal of its own, as a train's horn, is not this page's", () => {
  const LOADER: Visuals = { "3d": { size: [9.18, 3.4, 3.71] }, sound: { far: 150, shows: { beat: "beat", effort: "effort", rolls: "speed", slips: "slip", gravel: "stirs", knock: "touches", horn: "horn", back: "ahead" } } };
  const held: Held = { name: "/loader", of: "quarry/wheel-loader", contains: [], variables: { at: { lon: 11.4742046, lat: 59.0045531 }, beat: 40, effort: .5, speed: 7.2, slip: 0, stirs: 900, touches: 2, horn: 0, ahead: -2 } };
  expect(soundOf(held, LOADER)).toEqual({ far: 150, says: { beat: 40, effort: .5, rolls: 7.2, slips: 0, gravel: 900, knock: 2, horn: 0, back: -2 } }); expect(shownOf(held, LOADER)!.sound).toEqual(soundOf(held, LOADER)!);
  expect(soundOf(held, { sound: { label: "Horn", hertz: [370, 660], far: 1000, shows: { times: "horn", horn: "horn" } } })).toBeUndefined(); expect(soundOf(held, { "3d": { size: [9] } })).toBeUndefined(); expect(shownOf(held, { "3d": { size: [9] } })!.sound).toBeUndefined();
  // between two words the engine glides, and what is counted or on or off is as it was told last; a machine that rests gives a little and does not go back
  const was = { far: 150, says: { beat: 40, knock: 2, horn: 0, back: 1 } }, now = { far: 150, says: { beat: 60, knock: 3, horn: 1, back: -2 } };
  expect(readsAt(was, now, .5)).toMatchObject({ beat: 50, knock: 3, horn: 1, back: -2, gravel: 0 }); expect(readsAt(was, now, 3).beat).toBe(60); expect(readsAt(undefined, now, .5).beat).toBe(60);
  expect(readsAt(undefined, { far: 150, says: { back: -.01 } }, 1).back).toBe(0);
});

test("who is heard: the machine one sits in as its driver hears it, the others more faintly the farther off, from their own side, and none from `far` on", () => {
  for (let off = 0, last = 1; off <= 160; off += 5) { const loud = loudAt(off, 150); expect(loud).toBeLessThanOrEqual(last); last = loud; } expect(loudAt(0, 150)).toBeLessThan(1); expect(loudAt(20, 150)).toBeGreaterThan(.2); expect(loudAt(149, 150)).toBeGreaterThan(0); expect(loudAt(150, 150)).toBe(0);
  const at = (name: string, east: number, north: number, sounds = true): Shown => ({ name, place: { east, north, yaw: 0 }, speed: 0, length: 9, size: [9, 3, 3], middle: 0, up: 0, says: {}, ...(sounds ? { sound: { far: 150, says: { beat: 40 } } } : {}) });
  const heard = (all: Shown[], inside?: string) => { const w = { time: 1, all }; return heardOf({ a: w, b: w, part: 0 }, inside, [0, 2, 0], [0, 2, -10], (s) => [s.place.east, 2, -s.place.north]); };
  // who looks north has the east on the right
  const [loader, truck, ...none] = heard([at("/truck", 30, 0), at("/loader", 0, 0), at("/heap", 5, 5, false), at("/far", 0, 400)], "/loader");
  expect(loader).toMatchObject({ name: "/loader", loud: 1, side: 0 }); expect(truck!.name).toBe("/truck"); expect(truck!.loud).toBeWithin(.1, .5); expect(truck!.side).toBeCloseTo(.8, 6); expect(none).toEqual([]);
  expect(heard([at("/truck", -30, 0)])[0]!.side).toBeCloseTo(-.8, 6); expect(heard([at("/truck", 0, 30)])[0]!.side).toBeCloseTo(0, 6);
  // from behind it one is outside: it is heard as any other
  expect(heard([at("/loader", 0, 12)])[0]!.loud).toBeLessThan(.7);
  const many = heard(Array.from({ length: 7 }, (_, k) => at(`/m${k}`, 20 + 10 * k, 0))); expect(many.map((n) => n.name)).toEqual(["/m0", "/m1", "/m2", "/m3"]); expect(HEARD_AT_ONCE).toBe(4);
});

test("from above the eye looks down at half a right angle or as steeply as the role says, from farther off where the picture is narrow, and never from beyond what the page can show", () => {
  const is = ({ high, south }: { high: number; south: number }, up: number, back: number) => { expect(high).toBeCloseTo(up, 6); expect(south).toBeCloseTo(back, 6); };
  is(overlooking(70, 16 / 9), 70, 70); is(overlooking(70, 1), 70, 70); is(overlooking(70, .5), 140, 140); is(overlooking(70, 1, undefined, 2), 140, 140);
  for (const down of [undefined, 60, 90]) { const { high, south } = overlooking(HIGHEST, .5, down); expect(Math.hypot(high, south)).toBeCloseTo(HIGHEST, 6); }
  // straight down it is as good as over the point, and still has the north at the top; one that says less than a look from above is held at the least
  const over = overlooking(400, 16 / 9, 90); expect(over.high).toBeCloseTo(400, 6); expect(over.south).toBeWithin(1, 10); expect(overlooking(70, 1, 0)).toEqual(overlooking(70, 1, 20));
  // the quarry's supervisor: the heap, the tipping place, both machines and the road between them lie in the picture, in a wide page and in a narrow pane. Metres east and north of the point the view opens above
  const seen = (aspect: number, [e, n]: readonly [number, number]) => { const s = overlooking(70, aspect).high, half = Math.tan(25 * Math.PI / 180), deep = (s + n + s) / Math.SQRT2; return [e / deep / half / aspect, (s + n - s) / Math.SQRT2 / deep / half].map(Math.abs); };
  for (const aspect of [16 / 9, 1, .6]) for (const p of [[-11, 4], [-10, -18], [35, -30], [35, 21], [18, -11], [19, 16], [-24, -24], [24, 24]] as const) for (const x of seen(aspect, p)) expect(x).toBeLessThan(1);
});
