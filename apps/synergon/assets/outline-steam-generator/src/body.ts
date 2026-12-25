// A steam generator in outline. Numbers: params/body.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
export const components: GroupModule["components"] = {
  C_shell: (c) => { const k = c.kit, [r, z] = c.arr("body.shell") as number[]; return k.part("shell_steel", k.translate(k.cylinder(r!, -z!, { segments: 40, bevel: 0.04 }), [0, 0, z!])); },
  C_head: (c) => {
    const k = c.kit, [rf, hf] = c.arr("body.flange") as number[], [r, h] = c.arr("body.head") as number[], [steam, feed, z, reach] = c.arr("body.pipes") as number[], dome = 8;
    const prof = [[0, hf], [r, hf], [r, h! * 0.62], ...Array.from({ length: dome }, (_, i) => { const a = ((i + 1) / dome) * Math.PI / 2; return [Math.max(0, r! * Math.cos(a)), h! * 0.62 + h! * 0.38 * Math.sin(a)]; })] as [number, number][];
    prof[prof.length - 1] = [0, h!];
    return k.part("head_steel", k.cylinder(rf!, hf!, { segments: 40, bevel: 0.015 }), k.revolve(prof, { segments: 40 }),
      k.tubePath([[0, 0.16, z! + 0.15], [reach!, 0.16, z! + 0.15]], steam!, { segments: 14 }), k.tubePath([[0, -0.16, z!], [reach!, -0.16, z!]], feed!, { segments: 14 }),
      Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * 2 * Math.PI; return k.translate(k.cylinder(0.02, 0.05, { segments: 6 }), [0.53 * Math.cos(a), 0.53 * Math.sin(a), hf!]); }));
  },
};
