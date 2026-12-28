// The two screens before the driver of what runs on a line, laid out by this page from what the vehicle's "3d" visual follows (./visual.ts): how it
// runs on the left (`speed`, `handle`, `allowed`, `next speed`, `train stop`, `vigilance`), the signals in sight and the next stop on the right
// (`main signal`, `distant signal`, `next station`). Each is a variable its component tells already; a row is there only where the visual follows
// its variable and the variable is set: a signal that is not in sight has no row. The first two rows of a screen stand above the heads of the levers
// and are in sight without looking down (../desk-screen.ts): so while a device is not quiet it is also said beside the speed, where the handle's number
// stands else, and flashes there. Which row stands where, a signal's lamps as they burn, and that a row flashes while a device is not quiet, are this page's doing.
// How far off a signal is, is not told, and so not shown. The hour a train is due at its next station is written in the session's own day and zone,
// which a look at "/" tells every role (./in-hand.ts).
import type { Colour } from "../course.ts"; import type { Desk, Row } from "../desk-screen.ts";
import type { Data } from "./line.ts";

type Said = { readonly [name: string]: Data };
const num = (x: Data | undefined): x is number => typeof x === "number" && Number.isFinite(x), said = (x: Data | undefined): Said | undefined => x !== null && typeof x === "object" && !Array.isArray(x) ? x as Said : undefined;
const km = (m: number) => `${(m / 1000).toFixed(1)} km`, first = (s: string) => s[0]!.toUpperCase() + s.slice(1);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const, DAY = 86_400, two = (x: number) => String(Math.floor(x)).padStart(2, "0");
/** A time of the session, in its seconds, as an hour. `date`: the day and hour that time 0 stands for, with its zone; the hour is written in that zone,
 *  and with its day where that is another than the day `now`, with its year where that is another too: `08:14:05`, `27 Dec 08:14:05`,
 *  `27 Dec 2026 08:14:05`. Without a `date` the scenario has no day, and the hour is counted from its start: `08:14:05`, `3 d 08:14:05`. */
export function hourOf(at: number, now: number, date?: string): string {
  const whole = Math.floor(at), hour = (s: number) => `${two(s / 3600)}:${two(s % 3600 / 60)}:${two(s % 60)}`;
  if (date === undefined) return `${whole >= DAY ? `${Math.floor(whole / DAY)} d ` : ""}${hour(whole % DAY)}`;
  const [, sign, hours, minutes] = /([+-])(\d\d):(\d\d)$/.exec(date) ?? [], zone = sign === undefined ? 0 : (sign === "-" ? -1 : 1) * (Number(hours) * 3600 + Number(minutes) * 60), began = Date.parse(date) / 1000 + zone;
  // a Date read by its UTC parts, moved by the zone: the day and hour as they are there
  const there = (s: number) => new Date((began + Math.floor(s)) * 1000), is = there(whole), today = there(now), same = is.getUTCFullYear() === today.getUTCFullYear();
  const day = same && is.getUTCMonth() === today.getUTCMonth() && is.getUTCDate() === today.getUTCDate() ? "" : `${is.getUTCDate()} ${MONTHS[is.getUTCMonth()]}${same ? "" : ` ${is.getUTCFullYear()}`} `;
  return day + hour(is.getUTCHours() * 3600 + is.getUTCMinutes() * 60 + is.getUTCSeconds());
}
/** A signal's lamps from the top down, and what each aspect is called and lights: one letter a lamp, d dark, l lit, b blinks. An entry signal's red blinks. */
const MAIN: readonly Colour[] = ["green", "red", "green"], DISTANT: readonly Colour[] = ["yellow", "green"];
const MAIN_SAYS: Readonly<Record<string, [says: string, lit: string]>> = { stop: ["Stop", "dld"], reduced: ["Proceed at reduced speed", "ldd"], proceed: ["Proceed", "ldl"] };
const DISTANT_SAYS: Readonly<Record<string, [says: string, lit: string]>> = { dark: ["Dark", "dd"], "expect-stop": ["Expect stop", "bd"], "expect-reduced": ["Expect reduced speed", "bb"], "expect-proceed": ["Expect proceed", "db"] };

/** What stands on the two screens. `of`: what the component tells now for a thing of the picture, by that thing's name; nothing where its visual does
 *  not follow it. `clock`: the session's time now and the day its time 0 stands for, by which the hour a train is due is written; without it no hour
 *  is. Nothing at all where the visual follows none of them: such a body's screens stay dark. */
export function screensOf(of: (what: string) => Data | undefined, clock?: { now: number; date?: string }): Desk | undefined {
  const speed = of("speed"), handle = of("handle"), allowed = of("allowed"), next = said(of("next speed")), stop = of("train stop"), awake = of("vigilance"), left: Row[] = [], right: Row[] = [];
  // a device that is not quiet: the one that brakes first, else the vigilance device, whose warning leaves seconds
  const loud = ([["Vigilance", awake], ["Train stop", stop]] as [string, Data | undefined][]).filter((d): d is [string, string] => typeof d[1] === "string" && d[1] !== "quiet").sort((a, b) => Number(b[1] === "brakes") - Number(a[1] === "brakes"));
  if (num(speed)) left.push({ says: "Speed", is: `${Math.round(speed)} km/h`, ...(loud[0] ? { more: `${loud[0][0]} ${loud[0][1]}`, warns: true } : num(handle) ? { more: `Handle ${handle}` } : {}), ...(num(allowed) && speed > allowed + 1 ? { marked: true } : {}) });
  if (num(allowed)) left.push({ says: "Allowed", is: `${Math.round(allowed)} km/h`, ...(next && num(next.speed) && num(next["to go"]) ? { more: `${next.speed} in ${km(next["to go"])}` } : {}) });
  for (const [says, state] of [["Train stop", stop], ["Vigilance", awake]] as const) if (typeof state === "string" && state !== "quiet") left.push({ says, is: first(state), marked: true, flashes: true });
  const main = of("main signal"), distant = of("distant signal"), station = of("next station");
  { const m = said(main), a = m && typeof m.aspect === "string" ? MAIN_SAYS[m.aspect] : undefined; if (m && a) right.push({ says: `Main signal ${typeof m.label === "string" ? m.label : ""}`.trim(), is: a[0], lamps: { colours: [...MAIN], lit: m.aspect === "stop" && m.kind === "entry" ? "dbd" : a[1] } }); }
  { const d = said(distant), a = d && typeof d.aspect === "string" ? DISTANT_SAYS[d.aspect] : undefined; if (d && a) right.push({ says: `Distant signal ${typeof d.label === "string" ? `for ${d.label}` : ""}`.trim(), is: a[0], lamps: { colours: [...DISTANT], lit: a[1] } }); }
  { const s = said(station), to = s && num(s["to go"]) ? s["to go"] : undefined, here = to !== undefined && to < 100; if (s && typeof s.station === "string") right.push({ says: `${here && s.last === true && speed === 0 ? "Arrived at" : s.stops === false ? "Drive through" : "Stop at"}${clock && num(s.due) ? `, due ${hourOf(s.due, clock.now, clock.date)}` : ""}`, is: s.station, ...(to === undefined ? {} : { more: here ? "here" : km(to) }) }); }
  return left.length || right.length ? [left, right] : undefined;
}
