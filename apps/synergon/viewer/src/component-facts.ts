// How the component page writes values: units as people read them, and how each value is known. Pure, so it is tested without a page.
import type { Fact } from "../../shared/component-card.ts";

/** How a value is known, in a word or three, and what that means. The classes are the library's (packages/components CLASSES). */
export const KNOWN: Record<string, { word: string; means: string; tone: "firm" | "fair" | "weak" | "choice" }> = {
  measured: { word: "Measured", means: "Measured on the real thing.", tone: "firm" },
  document: { word: "From a document", means: "Stated in a published document.", tone: "firm" },
  photo: { word: "From a photo", means: "Read from a photograph with a known scale.", tone: "fair" },
  computed: { word: "Calculated", means: "Worked out from other values.", tone: "fair" },
  assumed: { word: "Estimate", means: "A judgement; no source gives it.", tone: "weak" },
  invented: { word: "Invented", means: "Made up so that the model is complete.", tone: "weak" },
  unsourced: { word: "Source unknown", means: "Somebody stated it; where it comes from is not recorded.", tone: "weak" },
  decided: { word: "Chosen", means: "A design choice, within what published examples have.", tone: "choice" },
};

const SIGNS: Record<string, string> = { count: "", "1/y": "a year", "1/h": "an hour", "kg/m3": "kg/m³", m2: "m²", m3: "m³", mm3: "mm³", "m3/s": "m³/s", "m3/h": "m³/h", "kg.m2": "kg·m²", "N.m": "N·m", "kN.m": "kN·m", "W/(m2.K)": "W/(m²·K)", "A.h": "Ah", dK: "K", deg: "°", turn: "turns", degC: "°C", Ohm: "Ω" };
/** Four digits that mean something, thousands set apart ("20,400", "0.787"). */
export const number = (v: number) => {
  const digits = v === 0 ? 0 : Math.max(0, 3 - Math.floor(Math.log10(Math.abs(v)))), r = Number(v.toFixed(Math.min(digits, 6)));
  return (Object.is(r, -0) ? 0 : r).toLocaleString("en-GB", { maximumFractionDigits: 6 });
};
const decimals = (v: number) => (String(v).split(".")[1] ?? "").length;
/** A unit as it is read, and what turns a value of the stated unit into it: kelvin reads as °C (as finely as it was stated), radians as degrees. */
function reading(unit = "", v = 1): { sign: string; of: (v: number) => number; span: (v: number) => number } {
  const same = (x: number) => x, by = (k: number) => (x: number) => x * k;
  if (unit === "K") return { sign: "°C", of: (x) => Number((x - 273.15).toFixed(decimals(x))), span: same };
  if (unit === "rad") return { sign: "°", of: by(180 / Math.PI), span: by(180 / Math.PI) };
  if (unit === "kg" && Math.abs(v) >= 2000) return { sign: "t", of: by(.001), span: by(.001) };
  return { sign: SIGNS[unit] ?? (unit === "1" ? "" : unit), of: same, span: same };
}
/** The same for a page that writes its own digits. */
export const sign = (unit: string) => unit === "K" ? { sign: "°C", of: (x: number) => x - 273.15 } : reading(unit);
const joined = (text: string, sign: string) => (sign === "" ? text : sign === "°" ? text + sign : text + " " + sign);
/** A number, or several, with its unit; undefined where the value is not numbers (a list of names, a sentence, a curve). */
export function quantity(f: Pick<Fact, "value" | "unit">): string | undefined {
  const vs = [f.value].flat(); if (!vs.length || vs.length > 4 || !vs.every((v) => typeof v === "number")) return undefined;
  const r = reading(f.unit, vs[0] as number); return joined((vs as number[]).map((v) => number(r.of(v))).join(" · "), r.sign);
}
/** Give or take, and the limits, as sentences under an opened value. */
export function spread(f: Fact): string[] {
  const first = [f.value].flat()[0], r = reading(f.unit, typeof first === "number" ? first : f.allowed?.[1]);
  return [f.range !== undefined && f.range > 0 && `Give or take ${joined(number(r.span(f.range)), r.sign)}.`, f.allowed && `Must lie between ${number(r.of(f.allowed[0]))} and ${joined(number(r.of(f.allowed[1])), r.sign)}.`].filter((x) => typeof x === "string");
}
/** A curve, or the points it is stated at. */
export const isCurve = (f: Fact) => Array.isArray(f.value) && f.value.length > 4 && f.value.every((v) => typeof v === "number");
/** The facts a person reads, those with a written label: in the order they are stated, curves after the single values, what nobody
 *  knows last. The code-named numbers the model is built from are not among them. */
export const sorted = (facts: readonly Fact[]) => {
  const named = facts.filter((f) => !f.coded), rank = (f: Fact) => f.value === undefined ? 2 : isCurve(f) ? 1 : 0;
  return [0, 1, 2].flatMap((r) => named.filter((f) => rank(f) === r));
};
