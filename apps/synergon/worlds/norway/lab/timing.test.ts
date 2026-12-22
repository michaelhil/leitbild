// Where a go's seconds went (./timing.ts), from made-up marks whose answer is known.
import { expect, test } from "bun:test";
import type { Ev } from "../trace.ts"; import { biggest, frameFigures, middle, partsOf, timingOf } from "./timing.ts";

const G = 1_000_000;   // the go's start on the marks' clock
const go: Ev[] = [
  { k: "go.start", s: G, e: G }, { k: "world.make", s: G, e: G + 1500 }, { k: "textures", s: G - 500, e: G + 1000 }, { k: "world.textures", s: G + 1600, e: G + 1640 }, { k: "go.world", s: G, e: G + 1500 },
  // builder 0: a square (facts, then its making, which waits 500 ms for heights, then its plan, pack and send), then two pieces
  { k: "open.facts", s: G + 1600, e: G + 1700, sq: "1/2", by: 0 }, { k: "open.heights", s: G + 1700, e: G + 2200, sq: "1/2", by: 0 },
  { k: "make", s: G + 1700, e: G + 3700, sq: "1/2", by: 0, x: { survey: 600, "roads+houses": 900, plants: 500 } }, { k: "open.plan", s: G + 3700, e: G + 4000, sq: "1/2", by: 0 },
  { k: "open", s: G + 1600, e: G + 4100, sq: "1/2", by: 0 }, { k: "net.height", s: G + 1700, e: G + 2100, n: 1000, by: 0 }, { k: "net.height", s: G + 1800, e: G + 2200, n: 1000, by: 0 },
  { k: "piece", s: G + 4200, e: G + 4400, n: 2, by: 0, x: { houses: 150, land: 30, pack: 20 } }, { k: "send.piece", s: G + 4400, e: G + 4410, by: 0 },
  { k: "piece", s: G + 4500, e: G + 4550, n: 1, by: 0 },
  { k: "go.spot", s: G, e: G + 4100 }, { k: "go.begun", s: G, e: G + 4150 }, { k: "go.framed", s: G, e: G + 4700 }, { k: "draw", s: G + 4700, e: G + 5000 }, { k: "go.first", s: G, e: G + 5000 },
  // after the first picture: a far piece
  { k: "piece", s: G + 6000, e: G + 6004, n: 0, by: 0 },
];

test("the figures of a go: first picture, settled, the steps before it, and its parts", () => {
  const t = timingOf([{ k: "go.start", s: G - 9000, e: G - 9000 }, ...go], G + 8000);   // only the last go counts
  expect(t.firstPicture).toBe(5); expect(t.settled).toBe(8);
  expect(t.steps).toEqual({ "make the world": 1.5, "the square under the spot stands": 2.6, "the way begins": .05, "everything in view stands at its detail": .55, "first draw": .3 });
  expect(t.toFirst.builders).toEqual({ "squares: make": 1.5, "make: roads+houses": .9, "make: plants": .5, "squares: plan": .3, "squares: pack and send": .1, "pieces: level 2": .2, "piece: houses": .15, "piece: land": .03, "piece: pack": .02, "pieces: level 1": .05, "pieces: send": .01 });
  expect(t.toFirst.wall).toEqual({ "squares: heights": .5, "height tiles: fetch": .5, "squares: facts": .1, "textures: painted beside the page": 1 });   // the two fetches overlap: 1700 to 2200
  expect(t.toFirst.page).toEqual({ world: 1.5, draw: .3, "textures: to the graphics card": .04 }); expect(t.toFirst.busy).toEqual([.43]);   // 1.5 + .3 + .1 + .2 + .05 + .01 = 2.16 of 5 s
  expect(t.firstToSettled!.builders).toEqual({ "pieces: level 0": .004 });
  expect(t.squares).toEqual({ beforeFirst: 1, all: 1 }); expect(t.pieces).toEqual({ beforeFirst: [0, 1, 1], all: [1, 1, 1] }); expect(t.heightTiles).toBe(2);
  expect(biggest(t)).toEqual([["make squares", 1.9], ["world", 1.5], ["first draw", .3]]);
});

test("not settled yet: no settled figure and nothing after the first picture; no go or no first picture is said", () => {
  const t = timingOf(go); expect(t.settled).toBeNull(); expect(t.firstToSettled).toBeNull();
  expect(() => timingOf(go.filter((e) => e.k !== "go.start"))).toThrow("no go"); expect(() => timingOf(go.filter((e) => e.k !== "go.first"))).toThrow("first picture");
});

test("an event that lies across the window's edge counts for its part inside", () => {
  const p = partsOf([{ k: "piece", s: 0, e: 100, n: 1, by: 1, x: { houses: 60 } }], 50, 150); expect(p.builders).toEqual({ "pieces: level 1": .05, "piece: houses": .03 }); expect(p.busy).toEqual([.5]);
});

test("frame figures: middle, 95th percentile, worst, count", () => {
  const gaps = [...Array.from({ length: 95 }, () => 16), 30, 40, 50, 60, 100];
  expect(frameFigures(gaps)).toEqual({ middle: 16, p95: 16, worst: 100, count: 100 }); expect(frameFigures([17, 15])).toEqual({ middle: 16, p95: 17, worst: 17, count: 2 });
  expect(frameFigures([])).toEqual({ middle: 0, p95: 0, worst: 0, count: 0 }); expect(middle([3, 1, 2])).toBe(2);
});
