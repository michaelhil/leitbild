import { expect, test } from "bun:test"; import { joined } from "./make.ts"; import type { P } from "./data.ts";
const deck = (line: P[], kind = "primary", width = 7) => ({ line, kind, width });
test("pieces of one bridge drawn end to end are laid as one deck, whichever way each runs; a fork and a pier are left", () => {
  const one = joined([deck([[0, 0], [10, 0]]), deck([[25, 0], [10, 0]], "primary", 9)]);
  expect(one).toHaveLength(1); expect(one[0]!.line).toEqual([[0, 0], [10, 0], [25, 0]]); expect(one[0]!.width).toBe(9);
  const three = joined([deck([[0, 0], [10, 0]]), deck([[10, 0], [20, 0]]), deck([[10, 0], [10, 10]])]); expect(three).toHaveLength(3);
  expect(joined([deck([[0, 0], [10, 0]]), deck([[10, 0], [20, 0]], "footway")])).toHaveLength(2);
  expect(joined([deck([[0, 0], [10, 0]], "pier"), deck([[10, 0], [20, 0]], "pier")])).toHaveLength(2);
  const chain = joined([deck([[20, 0], [30, 0]]), deck([[0, 0], [10, 0]]), deck([[20, 0], [10, 0]])]); expect(chain).toHaveLength(1); expect(chain[0]!.line).toHaveLength(4);
});
