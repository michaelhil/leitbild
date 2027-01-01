// A train of a session in a person's hands, without a page and without a server: where its handle stands, what a role that may drive it asks of the session, what stands on the screens, and what a role that only rides reads.
import { expect, test } from "bun:test";
import { InHand, standsAt } from "./in-hand.ts"; import type { Joined } from "./join.ts"; import type { Acts, Answer, Data, Held, Line, Message, Use, Visuals } from "./line.ts"; import { hourOf, screensOf } from "./screens.ts"; import { handleOf } from "./visual.ts";
type Named<T> = { readonly [name: string]: T };

const SHOWS = { label: "label", speed: "speed", sight: "sight", handle: "handle", allowed: "speed allowed", "next speed": "next speed", "main signal": "main signal", "distant signal": "distant signal", "next station": "next station", "train stop": "train stop", vigilance: "vigilance", said: "devices say" };
const TRAIN: Visuals = { "3d": { body: "railway/electric-regional-train", size: [105.5, 3.2, 4.3], shows: SHOWS } };
const MEANS = "5 full power, 0 rolling, -5 full brake, -6 the emergency brake";
const ACTS: Named<Acts> = { "set handle": { with: { notch: { sort: "number", limits: [-6, 5], "one of": [-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5], means: MEANS, lever: { "-6": "own 4" } } } }, drive: { with: { go: { sort: "number", limits: [-1, 1], "springs to": 0, lever: "go", label: "Speed", says: ["Go slower", "Go faster"], means: "" }, brake: { sort: "number", limits: [0, 1], "springs to": 0, lever: "brake", label: "Brake", means: "" } } },
  "press awake": { lever: "own 1" }, "release brake": { lever: "own 2" }, "change ends": { lever: "own 3" }, say: { with: { text: { sort: "text", means: "" } } } } as unknown as Named<Acts>, MAY = Object.keys(ACTS);
const STANDS: Use["variables"] = { speed: 0, handle: -3, "speed allowed": 40, "next speed": { speed: 50, "to go": 200 }, "main signal": { label: "Oslo S S17", kind: "exit", aspect: "proceed", size: .2 }, "distant signal": null, "next station": { station: "Ski", "to go": 22400, stops: true, last: false, due: null }, "train stop": "quiet", vigilance: "quiet", "devices say": "The signal is clear." };
const JOINED = { session: "s", cab: "/train-1/cab", vehicle: "/train-1", kind: "line", at: { east: 0, north: 0, turn: 0 } } as Joined;
const held = (variables: Use["variables"]): Held => ({ name: "/train-1", of: "rail/train", variables, contains: [] });
/** A session that holds one train: it answers a look with what the role may request, and writes down every request. `answers`: what it says to each. */
function session(may: readonly string[], answers: (action: string, sent?: Named<unknown>) => Answer = () => ({ done: true, told: "Done." }), day: { date?: string } = {}) {
  const asked: { action: string; sent?: Named<unknown> }[] = [], open: { action: string; sent: Named<unknown>[]; over: boolean }[] = [], looks = { atAll: 0 };
  const line = {
    send: async (m: Message): Promise<Answer> => m.component === "/" ? (looks.atAll++, { done: true, seen: { name: "/", session: { time: 0, speed: 1, ...day } } }) : ({ done: true, seen: { name: m.component, of: "rail/train", "may be requested": may, variables: { handle: -3 } } }),
    visuals: async () => TRAIN, actions: async () => ACTS, kinds: async () => new Map([["rail/train", {}]]),
    hold: (_s: string, _f: string, _c: string, action: string, sent: Named<unknown>) => { const one = { action, sent: [sent], over: false }; open.push(one); return { change: (now: Named<unknown>) => { one.sent.push(now); }, close: () => { one.over = true; } }; },
    request: async (_s: string, _from: string | undefined, _c: string, action: string, sent?: Named<unknown>): Promise<Answer> => { asked.push({ action, ...(sent ? { sent } : {}) }); return answers(action, sent); },
  } as unknown as Line;
  return { line, asked, held: open, looks, day };
}
/** Until every request under way is answered. */ const settled = async () => { for (let k = 0; k < 20; k++) await Promise.resolve(); };

test("the steps a handle goes through, and what they mean, are those of the action that puts it; one that takes no several numbers has none", () => {
  expect(handleOf(ACTS)).toEqual({ steps: [-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5], means: MEANS });
  expect([5, 0, -3, -6].map((at) => standsAt(handleOf(ACTS)!, at))).toEqual([1, 0, -.5, -1]);
  expect(handleOf({ drive: ACTS.drive!, "press awake": { means: "" } })).toBeUndefined(); expect(handleOf({ "set handle": { means: "", with: { notch: { sort: "number", "one of": [0], means: "" } } } })).toBeUndefined(); expect(handleOf(undefined)).toBeUndefined();
});

test("a role that may drive the train has its levers in its hands: what goes back by itself is a request held open, every other one request; the handle stands where the train says", async () => {
  const { line, asked, held: open } = session(MAY, (action) => action === "release brake" ? { done: false, why: "No brake of 101 is held by force.", instead: "Drive on." } : { done: true, told: action === "press awake" ? "Awake button of 101." : "Done." });
  const hand = await InHand.open(line, JOINED), train = held(STANDS), feels = (at: Named<number>, now: number) => hand.levers!.feels(at, now); expect(hand.mine).toBe(true);
  // the table of the bar: each lever by its word, with what the definition says it does, and the keys of a train before those of every machine
  const table = hand.levers!.controls, by = (signal: string) => table.find((c) => c.signal === signal)!;
  expect(table.map((c) => c.signal)).toEqual(["lever go", "lever brake", "lever own 1", "lever own 2", "lever own 3", "lever own 4", "camera-round", "camera-up"]);
  expect(by("lever go")).toMatchObject({ from: -1, ends: ["Go slower", "Go faster"] }); expect(by("lever go").by).toEqual([["KeyS", "axis1"], ["KeyW", "-axis1"]]); expect(by("lever brake").by[1]).toContain("Space"); expect(by("lever own 1").by[1]).toContain("KeyQ"); expect(by("camera-up").by[1]).toContain("ArrowUp");
  expect(hand.handle(train)).toMatchObject({ at: -.5, says: "-3", means: MEANS, keys: [] }); expect(hand.handle(held({ ...STANDS, handle: 0 }))).toMatchObject({ at: 0, says: "0" });
  // laid on, moved on and let go is one request; while the brake is held nothing goes
  feels({ "lever go": .5 }, 0); feels({ "lever go": 1 }, 10); feels({ "lever go": 1 }, 50); feels({ "lever go": 1, "lever brake": 1 }, 60); feels({}, 70);
  expect(open.map(({ action, over }) => [action, over])).toEqual([["drive", true]]); expect(open[0]!.sent.slice(0, 3)).toEqual([{ go: .5 }, { go: 1 }, { brake: 1 }]); expect(asked).toEqual([]);
  // what the devices say stands until a request is answered; the answer then stands for a while
  expect(hand.said(train)).toBe("The signal is clear."); feels({ "lever own 1": 1 }, 100); feels({ "lever own 1": 1 }, 200); await settled(); expect(asked).toEqual([{ action: "press awake" }]); expect(hand.said(train)).toBe("Awake button of 101.");
  feels({ "lever own 2": 1 }, 300); await settled(); expect(hand.said(train)).toBe("No brake of 101 is held by force. Drive on.");
  feels({}, 400); feels({ "lever own 4": 1 }, 500); await settled(); expect(asked.at(-1)).toEqual({ action: "set handle", sent: { notch: -6 } });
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
  expect(hand.levers).toBeUndefined(); expect(asked).toEqual([]);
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
