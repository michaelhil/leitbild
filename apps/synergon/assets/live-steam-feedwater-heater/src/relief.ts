// The relief valve, which stands on the shell. A group of its own, for the light version draws it too. Sizes: params/relief.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import { pipe as hollow } from "../../../generator/skin.ts";
import { bar } from "../../../generator/lattice.ts";
import { lathe, look, stub, whole } from "./lib/shapes.ts";

export const components: GroupModule["components"] = {
  /** Stands on its pipe. Inside: a disc on its seat, a stem, a spring and the hood over it. */
  C_relief_valve(c) {
    const { k, g, e, hand, small, axis } = look(c), [r0, r1, neck, shoulder, top] = c.arr("relief.body") as number[], [seat, rim, room, hood, floor, face, roof, end] = c.arr("relief.room") as number[], [dr, dt, sr, se] = c.arr("relief.disc") as number[], [spring, wire, from, to] = c.arr("relief.spring") as number[], [po, pi, out, high] = c.arr("relief.outlet") as number[];
    const [x, , , , up] = c.arr("shell.relief") as number[], foot = axis + up! + g, turns = c.p("relief.turns"), step = (to! - from!) / turns, put = (m: ReturnType<typeof bar>) => k.translate(m, [x!, 0, 0]);
    if (!whole(c)) return k.part("valve_steel", put(lathe(k, [[0, foot], [r0!, foot], [r0!, neck!], [r1!, neck! + e * 3], [r1!, shoulder!], [r1! - (top! - shoulder!), top!], [0, top!]], hand)), stub(k, [x!, 0, high!], [x!, out!, high!], po!, small));
    const body = lathe(k, [[0, end!], [hood!, end!], [hood!, roof! + e], [room!, roof! - e], [room!, floor!], [rim!, floor!], [rim! - e, face!], [seat!, face!], [seat!, foot], [r0!, foot], [r0!, neck!], [r1!, neck! + e * 3], [r1!, shoulder!], [r1! - (top! - shoulder!), top!], [0, top!]], hand);
    const coil = k.merge(Array.from({ length: turns }, (_, i) => lathe(k, [[spring! - wire!, from! + step * i, e], [spring! + wire!, from! + step * i, e], [spring! + wire!, from! + step * i + wire! * 2, e], [spring! - wire!, from! + step * i + wire! * 2, e]], small)));
    return [k.part("valve_steel", put(body), hollow(k, [[x!, r0! - e, high!], [x!, out!, high!]], po!, pi!, small)), k.part("cap_steel", put(k.translate(k.cylinder(dr!, dt!, { segments: hand }), [0, 0, face! + g])), put(k.translate(bar(sr!, se! - face! - dt! - g * 2, small), [0, 0, face! + dt! + g * 2]))), k.part("spring_steel", put(coil))];
  },
};
