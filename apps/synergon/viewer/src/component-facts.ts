// How the component page writes values: units as people read them, and how each value is known. Pure, so it is tested without a page.
import type { Fact } from "../../shared/component-card.ts";
import { number, reading } from "../../packages/bar/words.ts";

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
