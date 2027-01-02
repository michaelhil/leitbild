// How a key of a simulation's table, a time and a reading are written: for the component's page and for the bar of whatever is driven (bar.ts).
import type { Read, Reading } from "../../shared/simulation.ts";

const SIGNS: Record<string, string> = { count: "", "1/y": "a year", "1/h": "an hour", "kg/m3": "kg/m³", m2: "m²", m3: "m³", mm3: "mm³", "m3/s": "m³/s", "m3/h": "m³/h", "kg.m2": "kg·m²", "N.m": "N·m", "kN.m": "kN·m", "W/(m2.K)": "W/(m²·K)", "A.h": "Ah", dK: "K", deg: "°", turn: "turns", degC: "°C", Ohm: "Ω", y: "years", "m/s2": "m/s²", "m/s3": "m/s³", "J/(kg.K)": "J/(kg·K)", "kN/(km/h)2": "kN/(km/h)²", "l/100km": "l/100 km" };
/** Four digits that mean something, thousands set apart ("20,400", "0.787"). */
export const number = (v: number) => {
  const digits = v === 0 ? 0 : Math.max(0, 3 - Math.floor(Math.log10(Math.abs(v)))), r = Number(v.toFixed(Math.min(digits, 6)));
  return (Object.is(r, -0) ? 0 : r).toLocaleString("en-GB", { maximumFractionDigits: 6 });
};
const decimals = (v: number) => (String(v).split(".")[1] ?? "").length;
/** A unit as it is read, and what turns a value of the stated unit into it: kelvin reads as °C (as finely as it was stated), radians as degrees. */
export function reading(unit = "", v = 1): { sign: string; of: (v: number) => number; span: (v: number) => number } {
  const same = (x: number) => x, by = (k: number) => (x: number) => x * k;
  if (unit === "K") return { sign: "°C", of: (x) => Number((x - 273.15).toFixed(decimals(x))), span: same };
  if (unit === "rad") return { sign: "°", of: by(180 / Math.PI), span: by(180 / Math.PI) };
  if (unit === "kg" && Math.abs(v) >= 2000) return { sign: "t", of: by(.001), span: by(.001) };
  return { sign: SIGNS[unit] ?? (unit === "1" ? "" : unit), of: same, span: same };
}
/** The same for a page that writes its own digits. */
export const sign = (unit: string) => unit === "K" ? { sign: "°C", of: (x: number) => x - 273.15 } : reading(unit);

/** Keys whose place on the keyboard has a sign on it. */
const CAPS: Record<string, string> = { Semicolon: ";", Comma: ",", Period: ".", Slash: "/", Minus: "-", Equal: "=", BracketLeft: "[", BracketRight: "]", Backslash: "\\", Quote: "'", Backquote: "`", PageUp: "PgUp", PageDown: "PgDn" };
/** What a key of a run's table is called, by the letter at its place on an English keyboard; nothing for what is no key. */
export const keyCap = (by: readonly string[] = []) => { const k = by.find((k) => !/^-?(axis|button|station:|[0-9a-f]{4}:)/.test(k)); return k && (CAPS[k] ?? k.replace(/^(Key|Digit|Arrow)~?/, "").replace(/(Left|Right|ape)$/, "")); };
export const clock = (t: number) => { const s = Math.floor(t), two = (x: number) => String(x).padStart(2, "0"); return (s >= 3600 ? Math.floor(s / 3600) + ":" + two(Math.floor(s / 60) % 60) : String(Math.floor(s / 60))) + ":" + two(s % 60); };
export const ends = (v: Read[string]): readonly [number, number] => typeof v === "number" ? [v, v] : v;
export const plain = (r: Pick<Reading, "unit" | "digits">, x: number) => number(Number(sign(r.unit).of(x).toFixed(r.digits)));
/** "288 °C", "55 to 288 °C", "over 150 °C". */
export const told = (r: Pick<Reading, "unit" | "digits" | "end">, v: Read[string]) => {
  const s = sign(r.unit).sign, [lo, hi] = ends(v), end = r.end, text = end !== undefined && hi > end ? (lo > end ? "" : plain(r, lo) + " to ") + "over " + plain(r, end) : plain(r, lo) === plain(r, hi) ? plain(r, lo) : `${plain(r, lo)} to ${plain(r, hi)}`;
  return text + (s ? " " + s : "");
};
/** The same, or "unknown" for what can be anything on its whole scale: nobody is told a number that says nothing. */
export const known = (r: Pick<Reading, "unit" | "digits" | "end" | "from" | "to">, v: Read[string]) => { const [lo, hi] = ends(v); return lo < hi && lo <= r.from && hi >= r.to ? "unknown" : told(r, v); };
