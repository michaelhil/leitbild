// The two screens before the driver of what runs on a line, laid out by this page from what the vehicle's "3d" visual follows (./visual.ts): how it
// runs on the left (`speed`, `handle`, `allowed`, `next speed`, `train stop`, `vigilance`), the signals in sight and the next stop on the right
// (`main signal`, `distant signal`, `next station`). Each is a variable its component tells already; a row is there only where the visual follows
// its variable and the variable is set: a signal that is not in sight has no row. Which row stands where, a signal's lamps as they burn, and that a row flashes while a device is not quiet, are this page's doing.
// How far off a signal is, is not told, and so not shown. The hour a train is due is not written: the page is not told the session's day.
import type { Colour } from "../course.ts"; import type { Desk, Row } from "../desk-screen.ts";
import type { Data } from "./line.ts";

type Said = { readonly [name: string]: Data };
const num = (x: Data | undefined): x is number => typeof x === "number" && Number.isFinite(x), said = (x: Data | undefined): Said | undefined => x !== null && typeof x === "object" && !Array.isArray(x) ? x as Said : undefined;
const km = (m: number) => `${(m / 1000).toFixed(1)} km`, first = (s: string) => s[0]!.toUpperCase() + s.slice(1);
/** A signal's lamps from the top down, and what each aspect is called and lights: one letter a lamp, d dark, l lit, b blinks. An entry signal's red blinks. */
const MAIN: readonly Colour[] = ["green", "red", "green"], DISTANT: readonly Colour[] = ["yellow", "green"];
const MAIN_SAYS: Readonly<Record<string, [says: string, lit: string]>> = { stop: ["Stop", "dld"], reduced: ["Proceed at reduced speed", "ldd"], proceed: ["Proceed", "ldl"] };
const DISTANT_SAYS: Readonly<Record<string, [says: string, lit: string]>> = { dark: ["Dark", "dd"], "expect-stop": ["Expect stop", "bd"], "expect-reduced": ["Expect reduced speed", "bb"], "expect-proceed": ["Expect proceed", "db"] };

/** What stands on the two screens. `of`: what the component tells now for a thing of the picture, by that thing's name; nothing where its visual does
 *  not follow it. Nothing at all where the visual follows none of them: such a body's screens stay dark. */
export function screensOf(of: (what: string) => Data | undefined): Desk | undefined {
  const speed = of("speed"), handle = of("handle"), allowed = of("allowed"), next = said(of("next speed")), stop = of("train stop"), awake = of("vigilance"), left: Row[] = [], right: Row[] = [];
  if (num(speed)) left.push({ says: "Speed", is: `${Math.round(speed)} km/h`, ...(num(handle) ? { more: `Handle ${handle}` } : {}), ...(num(allowed) && speed > allowed + 1 ? { marked: true } : {}) });
  if (num(allowed)) left.push({ says: "Allowed", is: `${Math.round(allowed)} km/h`, ...(next && num(next.speed) && num(next["to go"]) ? { more: `${next.speed} in ${km(next["to go"])}` } : {}) });
  for (const [says, state] of [["Train stop", stop], ["Vigilance", awake]] as const) if (typeof state === "string" && state !== "quiet") left.push({ says, is: first(state), marked: true, flashes: true });
  const main = of("main signal"), distant = of("distant signal"), station = of("next station");
  { const m = said(main), a = m && typeof m.aspect === "string" ? MAIN_SAYS[m.aspect] : undefined; if (m && a) right.push({ says: `Main signal ${typeof m.label === "string" ? m.label : ""}`.trim(), is: a[0], lamps: { colours: [...MAIN], lit: m.aspect === "stop" && m.kind === "entry" ? "dbd" : a[1] } }); }
  { const d = said(distant), a = d && typeof d.aspect === "string" ? DISTANT_SAYS[d.aspect] : undefined; if (d && a) right.push({ says: `Distant signal ${typeof d.label === "string" ? `for ${d.label}` : ""}`.trim(), is: a[0], lamps: { colours: [...DISTANT], lit: a[1] } }); }
  { const s = said(station), to = s && num(s["to go"]) ? s["to go"] : undefined, here = to !== undefined && to < 100; if (s && typeof s.station === "string") right.push({ says: here && s.last === true && speed === 0 ? "Arrived at" : s.stops === false ? "Drive through" : "Stop at", is: s.station, ...(to === undefined ? {} : { more: here ? "here" : km(to) }) }); }
  return left.length || right.length ? [left, right] : undefined;
}
