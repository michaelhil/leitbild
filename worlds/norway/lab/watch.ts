// In each builder of the lab's page (./builder.ts): what goes wrong there, told to window.lab on a channel of its own, so that the builder's
// messages to the page stay as they are. Uncaught errors, console errors and warnings, requests that fail or answer 400 or more.
/** The channel the builders tell window.lab on (./lab.ts). */
export const CHANNEL = "norway-lab";
export interface Heard { kind: string; text: string; from: "page" | "builder" }

/** Listens in a builder (where there is no document); in the page it only lends its channel name. */
if (typeof document === "undefined") {
  const out = new BroadcastChannel(CHANNEL), tell = (kind: string, text: string) => out.postMessage({ kind, text: text.slice(0, 500), from: "builder" } satisfies Heard);
  for (const kind of ["error", "warn"] as const) { const was = console[kind].bind(console); console[kind] = (...a: unknown[]) => { tell("console " + kind, a.map((x) => x instanceof Error ? x.message : String(x)).join(" ")); was(...a); }; }
  addEventListener("error", (e) => tell("error", (e as ErrorEvent).message));
  addEventListener("unhandledrejection", (e) => tell("unhandled rejection", String(((e as PromiseRejectionEvent).reason as Error)?.message ?? (e as PromiseRejectionEvent).reason)));
  const was = fetch.bind(globalThis); globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => { const url = String(input instanceof Request ? input.url : input); try { const r = await was(input, init); if (r.status >= 400) tell("request", `${r.status} ${url}`); return r; } catch (e) { if ((e as Error).name !== "AbortError") tell("request", `failed ${url}: ${(e as Error).message}`); throw e; } }) as typeof fetch;
}
