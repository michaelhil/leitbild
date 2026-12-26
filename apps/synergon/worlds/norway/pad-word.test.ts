// What the page says of a game controller (pad-word.ts).
import { expect, test } from "bun:test"; import { PadWord } from "./pad-word.ts";
test("a controller is told of once when it comes and once when it goes; not for another window in front, and never of a strange device", () => {
  const w = new PadWord(), said = (["none", "strange", "none", "ready", "ready", "away", "ready", "none", "none", "strange", "ready"] as const).map((s) => w.of(s)); expect(said.map((s) => s?.replace(/ (connected|is gone)?\..*/, " $1"))).toEqual([undefined, undefined, undefined, "Game controller connected", undefined, undefined, undefined, "The game controller is gone", undefined, undefined, "Game controller connected"]);
});
