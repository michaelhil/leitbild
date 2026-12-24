// Under sail, simply: the speed a sailing vessel tends to in a stated wind, from five facts of its speed table. Whoever sails it gives the
// law the thrust that holds this speed (`holds`), so the sails pull as a screw would and the water takes the way back as always. Nothing
// else of sailing is here: no heel, no leeway, no loss in a tack beyond the way it loses, no sail that is shortened.
import { turnTo } from "./frame.ts";

/** The facts of a vessel that sails, and their units here: its speeds in one stated wind, close-hauled, with the wind abeam and with the
 *  wind astern, and how close to the wind it sails. A vessel states all five or none. */
export const SAILS = { "wind-speed": "m/s", "angle-close-hauled": "deg", "speed-close-hauled": "m/s", "speed-wind-abeam": "m/s", "speed-wind-astern": "m/s" } as const;
export type Sails = { readonly [fact in keyof typeof SAILS]: number };
/** The wind: where it blows from, degrees true, and how hard, m/s. */
export interface Wind { readonly from: number; readonly speed: number }

/** A vessel's five facts of sailing, or nothing if it states none. */
export const sails = (stated: { readonly [fact in keyof typeof SAILS]?: number | undefined }): Sails | undefined => {
  const facts = Object.keys(SAILS) as (keyof typeof SAILS)[], given = facts.filter(fact => stated[fact] !== undefined);
  if (!given.length) return undefined;
  for (const fact of facts) if (!(stated[fact]! > 0 && Number.isFinite(stated[fact]))) throw new Error(`A vessel that sails states its ${fact} (${SAILS[fact]}), above nought: all five facts of sailing, or none`);
  if (stated["angle-close-hauled"]! >= 90) throw new Error("A vessel sails closer to the wind than 90 degrees");
  return stated as Sails;
};

/** The speed it tends to on a heading, m/s. Closer to the wind than close-hauled the sails do not draw: nought. From close-hauled to the
 *  wind abeam and on to the wind astern, along straight lines between its three stated speeds. In less wind than the stated one, less in
 *  proportion; in more, no more (the sails are taken as shortened). */
export const underSail = (s: Sails, wind: Wind, towards: number) => {
  const off = Math.abs(turnTo(towards, wind.from)), close = s["angle-close-hauled"], hauled = s["speed-close-hauled"], abeam = s["speed-wind-abeam"];
  if (off < close) return 0;
  return (off <= 90 ? hauled + (abeam - hauled) * (off - close) / (90 - close) : abeam + (s["speed-wind-astern"] - abeam) * (off - 90) / 90) * Math.min(1, Math.max(0, wind.speed) / s["wind-speed"]);
};
