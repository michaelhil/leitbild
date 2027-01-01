// Small rules of window.lab (./lab.ts) that need no browser, so that they are tested without one (./rules.test.ts).

/** The keys the page itself reads (../visit.ts, ../drive.ts and the street engine's hands), as KeyboardEvent.code names them. */
export const KEYS = ["KeyW", "KeyA", "KeyS", "KeyD", "KeyE", "KeyQ", "KeyI", "KeyK", "KeyT", "KeyV", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "ShiftLeft", "ShiftRight"] as const;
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

const RAD = Math.PI / 180;
/** Degrees: clockwise from north (0 to 360), and up from the level (negative looks down) of a direction given as east, up, north. */
export function bearingOf(east: number, up: number, north: number) { return { heading: ((Math.atan2(east, north) / RAD) % 360 + 360) % 360, pitch: Math.atan2(up, Math.hypot(east, north)) / RAD }; }
/** The direction (east, up, north, length 1) of a heading and pitch in degrees: the other way round from `bearingOf`. */
export function directionOf(heading: number, pitch: number): [number, number, number] { const c = Math.cos(pitch * RAD); return [Math.sin(heading * RAD) * c, Math.sin(pitch * RAD), Math.cos(heading * RAD) * c]; }

/** Where `lab.eye` is asked to put the eye: a place, a height above the ground there (`above`) or above the sea (`aboveSea`), and either a heading and
 *  pitch in degrees or a point to look at (`lookAt`: east, north, and metres above the ground there, 0 left out). */
export interface EyeAsk { east: number; north: number; above?: number; aboveSea?: number; heading?: number; pitch?: number; lookAt?: [number, number, number?] }
export function eyeAsked(ask: unknown) {
  const a = ask as EyeAsk | null, num = (k: string, v: unknown) => { if (typeof v !== "number" || !Number.isFinite(v)) throw new Error(`eye: ${k} is a number`); return v; };
  if (typeof a !== "object" || !a) throw new Error("eye takes { east, north, above | aboveSea, heading?, pitch? | lookAt? }");
  const east = num("east", a.east), north = num("north", a.north), look = a.lookAt;
  if ((a.above === undefined) === (a.aboveSea === undefined)) throw new Error("eye wants the height as either above (metres over the ground there) or aboveSea, not both");
  if (look && (a.heading !== undefined || a.pitch !== undefined)) throw new Error("eye takes lookAt or heading and pitch, not both");
  if (look && (!Array.isArray(look) || look.length < 2 || look.length > 3)) throw new Error("eye: lookAt is [east, north] or [east, north, metres above the ground]");
  const at = look && ([num("lookAt east", look[0]), num("lookAt north", look[1]), num("lookAt height", look[2] ?? 0)] as const);
  if (at && Math.hypot(at[0] - east, at[1] - north) < .01) throw new Error("eye: lookAt is the eye's own place; give a heading and pitch to look straight up or down");
  return { east, north, above: a.above === undefined ? undefined : num("above", a.above), aboveSea: a.aboveSea === undefined ? undefined : num("aboveSea", a.aboveSea), heading: num("heading", a.heading ?? 0), pitch: num("pitch", a.pitch ?? 0), at };
}
