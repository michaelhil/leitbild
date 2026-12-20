// The ground is asked by the server, by pages and by the bake alike, so it may lean on none of them.
import { expect, test } from "bun:test"; import { readdirSync } from "node:fs"; import { join } from "node:path";
const RUN_BY_HAND = new Set(["bits.ts"]);   // the comparison of browsers: a tool, read by nothing
test("the ground module reads nothing but itself", async () => { const out: string[] = []; for (const f of readdirSync(import.meta.dir).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts") && !RUN_BY_HAND.has(f))) for (const m of (await Bun.file(join(import.meta.dir, f)).text()).matchAll(/(?:from|import)\s*\(?\s*"([^"]+)"/g)) if (!/^\.\/[\w-]+\.ts$/.test(m[1]!)) out.push(`${f} reads ${m[1]}`); expect(out).toEqual([]); });
