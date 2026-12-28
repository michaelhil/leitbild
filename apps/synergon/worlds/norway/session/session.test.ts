// What the page makes of a session's answers, without a page and without a server: an answer laid over what is held, the place a look tells on this
// page's grid, what a "3d" visual lets it draw, and which moment it draws.
import { expect, test } from "bun:test";
import { national } from "../../../packages/ground/frame.ts";
import { createMoment } from "./between.ts"; import { allIn, laidOver, type Held, type Use, type Visuals } from "./line.ts"; import { northAt, placeOf } from "./place.ts"; import { actionOf, bodyOf, isBody, momentOf, roadsOf, shownOf } from "./visual.ts";

const CAR: Visuals = { "3d": { size: [4.5, 1.8, 1.5], colour: "#1f6f8b", steps: .1, action: "steer", shows: { length: "length", label: "label", speed: "speed" } }, map: { symbol: "car" } };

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
  expect(actionOf(CAR)).toBe("steer"); expect(actionOf({ "3d": { size: [1, 1, 1] } })).toBeUndefined();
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
