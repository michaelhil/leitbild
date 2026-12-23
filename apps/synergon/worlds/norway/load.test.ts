// What a vehicle that tips carries on the roads: its engine against weight and slope as on its own page, and its stone, of which none is lost.
import { expect, test } from "bun:test"; import * as THREE from "three";
import { ours } from "../../simulations/truck-hauling/table.ts"; import { given } from "../../simulations/truck-hauling/model.ts"; import { Load, pullOf } from "./load.ts";

const v = given(ours), full = v.mass + v.payload, climbs = (kg: number, rise: number) => { let ms = v.top; while (pullOf(v, kg, ms, Math.atan(rise)) < 0) ms -= .01; return ms * 3.6; };
test("full, it climbs 10 % and 14 % as fast as on its own page, and empty it keeps far more", () => {
  expect(climbs(full, .1)).toBeGreaterThan(35); expect(climbs(full, .1)).toBeLessThan(39); expect(climbs(full, .14)).toBeGreaterThan(26); expect(climbs(full, .14)).toBeLessThan(30); expect(climbs(v.mass, .1)).toBeGreaterThan(65);
});
test("it tips only standing, the stone runs out onto the ground there, none of it is lost, and then the last axle lifts", () => {
  const scene = new THREE.Group(), body = new THREE.Group(), l = new Load(ours, [body]), at = { x: 600_000, y: 7_000_000, z: 120, yaw: 1, pitch: 0, roll: 0 }, into = (e: number, n: number): [number, number] => [e - 600_000, 7_000_000 - n], ground = (e: number) => 120 + (e - 600_000) * .02;
  l.begin(); expect(body.children).toHaveLength(1); expect(l.tonnes).toBeCloseTo(v.payload / 1000, 1); const run = (s: number) => { for (let i = 0; i < s * 30; i++) { l.step(1 / 30, at, into); says = l.moves(1 / 30, 0, .3); } }; let says: Record<string, number> = {};
  expect(l.press(1, 5, at, scene, ground)).toContain("Stand still"); run(1); expect(says.tip).toBe(0); expect(says["steer-last"]).toBeLessThan(-.1); expect(says["lift-axle"]).toBe(0);
  l.press(1, 0, at, scene, ground); run(v.up + 10); expect(says.tip).toBeCloseTo(v.tips, 5); expect(l.pull(0, 0)).toBeLessThanOrEqual(v.paceRaised); expect(l.pull(3, 0)).toBeLessThan(0);
  const site = (l as unknown as { site: import("../../simulations/truck-hauling/site.ts").Site }).site, kept = l.kg, lies = (site.ground.total() + site.state.air.reduce((a, p) => a + p.units, 0) + site.state.beyond) * site.load.volume * v.density;
  expect(kept).toBeLessThan(v.payload * .7); expect(kept + lies).toBeCloseTo(v.payload, -1); expect(scene.children).toHaveLength(1);
  for (const forward of [2, 4, 6]) { at.x = 600_000 + Math.cos(1) * forward; at.y = 7_000_000 + Math.sin(1) * forward; run(6); } expect(l.kg).toBeLessThan(300);
  l.press(-1, 0, at, scene, ground); run(v.down + 6); expect(says.tip).toBe(0); expect(says["lift-axle"]).toBeCloseTo(.1, 5);
  l.begin(); expect(l.tonnes).toBeCloseTo(v.payload / 1000, 1); expect(scene.children).toHaveLength(0);
});
