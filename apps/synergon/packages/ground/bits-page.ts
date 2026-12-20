// The browser's half of ./bits.ts: the same work as there, with the same module, posted back as 64-bit numbers.
import { answers, type Asked } from "./bits-work.ts";
try {
  const asked: Asked = await (await fetch("/asked.json")).json(), t = performance.now(), out = await answers(asked, location.origin + "/tiles");
  await fetch("/answers", { method: "POST", body: out as BufferSource }); Object.assign(window, { done: Math.round(performance.now() - t) });
} catch (e) { Object.assign(window, { failed: String((e as Error)?.stack ?? e) }); }
