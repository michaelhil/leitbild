import { expect, test } from "bun:test"; import { marks, raised, shown, swung } from "./consist.ts";

const mark = (id: string, x: number) => ({ id, origin: [x, 0, 0] }), turns = (id: string, parent: string, x: number, axis = [0, 0, 1]) => ({ id, type: "revolute", parent, axis, origin: [x, 0, 0] });
const datums = [mark("D_floor", 0), mark("D_car_1_bogie_front", 47), mark("D_car_1_bogie_rear", 31), mark("D_car_2_bogie_front", 31), mark("D_car_2_bogie_rear", 13)];
test("a manifest's cars lie on their own bogies, and a shared bogie turns in the car it belongs to", () => {
  const { cars, bogies } = marks({ datums, joints: [turns("J_bogie_1", "C_car_1", 47), turns("J_bogie_2", "C_car_1", 31), turns("J_wheels", "C_bogie_1", 48, [0, 1, 0]), turns("J_bogie_3", "C_car_2", 13), turns("J_arm", "C_car_2", 20, [0, 1, 0])] }, 52);
  expect(cars).toEqual([{ id: "C_car_1", mid: 39, fore: 5, aft: 21 }, { id: "C_car_2", mid: 22, fore: 21, aft: 39 }]);
  expect(bogies).toEqual([{ joint: "J_bogie_1", back: 5, car: 0 }, { joint: "J_bogie_2", back: 21, car: 0 }, { joint: "J_bogie_3", back: 39, car: 1 }]);
});
test("what has no cars is no train", () => { expect(marks({ datums: [mark("D_floor", 0)], joints: [turns("J_steer", "C_body", 2)] }, 3).cars).toEqual([]); });
test("the driver's handle and needle stand where the train is told they are, on the scale the model itself states", () => {
  const lever = { id: "H", signal: "handle", lower: -.4, upper: .5 }, needle = { id: "N", signal: "speed", lower: 0, upper: 4, says: ["0 km/h", "200 km/h"] }, other = { id: "D", signal: "doors", lower: 0, upper: 1 };
  expect(shown([lever, needle, other], 1, 0)).toEqual({ H: .5, N: 0 }); expect(shown([lever], -.5, 0).H).toBeCloseTo(-.2); expect(shown([needle], 0, -100 / 3.6).N).toBeCloseTo(2); expect(shown([needle], 0, 100).N).toBe(4);
  expect(shown([{ ...needle, says: null }], 0, 50)).toEqual({});
});
test("a current collector goes up to the wire, and no farther than it can", () => {
  const top = (at: number) => 4.2 + 2.55 * Math.sin(at); expect(top(raised({ lower: 0, upper: .9 }, 5.6, top))).toBeCloseTo(5.6, 2); expect(raised({ lower: 0, upper: .3 }, 5.6, top)).toBe(.3);
});
test("the doors of one side open together, in every car, and nothing else moves with them", () => {
  const door = (id: string) => ({ id, lower: 0, upper: .66 }); expect(swung([door("J_car_1_doors_left"), door("J_car_1_doors_right"), door("J_car_5_doors_left"), door("J_car_1_doors_left_backward"), door("J_cab_front_handle")], [.5, 0])).toEqual({ J_car_1_doors_left: .33, J_car_1_doors_right: 0, J_car_5_doors_left: .33 });
});
