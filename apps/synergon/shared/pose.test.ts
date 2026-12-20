// A joint that another one moves (shared/pose.ts Follows), and the frames of a tree that has one.
import { expect, test } from "bun:test";
import { worldFrames, type KNode } from "./kinematics.ts";
import { followed, withFollowers, type Follows } from "./pose.ts";

const follows: Follows = { joint: "J_truck", points: [[0, 0.15], [0.18, 0.15], [0.2, 0]] };
test("straight lines between the pairs, the end values beyond them", () => {
  expect([-1, 0, 0.1, 0.18, 0.2, 9].map((v) => followed(follows.points, v))).toEqual([0.15, 0.15, 0.15, 0.15, 0, 0]);
  expect(followed(follows.points, 0.19)).toBeCloseTo(0.075, 12);
});
test("a joint that follows goes where the other takes it, whatever it is given itself", () => {
  const joints = [{ id: "J_truck", neutral: 0.2 }, { id: "J_shutter", neutral: 0, follows }];
  expect(withFollowers(joints, {})).toEqual({ J_shutter: 0 });
  expect(withFollowers(joints, { J_truck: 0, J_shutter: 5 })).toEqual({ J_truck: 0, J_shutter: 0.15 });
});
test("two may lead: lines between a grid's lines, the second one held at the grid's end, and a follower that leads another", () => {
  const grid: Follows = { joints: ["J_lift", "J_tilt"], at: [0, 1], ends: [[0, 2], [1, 2]], values: [[0, 10, 20], [100, 110, 120]] };
  const joints = [{ id: "J_bucket", neutral: 0, follows: { joint: "J_crank", points: [[0, 0], [100, -1]] } as Follows }, { id: "J_crank", neutral: 0, follows: grid }, { id: "J_lift", neutral: 0 }, { id: "J_tilt", neutral: 1 }];
  expect(withFollowers(joints, {})).toEqual({ J_crank: 10, J_bucket: -0.1 });
  expect(withFollowers(joints, { J_lift: 0.5, J_tilt: 1.25 })).toEqual({ J_lift: 0.5, J_tilt: 1.25, J_crank: 60, J_bucket: -0.6 });
  expect(withFollowers(joints, { J_lift: 1, J_tilt: 0.2 })).toEqual({ J_lift: 1, J_tilt: 1, J_crank: 100, J_bucket: -1 });
  expect(withFollowers(joints, { J_lift: 0.5, J_tilt: 9 }).J_tilt).toBe(2);
});
test("the frames of the tree show it", () => {
  const slide = (name: string, axis: number[], lower: number, upper: number, neutral: number, f?: Follows): KNode => ({ name, parent: 0, t: [axis[0]! * neutral, 0, axis[2]! * neutral], q: [0, 0, 0, 1], joint: { type: "prismatic", axis, lower, upper, neutral, locked: !!f, follows: f } });
  const tree: KNode[] = [{ name: "C_room", parent: -1, t: [0, 0, 0], q: [0, 0, 0, 1] }, slide("J_shutter", [0, 0, 1], 0, 0.15, 0, follows), slide("J_truck", [1, 0, 0], 0, 0.2, 0.2)];
  expect(worldFrames(tree).J_shutter!.t).toEqual([0, 0, 0]);
  expect(worldFrames(tree, { J_truck: 0 }).J_shutter!.t[2]).toBeCloseTo(0.15, 12);
});
