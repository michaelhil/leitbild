import { expect, test } from "bun:test";
import { adopt, change, defaults, settings, SETTINGS } from "./settings.ts";

/** The constants the settings replaced, as they stood at ba2bd201 (where, and the value), typed again by hand from that commit (a reviewer checked all
 *  28 against it; one has changed since, in AFTER). So this guards against a later change of a default, not against a wrong copy of the old code. */
const BEFORE: Record<string, [where: string, value: number | boolean]> = {
  builders: ["world.ts roomFor: at most 4", 4], firstBuilders: ["country.ts update: 2 before the first picture", 2], heightLevel: ["page.ts level: 15", 15],
  reach: ["country.ts REACH", 1000], slack: ["country.ts SLACK", 100], ahead: ["country.ts AHEAD", 5],
  fullAsk: ["view.ts FULL[0]", 110], fullDrop: ["view.ts FULL[1]", 135], gardenAsk: ["view.ts GARDEN[0]", 330], gardenDrop: ["view.ts GARDEN[1]", 370], fade: ["view.ts LAST", 600],
  fog: ["world.ts FogExp2 density", .00044], exposure: ["world.ts toneMappingExposure", .64], sun: ["world.ts DirectionalLight", 5], skyLight: ["world.ts HemisphereLight", 1.3], skyShine: ["world.ts environmentIntensity", .22], shadowMap: ["world.ts SHADOWS", 4096], antialias: ["world.ts antialias", true],
  walkSpeed: ["visit.ts Walk v", 1.7], runSpeed: ["visit.ts Walk v, fast", 4.2], walkFov: ["visit.ts Walk fov", 55], flySpeed: ["visit.ts Fly v", 14], flyFast: ["visit.ts Fly v, fast", 55], flyHeight: ["visit.ts Fly high", 90], flyFov: ["visit.ts Fly fov", 50],
  driveFov: ["drive.ts fov", 60], behind: ["drive.ts view from behind", 11],
};
/** Settings that came after, each with why and its default. */
const AFTER: Record<string, [why: string, value: number | boolean]> = {
  firstReach: ["start-up try A, 21 December 2026: the first picture waits only for what is in view this near (before: the whole reach)", 150],
  coarseFirst: ["the landscape at once, 24 December 2026: farther off than this, what stands first is coarse (before: at the detail its distance calls for)", 40],
  horizon: ["the landscape at once, 24 December 2026: the far land out to here (before: none)", 35000],
  far: ["the landscape at once, 24 December 2026: the far land lies within it (before: 12000)", 40000],
  heightTiles: ["quick win Q7, 21 December 2026: a builder keeps about two squares' tiles, so that a neighbour fetches and decodes fewer again (before: 16, builder.ts new Heights(…, 16))", 48],
  keepMost: ["kept scenery, 24 December 2026: gigabytes the visitor's browser keeps (before: none)", 2],
};

test("every default is the constant it replaced or the value it came with, and every setting is one of them", () => {
  expect(Object.keys(SETTINGS).sort()).toEqual(Object.keys({ ...BEFORE, ...AFTER }).sort());
  for (const [k, [, v]] of Object.entries({ ...BEFORE, ...AFTER })) expect([k, defaults()[k as keyof typeof SETTINGS]]).toEqual([k, v]);
});

test("each setting describes itself and its default lies in its range", () => {
  for (const [k, s] of Object.entries(SETTINGS)) {
    expect(s.what.length, k).toBeGreaterThan(10); expect(["now", "rebuild"]).toContain(s.shows);
    if (typeof s.value === "number") { const r = s as { min: number; max: number; whole?: boolean }; expect(s.value >= r.min && s.value <= r.max, k).toBe(true); if (r.whole) expect(Number.isInteger(s.value), k).toBe(true); }
  }
});

test("change checks name, kind and range, and says when it shows", () => {
  const was = settings.reach;
  expect(change("reach", 1500)).toEqual({ name: "reach", value: 1500, was, shows: "now" }); expect(settings.reach).toBe(1500);
  expect(() => change("nothing", 1)).toThrow(/no setting/); expect(() => change("reach", "far")).toThrow(/number/); expect(() => change("reach", 1e6)).toThrow(/lies from/);
  expect(() => change("builders", 1.5)).toThrow(/whole/); expect(() => change("antialias", 1)).toThrow(/true or false/);
  adopt(defaults()); expect(settings).toEqual(defaults());
});
