// Small rules of window.lab (./lab.ts) that need no browser, so that they are tested without one (./rules.test.ts).

/** The keys the page itself reads (../visit.ts, ../drive.ts and the street engine's hands), as KeyboardEvent.code names them. */
export const KEYS = ["KeyW", "KeyA", "KeyS", "KeyD", "KeyE", "KeyQ", "KeyT", "KeyV", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "ShiftLeft", "ShiftRight"] as const;
/** The keys asked for, or an error that names the ones the page knows. */
export function keysOf(asked: unknown): string[] {
  const list = Array.isArray(asked) ? asked : [asked], wrong = list.filter((k) => !(KEYS as readonly unknown[]).includes(k));
  if (!list.length || wrong.length) throw new Error(`${list.length ? `no key ${wrong.map((k) => JSON.stringify(k)).join(", ")}` : "no key given"}; the page's keys are ${KEYS.join(", ")}`);
  return list as string[];
}

/** Anything said to the console as one line of text, whatever it is (a circular object, a BigInt, a throwing toString): never throws. */
export function textOf(x: unknown): string {
  if (x instanceof Error) return x.message; if (typeof x === "string") return x;
  try { const s = JSON.stringify(x); if (s !== undefined) return s; } catch { /* below */ }
  try { return String(x); } catch { return Object.prototype.toString.call(x); }
}

export type Entry = [string, ...unknown[]];
/** Runs a command and keeps it in the log only if it did not fail (thrown at once or rejected later), so that playing the log again never
 *  stops at an old failure. The entry takes its place when the command is given, so the log keeps the order commands were given in. */
export function logged<T>(log: Entry[], entry: Entry, run: () => T): T {
  log.push(entry); const drop = () => { const i = log.indexOf(entry); if (i >= 0) log.splice(i, 1); };
  try { const r = run(); if (r instanceof Promise) return r.catch((e: unknown) => { drop(); throw e; }) as T; return r; } catch (e) { drop(); throw e; }
}

/** Whether a turn is still the latest: a later one replaces it. */
export function turns() { let n = 0; return () => { const mine = ++n; return () => mine === n; }; }
