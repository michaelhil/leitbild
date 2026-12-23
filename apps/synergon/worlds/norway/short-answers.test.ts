import { expect, test } from "bun:test"; import { overNet } from "./packs.ts";

/** A server whose answers are cut to 3 bytes the first `times` times. */
const served = (times: number) => { let asked = 0; const file = Uint8Array.from({ length: 100 }, (_, k) => k), s = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: (q) => { asked++; const [a, b] = q.headers.get("range")!.slice(6).split("-").map(Number) as [number, number]; return new Response(file.slice(a, asked <= times ? a + 3 : b + 1), { status: 206 }); } }); return { read: overNet(`http://127.0.0.1:${s.port}`), asked: () => asked, stop: () => s.stop(true) }; };
test("a part that comes short, as a browser's own store hands out now and then, is asked for once more; one that stays short is an error", async () => {
  const whole = served(0), once = served(1), always = served(9);
  try {
    expect([await whole.read("a.forest", 10, 20), whole.asked()]).toEqual([Uint8Array.from({ length: 10 }, (_, k) => k + 10), 1]); expect([await once.read("a.forest", 10, 20), once.asked()]).toEqual([Uint8Array.from({ length: 10 }, (_, k) => k + 10), 2]);
    await expect(always.read("a.forest", 10, 20)).rejects.toThrow("answer 206 with 3 bytes where 10 were asked for"); expect(always.asked()).toBe(2);
  } finally { for (const s of [whole, once, always]) s.stop(); }
});
