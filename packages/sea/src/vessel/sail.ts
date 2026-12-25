// Under sail, simply: the speed a sailing vessel tends to in a wind, from its speed table, which is five facts. Whoever sails it gives the
// law the thrust that holds this speed (`holds`), so the sails pull as a screw would and the water takes the way back as always. Nothing
// else of sailing is here: no heel, no leeway, no loss in a tack beyond the way it loses, no sail that is shortened.
import { turnTo } from "./frame.ts";

/** The facts of a vessel that sails, and their units here: the winds of its speed table, weakest first, and for each of them how close to
 *  the wind it sails and its speeds close-hauled, with the wind abeam and with the wind astern. A vessel states all five or none. */
export const SAILS = { "wind-speed": "m/s", "angle-close-hauled": "deg", "speed-close-hauled": "m/s", "speed-wind-abeam": "m/s", "speed-wind-astern": "m/s" } as const;
export type Sails = { readonly [fact in keyof typeof SAILS]: readonly number[] };
/** The wind: where it blows from, degrees true, and how hard, m/s. */
export interface Wind { readonly from: number; readonly speed: number }

/** A vessel's five facts of sailing, or nothing if it states none. */
export const sails = (stated: { readonly [fact in keyof typeof SAILS]?: readonly number[] | undefined }): Sails | undefined => {
  const facts = Object.keys(SAILS) as (keyof typeof SAILS)[], given = facts.filter(fact => stated[fact] !== undefined);
  if (!given.length) return undefined;
  for (const fact of facts) if (!stated[fact]?.length || !stated[fact]!.every(x => x > 0 && Number.isFinite(x))) throw new Error(`A vessel that sails states its ${fact} (${SAILS[fact]}), above nought: all five facts of sailing, or none`);
  const winds = stated["wind-speed"]!;
  if (winds.some((w, i) => i > 0 && w <= winds[i - 1]!)) throw new Error("The winds of a speed table stand weakest first");
  for (const fact of facts) if (stated[fact]!.length !== winds.length) throw new Error(`${fact}: ${stated[fact]!.length} figures for ${winds.length} winds`);
  if (stated["angle-close-hauled"]!.some(a => a >= 90)) throw new Error("A vessel sails closer to the wind than 90 degrees");
  return stated as Sails;
};

/** The speed it tends to on a heading, m/s. Closer to the wind than close-hauled the sails do not draw: nought. From close-hauled to the
 *  wind abeam and on to the wind astern, along straight lines between its three speeds; between two winds of its table along straight
 *  lines too. In less wind than the weakest, less in proportion; in more than the strongest, no more (the sails are taken as shortened). */
export const underSail = (s: Sails, wind: Wind, towards: number) => {
  const winds = s["wind-speed"], blows = Math.min(winds.at(-1)!, Math.max(winds[0]!, wind.speed)), i = Math.max(1, winds.findIndex(w => w >= blows)), part = winds.length > 1 ? (blows - winds[i - 1]!) / (winds[i]! - winds[i - 1]!) : 0;
  const at = (fact: keyof Sails) => s[fact][i - 1]! + (part ? part * (s[fact][i]! - s[fact][i - 1]!) : 0);
  const off = Math.abs(turnTo(towards, wind.from)), close = at("angle-close-hauled"), hauled = at("speed-close-hauled"), abeam = at("speed-wind-abeam");
  if (off < close) return 0;
  return (off <= 90 ? hauled + (abeam - hauled) * (off - close) / (90 - close) : abeam + (at("speed-wind-astern") - abeam) * (off - 90) / 90) * Math.min(1, Math.max(0, wind.speed) / winds[0]!);
};
