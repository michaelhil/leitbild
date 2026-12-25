import { expect, test } from "bun:test"; import { AWAY, Back } from "./back.ts";

const page = () => { const it = { stands: true, held: [] as boolean[], asked: 0 }; return { it, back: new Back(() => { it.asked++; return it.stands; }, (h) => it.held.push(h)) }; };

test("whoever comes back to land that does not stand yet waits for it, told once, and then sees it", () => {
  const { it, back } = page(); it.stands = false;
  expect([back.may(40_000), back.may(16), back.may(16)]).toEqual([false, false, false]); expect(it.held).toEqual([true]);
  it.stands = true; expect([back.may(16), back.may(16)]).toEqual([true, true]); expect(it.held).toEqual([true, false]);
});
test("whoever comes back to where all stands waits for nothing", () => { const { it, back } = page(); expect(back.may(40_000)).toBe(true); expect(it.held).toEqual([]); });
test("while the pictures follow each other nothing is held back or even looked at, however little stands", () => {
  const { it, back } = page(); it.stands = false; expect([back.may(16), back.may(AWAY)]).toEqual([true, true]); expect(it).toMatchObject({ held: [], asked: 0 });
});
test("a go elsewhere ends the waiting: it waits for itself", () => { const { it, back } = page(); it.stands = false; back.may(5000); back.leave(); expect(back.may(16)).toBe(true); expect(it.held).toEqual([true]); });
