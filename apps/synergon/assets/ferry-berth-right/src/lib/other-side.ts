// The berth with its quay on the other side: the first berth's drawing code, every mesh mirrored in the plane of the bridge's centreline when the side says so.
// Frames, joints, names and colours stay. The turn of the bridge lies in that plane, so its angles are the same on both.
import type { GroupModule } from "../../../../generator/assemble.ts";

type Components = GroupModule["components"];
export const sided = (drawn: Components): Components => Object.fromEntries(Object.entries(drawn).map(([id, draw]) => [id, (c) => {
  const made = [draw({ ...c, p: (key) => key === "walkway.side" ? 1 : c.p(key) })].flat();
  if (c.p("walkway.side") > 0) return made;
  return made.map((p) => { if (!("mesh" in p)) throw new Error(`${id}: a light of its own is not mirrored here`); return { ...p, mesh: c.kit.mirrorY(p.mesh) }; });
}]));
