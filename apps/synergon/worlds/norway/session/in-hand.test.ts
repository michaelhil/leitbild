// The handle of a train of a session in a person's hands, without a page and without a server: the hand a visual binds to an action, where a step
// puts it, what a role that may put it asks of the session, what stands on the screens, and what a role that only rides reads.
import { expect, test } from "bun:test";
import { InHand, standsAt, stepped } from "./in-hand.ts"; import type { Joined } from "./join.ts"; import type { Acts, Answer, Data, Held, Line, Message, Use, Visuals } from "./line.ts"; import { hourOf, screensOf } from "./screens.ts"; import { drivenOf, handleOf, handsOf } from "./visual.ts";
type Named<T> = { readonly [name: string]: T };

const SHOWS = { label: "label", speed: "speed", sight: "sight", handle: "handle", allowed: "speed allowed", "next speed": "next speed", "main signal": "main signal", "distant signal": "distant signal", "next station": "next station", "train stop": "train stop", vigilance: "vigilance", said: "devices say" };
const TRAIN: Visuals = { "3d": { body: "railway/electric-regional-train", size: [105.5, 3.2, 4.3], action: "set handle", hands: { handle: "notch" }, shows: SHOWS } };
const MEANS = "5 full power, 0 rolling, -5 full brake, -6 the emergency brake";
const ACTS: Named<Acts> = { "set handle": { with: { notch: { sort: "number", limits: [-6, 5], "one of": [-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5], means: MEANS } } }, "press awake": {}, "release brake": {}, "change ends": {}, say: { with: { text: { sort: "text" } } } };
const STANDS: Use["variables"] = { speed: 0, handle: -3, "speed allowed": 40, "next speed": { speed: 50, "to go": 200 }, "main signal": { label: "Oslo S S17", kind: "exit", aspect: "proceed", size: .2 }, "distant signal": null, "next station": { station: "Ski", "to go": 22400, stops: true, last: false, due: null }, "train stop": "quiet", vigilance: "quiet", "devices say": "The signal is clear." };
const JOINED = { session: "s", cab: "/train-1/cab", vehicle: "/train-1", kind: "line", at: { east: 0, north: 0, turn: 0 } } as Joined;
const held = (variables: Use["variables"]): Held => ({ name: "/train-1", of: "rail/train", variables, contains: [] });
/** A session that holds one train: it answers a look with what the role may request, and writes down every request. `answers`: what it says to each. */
function session(may: readonly string[], answers: (action: string, sent?: Named<unknown>) => Answer = () => ({ done: true, told: "Done." }), day: { date?: string } = {}) {
  const asked: { action: string; sent?: Named<unknown> }[] = [], looks = { atAll: 0 };
  const line = {
    send: async (m: Message): Promise<Answer> => m.component === "/" ? (looks.atAll++, { done: true, seen: { name: "/", session: { time: 0, speed: 1, ...day } } }) : ({ done: true, seen: { name: m.component, of: "rail/train", "may be requested": may, variables: { handle: -3 } } }),
    visuals: async () => TRAIN, actions: async () => ACTS,
    request: async (_s: string, _from: string | undefined, _c: string, action: string, sent?: Named<unknown>): Promise<Answer> => { asked.push({ action, ...(sent ? { sent } : {}) }); return answers(action, sent); },
  } as unknown as Line;
  return { line, asked, looks, day };
}
/** Until every request under way is answered. */ const settled = async () => { for (let k = 0; k < 20; k++) await Promise.resolve(); };

test("a visual binds a hand that stays where it is put to an action, and the action says its steps and what they mean; such an action is not driven with wheel and go", () => {
  expect(handleOf(TRAIN, ACTS)).toEqual({ action: "set handle", sends: "notch", steps: [-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5], means: MEANS });
  expect(drivenOf(TRAIN)).toBe(false);
  // a car's action is driven with the two hands, named or not; it has no handle
  const car: Visuals = { "3d": { size: [4.5, 1.8, 1.5], action: "steer" } }, truck: Visuals = { "3d": { size: [8, 2.5, 3], action: "steer", hands: { wheel: "turn", go: "go" } } };
  expect([drivenOf(car), drivenOf(truck), drivenOf({ "3d": { size: [4, 2, 1] } })]).toEqual([true, true, false]); expect(handsOf(truck)).toEqual({ wheel: "turn", go: "go" });
  expect(handleOf(car, { steer: { with: { wheel: {}, go: {} } } })).toBeUndefined();
  // an action that says no steps, or one, gives no handle; nor does a visual whose action is not known
  expect(handleOf(TRAIN, { "set handle": { with: { notch: { limits: [-6, 5] } } } })).toBeUndefined(); expect(handleOf(TRAIN, { "set handle": { with: { notch: { "one of": [0] } } } })).toBeUndefined(); expect(handleOf(TRAIN, undefined)).toBeUndefined();
});

test("a press is one step to the next; a key held on stops at 0 and one step before either end", () => {
  const word = handleOf(TRAIN, ACTS)!;
  expect([stepped(word, -3, 1), stepped(word, 5, 1), stepped(word, 0, -1), stepped(word, -5, -1), stepped(word, -6, -1), stepped(word, -6, 1), stepped(word, 4, 1)]).toEqual([-2, undefined, -1, -6, undefined, -5, 5]);
  expect([stepped(word, -2, 1, true), stepped(word, -1, 1, true), stepped(word, 0, 1, true), stepped(word, 3, 1, true), stepped(word, 4, 1, true), stepped(word, 1, -1, true), stepped(word, 0, -1, true), stepped(word, -4, -1, true), stepped(word, -5, -1, true)]).toEqual([-1, 0, undefined, 4, undefined, 0, undefined, -5, undefined]);
  expect([5, 0, -3, -6].map((at) => standsAt(word, at))).toEqual([1, 0, -.5, -1]);
});

test("a role that may put the handle has it in its hands: each step is one request with the step, counted on from the last asked for while one is under way, and the train's own actions have keys", async () => {
  const { line, asked } = session(["set handle", "press awake", "release brake", "change ends", "say"], (action) => action === "release brake" ? { done: false, why: "No brake of 101 is held by force.", instead: "Drive on." } : { done: true, told: action === "press awake" ? "Awake button of 101." : "Done." });
  const hand = await InHand.open(line, JOINED), train = held(STANDS);
  expect(hand.mine).toBe(true);
  expect(hand.handle(train)).toEqual({ at: -.5, says: "-3", means: MEANS, keys: [{ id: "does 1", label: "Press awake", key: "KeyG" }, { id: "does 2", label: "Release brake", key: "KeyH" }, { id: "does 3", label: "Change ends", key: "KeyJ" }] });
  // two presses before the first is answered: the second goes on from the first; a held key adds nothing while a request is under way
  hand.asks("up", train); hand.asks("up", train); hand.asks("up", train, true); expect(hand.handle(train)!.says).toBe("-1"); await settled();
  expect(asked).toEqual([{ action: "set handle", sent: { notch: -2 } }, { action: "set handle", sent: { notch: -1 } }]);
  // the last step done stands until the train says where its handle is; then what the train tells stands
  expect(hand.handle(train)!.says).toBe("-1"); expect(hand.handle(held({ ...STANDS, handle: -1 }))!.says).toBe("-1"); expect(hand.handle(held({ ...STANDS, handle: 0 }))).toMatchObject({ at: 0, says: "0" });
  // held on from the full brake nothing more is asked; a press of its own is the emergency brake
  const braked = held({ ...STANDS, handle: -5 }); hand.asks("down", braked, true); await settled(); expect(asked.length).toBe(2); hand.asks("down", braked); await settled(); expect(asked.at(-1)).toEqual({ action: "set handle", sent: { notch: -6 } });
  // what the devices say stands until a hand's request is answered; the answer then stands for a while
  expect(hand.said(train)).toBe("The signal is clear.");
  hand.asks("does 1", train); await settled(); expect(asked.at(-1)).toEqual({ action: "press awake" }); expect(hand.said(train)).toBe("Awake button of 101.");
  hand.asks("does 2", train); await settled(); expect(hand.said(train)).toBe("No brake of 101 is held by force. Drive on.");
});

test("a step that is refused is said, what was asked behind it is not sent, and the hand is back at what the train tells", async () => {
  const { line, asked } = session(["set handle"], () => ({ done: false, why: "101 is not on the line yet.", instead: "Wait until it comes." })), hand = await InHand.open(line, JOINED), train = held(STANDS);
  hand.asks("up", train); hand.asks("up", train); await settled();
  expect(asked).toEqual([{ action: "set handle", sent: { notch: -2 } }]); expect(hand.handle(train)!.says).toBe("-3"); expect(hand.said(train)).toBe("101 is not on the line yet. Wait until it comes.");
});

test("the screens are laid out from what the visual follows: how it runs on the left, the signals and the next stop on the right, and a device that is not quiet flashes", () => {
  const of = (v: Use["variables"]) => (what: string): Data | undefined => { const name = (SHOWS as Named<string>)[what]; return name === undefined ? undefined : v?.[name]; };
  expect(screensOf(of(STANDS))).toEqual([
    [{ says: "Speed", is: "0 km/h", more: "Handle -3" }, { says: "Allowed", is: "40 km/h", more: "50 in 0.2 km" }],
    [{ says: "Main signal Oslo S S17", is: "Proceed", lamps: { colours: ["green", "red", "green"], lit: "ldl" } }, { says: "Stop at", is: "Ski", more: "22.4 km" }],
  ]);
  const fast = screensOf(of({ ...STANDS, speed: 63.4, handle: 4, "next speed": null, "main signal": { label: "Ski A", kind: "entry", aspect: "stop", size: .5 }, "distant signal": { label: "Ski A", aspect: "expect-stop" }, "next station": { station: "Ski", "to go": 60, stops: false, last: true }, "train stop": "warns", vigilance: "brakes" }))!;
  // the device that is not quiet is said beside the speed too, where it is in sight without looking down: the one that brakes first, else the vigilance device
  expect(fast[0]).toEqual([{ says: "Speed", is: "63 km/h", more: "Vigilance brakes", warns: true, marked: true }, { says: "Allowed", is: "40 km/h" }, { says: "Train stop", is: "Warns", marked: true, flashes: true }, { says: "Vigilance", is: "Brakes", marked: true, flashes: true }]);
  expect([{ "train stop": "brakes", vigilance: "warns" }, { "train stop": "slows", vigilance: "warns" }, { "train stop": "warns", vigilance: "quiet" }].map((d) => screensOf(of({ ...STANDS, ...d }))![0][0]!.more)).toEqual(["Train stop brakes", "Vigilance warns", "Train stop warns"]);
  // an entry signal's red blinks; the lamps of a distant signal blink
  expect(fast[1]).toEqual([{ says: "Main signal Ski A", is: "Stop", lamps: { colours: ["green", "red", "green"], lit: "dbd" } }, { says: "Distant signal for Ski A", is: "Expect stop", lamps: { colours: ["yellow", "green"], lit: "bd" } }, { says: "Drive through", is: "Ski", more: "here" }]);
  expect(screensOf(of({ ...STANDS, "next station": { station: "Halden", "to go": 20, stops: true, last: true } }))![1].at(-1)).toEqual({ says: "Arrived at", is: "Halden", more: "here" });
  // a body whose visual follows none of them has dark screens, and a row is there only where its variable is followed
  expect(screensOf(() => undefined)).toBeUndefined(); expect(screensOf((what) => what === "speed" ? 12 : undefined)).toEqual([[{ says: "Speed", is: "12 km/h" }], []]);
});

test("a role that only rides has no handle and asks nothing; it reads the same screens, the same sentence and where the handle stands", async () => {
  const { line, asked } = session([]), hand = await InHand.open(line, { ...JOINED, cab: "/train-1/seat" }), train = held({ ...STANDS, handle: 4, "devices say": "Press awake, or the train brakes." });
  expect(hand.mine).toBe(false); expect(hand.handle(train)).toBeUndefined(); expect(hand.lever(train)).toBe(.8);
  for (const does of ["up", "down", "does 1"]) hand.asks(does, train); await settled(); expect(asked).toEqual([]);
  expect(hand.desk(train)![0][0]).toEqual({ says: "Speed", is: "0 km/h", more: "Handle 4" });
  // a signal that is not in sight has no row
  expect(hand.desk(train)![1].map((r) => r.is)).toEqual(["Proceed", "Ski"]); expect(hand.desk(held({ ...STANDS, "main signal": null, "next station": null }))![1]).toEqual([]);
  // while the devices say nothing, nothing stands over the picture; a train that is not told yet shows nothing
  expect(hand.said(held({ ...STANDS, "devices say": null }))).toBe(""); expect(hand.desk(undefined)).toBeUndefined(); expect(hand.said(undefined)).toBe(""); expect(hand.lever(undefined)).toBe(0);
});

test("a time of the session is written as an hour in the zone its day says, with the day where that is another, and the year where that is another", () => {
  const date = "2026-12-27T07:00:00+01:00", at = 3600 + 14 * 60 + 5;
  expect(hourOf(at, 100, date)).toBe("08:14:05"); expect(hourOf(at, 86_400 + 100, date)).toBe("27 Dec 08:14:05"); expect(hourOf(at, 5 * 86_400 + 100, date)).toBe("27 Dec 2026 08:14:05");
  // a day after the day now is written too; and the day is the zone's: half past eleven at night there is the 27th, though it is the same day in London
  expect(hourOf(86_400 + at, 100, date)).toBe("28 Dec 08:14:05"); expect(hourOf(3600, 0, "2026-12-27T23:30:00+01:00")).toBe("28 Dec 00:30:00"); expect(hourOf(3600, 0, "2026-12-27T22:30:00Z")).toBe("23:30:00");
  expect(hourOf(600, 0, "2027-01-12T07:00:00-03:30")).toBe("07:10:00");
  // a scenario without a day counts from its start
  expect(hourOf(8 * 3600 + 14 * 60 + 5, 0)).toBe("08:14:05"); expect(hourOf(3 * 86_400 + 8 * 3600 + 14 * 60 + 5.7, 0)).toBe("3 d 08:14:05");
});

test("the hour a train is due at its next station is written by the session's day, which one look at the scenario tells: when the page opens, and again when the time goes back", async () => {
  const { line, looks, day } = session([], undefined, { date: "2026-09-03T12:00:00.000Z" }), hand = await InHand.open(line, { ...JOINED, cab: "/train-1/seat" });
  const due = held({ ...STANDS, "next station": { station: "Ski", "to go": 22400, stops: true, last: false, due: 1265 } }), row = (time?: number) => hand.desk(due, time)![1].at(-1)!.says;
  expect(looks.atAll).toBe(1); expect(row(60)).toBe("Stop at, due 12:21:05"); expect(row(86_400)).toBe("Stop at, due 3 Sep 12:21:05");
  // without the time now no hour is written; a station without a due hour has none
  expect(row()).toBe("Stop at"); expect(hand.desk(held(STANDS), 86_400)![1].at(-1)!.says).toBe("Stop at");
  // time goes on: no look. The session is told an earlier time, as when it is started again from a save: one look, and the day it tells then counts
  row(90_000); expect(looks.atAll).toBe(1); delete day.date; row(30); await settled(); expect(looks.atAll).toBe(2); expect(row(40)).toBe("Stop at, due 00:21:05"); expect(looks.atAll).toBe(2);
});
