// One bay of a security fence: a post with its canted arm at the start, the mesh, three barbed wires. The next bay's post ends it.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec3 } from "../../../generator/math.ts";

export const components: GroupModule["components"] = {
  C_post: (c) => {
    const { kit } = c, [wide, deep] = c.arr("post.size") as number[], top = c.p("mesh.ground_gap") + c.p("mesh.height"), [out, up] = c.arr("arm.reach") as number[], t = c.p("arm.thick"), foot = c.p("post.foot") as number;
    const post = kit.box(wide!, deep!, top, { bevel: c.p("post.edge") }), plate = kit.box(foot, foot, t);
    // the arm leans outwards, to -y
    const arm = kit.loft([[0, top], [-out!, top + up!]].map(([y, z]): Vec3[] => [[-wide! / 2, y! - t, z! - t], [wide! / 2, y! - t, z! - t], [wide! / 2, y! + t, z!], [-wide! / 2, y! + t, z!]]));
    return kit.part("galvanised", post, plate, arm);
  },
  C_mesh: (c) => {
    const { kit } = c, pitch = c.p("bay.pitch"), [wide, deep] = c.arr("post.size") as number[], z0 = c.p("mesh.ground_gap"), high = c.p("mesh.height"), y = deep! / 2 + c.p("mesh.wire"), a = wide! / 2, b = pitch - wide! / 2, r = c.p("mesh.wire");
    const bar = (x0: number, x1: number, h0: number, h1: number, d: number): Mesh => kit.translate(kit.box(x1 - x0, 2 * d, h1 - h0), [(x0 + x1) / 2, -y, h0]);
    if (c.p("fine.veil")) return kit.part("mesh_wire", bar(a, b, z0, z0 + high, r / 2));
    const n = Math.round((b - a) / c.p("mesh.uprights")), m = Math.round(high / c.p("mesh.crossbars")), out: Mesh[] = [];
    for (let i = 0; i <= n; i++) { const x = a + r + ((b - a - 2 * r) * i) / n; out.push(bar(x - r, x + r, z0, z0 + high, r)); }
    for (let i = 0; i <= m; i++) { const z = z0 + r + ((high - 2 * r) * i) / m; out.push(kit.translate(bar(a, b, z - r, z + r, r), [0, 2 * r, 0])); }
    return kit.part("mesh_wire", ...out);
  },
  C_barbed_wire: (c) => {
    const { kit } = c, pitch = c.p("bay.pitch"), top = c.p("mesh.ground_gap") + c.p("mesh.height"), [out, up] = c.arr("arm.reach") as number[], t = c.p("arm.thick"), r = c.p("arm.wire"), n = c.p("arm.wires");
    return kit.part("galvanised", ...Array.from({ length: n }, (_, i) => { const s = ((i + 1) / n) * c.p("arm.last"); return kit.translate(kit.box(pitch, 2 * r, 2 * r), [pitch / 2, t + r - out! * s, top + up! * s]); }));
  },
};
