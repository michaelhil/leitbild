// What is fixed to the faces: windows, the door at the foot, the stair with its landings, the walkways under the white band, a louvre, the lamps' brackets.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { pierced } from "../../../generator/skin.ts";
import { before, block, square, strip } from "./lib/plan.ts";

const FACES = ["x_plus", "y_plus", "x_minus", "y_minus"], TURN = 2 * Math.PI;
export const components: GroupModule["components"] = {
  // each window a frame on the wall with a dark pane in it; far away the frame is a full plate with the pane on it, of the same size
  C_windows: (c) => {
    const { kit } = c, h = c.p("shaft.side") / 2, roof = c.p("shaft.roof"), [size, bar, out, pane] = c.arr("windows.size") as number[], ring = c.p("windows.ring") === 1, frames: Mesh[] = [], panes: Mesh[] = [];
    const stand = (m: Mesh) => kit.rotate(m, [0, 1, 0], Math.PI / 2), frame = ring ? kit.translate(stand(pierced(kit, square(size!), [square(size! - 2 * bar!)], out!)), [0, 0, size! / 2]) : block(c, pane!, size!, size!), glass = ring ? block(c, pane!, size! - 2 * bar!, size! - 2 * bar!) : kit.translate(block(c, out! - pane!, size! - 2 * bar!, size! - 2 * bar!), [pane!, 0, 0]);
    FACES.forEach((name, f) => { for (const [across, under] of c.arr("windows." + name) as Vec2[]) { frames.push(before(c, frame, f, h, across!, roof - under! - size! / 2)); panes.push(before(c, glass, f, h, across!, roof - under! - size! / 2 + bar!)); } });
    return [kit.part("frame_light", ...frames), kit.part("glass_dark", ...panes)];
  },
  C_door: (c) => {
    const { kit } = c, h = c.p("shaft.side") / 2, [across, wide, high, out, bar] = c.arr("door.size") as number[], [deep, thick, over] = c.arr("door.roof") as Vec3, leaf = (wide! - 3 * bar!) / 2, at = (m: Mesh, a: number, z: number) => before(c, m, 0, h, across! + a, z);
    return [kit.part("frame_light", at(block(c, out!, wide!, high!), 0, 0), at(block(c, deep!, wide! + 2 * over!, thick!), 0, high! + over!)), kit.part("door_grey", ...[-1, 1].map((s) => at(kit.translate(block(c, bar!, leaf, high! - 2 * bar!), [out!, 0, 0]), (s * (leaf + bar!)) / 2, bar!)))];
  },
  C_louvre: (c) => {
    const { kit } = c, h = c.p("shaft.side") / 2, [out, bar] = c.arr("louvre.depth") as Vec2, n = c.p("louvre.slats"), face = c.p("louvre.face"), all = c.arr("louvre.at") as number[][];
    return [kit.part("frame_light", ...all.map(([across, z, wide, high]) => before(c, block(c, out!, wide!, high!), face, h, across!, z!))), kit.part("steel_grey", ...all.flatMap(([across, z, wide, high]) => { const pitch = (high! - 2 * bar!) / n; return Array.from({ length: n }, (_, i) => before(c, kit.translate(block(c, bar!, wide! - 2 * bar!, pitch / 2), [out!, 0, 0]), face, h, across!, z! + bar! + (i + 1 / 4) * pitch)); }))];
  },
  // a spiral stair on the outside: steps round a post, one rail outside them, and a stay to the wall every turn
  C_stair: (c) => {
    const { kit } = c, h = c.p("shaft.side") / 2, roof = c.p("shaft.roof"), [across, off, r, post] = c.arr("stair.at") as number[], [turn, thick, high, tube] = c.arr("stair.step") as number[], [n, sides, posts, rails] = c.arr("stair.fine") as number[], face = c.p("stair.face");
    const steps = Math.floor((roof / turn!) * n!), rise = turn! / n!, a = TURN / n!, half: Vec2 = [Math.cos(a / 2), Math.sin(a / 2)], tread = kit.extrude([[post! * half[0], -post! * half[1]], [r! * half[0], -r! * half[1]], [r! * half[0], r! * half[1]], [post! * half[0], post! * half[1]]], thick!);
    const at = (i: number, z: number): Vec3 => [r! * Math.cos(i * a), r! * Math.sin(i * a), z], treads = Array.from({ length: steps }, (_, i) => kit.translate(kit.rotate(tread, [0, 0, 1], i * a), [0, 0, (i + 1) * rise - thick!]));
    const runs = Array.from({ length: rails! }, (_, k) => kit.tubePath(Array.from({ length: steps }, (_, i) => at(i, (i + 1) * rise + (high! * (k + 1)) / rails!)), tube!, { segments: sides! }));
    const uprights = posts ? Array.from({ length: steps }, (_, i) => kit.translate(kit.box(tube!, tube!, high!), at(i, (i + 1) * rise))) : [];
    const stays = Array.from({ length: Math.floor(roof / turn!) }, (_, i) => kit.translate(kit.box(off! - post!, 2 * post!, post!), [-(off! + post!) / 2, 0, (i + 1) * turn! - rise / 2 - post!]));
    return kit.part("steel_grey", ...[...treads, ...runs, ...uprights, ...stays, kit.cylinder(post!, roof + high! + tube!, { segments: 2 * sides! })].map((m) => before(c, kit.translate(m, [off!, 0, 0]), face, h, across!, 0)));
  },
  // where the stair is left for a door in the wall: a floor and a sheet on two sides
  C_stair_landings: (c) => {
    const { kit } = c, h = c.p("shaft.side") / 2, roof = c.p("shaft.roof"), [across, wide, out, high, sheet] = c.arr("landings.size") as number[], [dw, dh, dt] = c.arr("landings.door") as Vec3, face = c.p("stair.face"), all = c.arr("landings.under") as number[];
    const put = (m: Mesh) => all.map((u) => before(c, m, face, h, across!, roof - u));
    return [kit.part("cladding_grey", ...put(kit.merge(block(c, out!, wide!, sheet!), kit.translate(kit.box(sheet!, wide!, high!), [out! - sheet! / 2, 0, sheet!]), kit.translate(block(c, out! - sheet!, sheet!, high!), [0, (sheet! - wide!) / 2, sheet!])))), kit.part("door_grey", ...put(kit.translate(block(c, dt!, dw!, dh!), [0, 0, sheet!])))];
  },
  // the ring under the white band: its sheet is white before +X and -X, blue-grey before the other two, and round at one corner
  C_walkway_ring: (c) => {
    const { kit } = c, h = c.p("shaft.side") / 2, [under, high, out, floor, sheet] = c.arr("walkways.ring") as number[], [a, b] = c.arr("walkways.gap") as Vec2, face = c.p("stair.face"), z = c.p("shaft.roof") - under! - high!, bend: Vec2 = [c.p("walkways.round"), c.p("walkways.bend")];
    const wall = (from: Vec2, to: Vec2) => kit.translate(kit.extrude(strip(h, out! - sheet!, out!, from, to, bend), high! - floor!), [0, 0, z + floor!]), start = -h - out!, end = h + out! - sheet!;
    return [kit.part("cladding_blue", kit.translate(kit.extrude(strip(h, 0, out!, [face, b!], [face + FACES.length, a!], bend), floor!), [0, 0, z]), wall([face, b!], [face, end]), wall([face + 2, start], [face + 3, -h]), wall([face + FACES.length, start], [face + FACES.length, a!])), kit.part("cladding_white", wall([face + 1, start], [face + 1, end]), wall([face + 3, -h], [face + 3, end]))];
  },
  // the two shorter tiers under the ring, each round a corner, their ends shut
  C_walkway_corners: (c) => {
    const { kit } = c, h = c.p("shaft.side") / 2, [, , out, floor, sheet] = c.arr("walkways.ring") as number[], [high, along] = c.arr("walkways.tier") as Vec2, roof = c.p("shaft.roof"), bend: Vec2 = [c.p("walkways.round"), c.p("walkways.bend")], all: Mesh[] = [];
    for (const under of c.arr("walkways.tiers") as number[]) for (const f of c.arr("walkways.corners") as number[]) {
      const z = roof - under - high!, from: Vec2 = [f, h - along!], to: Vec2 = [f + 1, along! - h];
      all.push(kit.translate(kit.extrude(strip(h, 0, out!, from, to, bend), floor!), [0, 0, z]), kit.translate(kit.extrude(strip(h, out! - sheet!, out!, from, to, bend), high! - floor!), [0, 0, z + floor!]));
      for (const [face, across] of [[f, h - along! + sheet! / 2], [f + 1, along! - h - sheet! / 2]] as Vec2[]) all.push(before(c, block(c, out! - sheet!, sheet!, high! - floor!), face!, h, across!, z + floor!));
    }
    return kit.part("cladding_blue", ...all);
  },
};
