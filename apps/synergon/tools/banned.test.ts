// The names that may stand only inside a source's link (tools/banned.ts), as `bun run check` and the tools that read other sites look for them.
import { expect, test } from "bun:test";
import { bannedIn, dec, MAKERS, MODELS, outsideLink } from "./banned.ts";
import { ROOT } from "./timeline.ts";

test("a maker's name and its model number may stand inside a source's link, and nowhere else", () => {
  for (const w of [...MAKERS, ...MODELS]) {
    const link = `https://www.${w}.example/${w}/sheet.pdf?of=${w}#page=3`;
    for (const text of [link, `evidence = "the maker's sheet, page 3: ${link}"`, `[sheet](${link}), page 3`, `<a href="${link}">the maker's sheet</a>`, `{"evidence":"${link}\\nthe maker"}`]) expect([text, outsideLink(text)]).toEqual([text, []]);
    for (const text of [w, `the ${w}h loader`, `[${w}](${link})`, `<a href="${link}">${w}</a>`, `${link} by ${w}`, `http://www.${w}.example/`, `${w}-loader.toml`, `wheel_${w}.png`, `${link}\\ ${w}`]) expect([text, outsideLink(text)]).toEqual([text, [w]]);
    expect(bannedIn(w.toUpperCase(), ROOT)).toEqual([w]); expect(bannedIn(link, ROOT)).toEqual([]);
  }
  for (const w of MAKERS) expect(outsideLink(`https://www.${w}.example/`, true)).toEqual([w]);   // a binary file has no links
});
test("the made-up make and model pass, however they are written", () => {
  for (const text of ["Grovberg HAL-220", "grovberg-hal-220.toml", "HAL220", "hal_220", "HAL 220", "a Grovberg HAL-220 wheel loader"]) expect([text, bannedIn(text, ROOT)]).toEqual([text, []]);
});
test("the operator of the quarry is never named, in a text, a file name or a link; the place name in it alone passes", () => {
  const first = dec("YnJla2tl"), text = (end: string, between: string) => first + between + dec(end);
  for (const end of ["c3RlbmJydWQ=", "c3RlaW5icnVkZA=="]) for (const between of [" ", "-", "_", ""]) for (const name of [text(end, between), text(end, between).toUpperCase(), `scenes/${text(end, between)}/scene.toml`, `https://www.${text(end, between)}.example/`]) expect(bannedIn(name, ROOT).length).toBe(1);
  for (const fine of [first, first + " sluser", "the Halden quarry", "halden-quarry", "a stone quarry south of Halden"]) expect([fine, bannedIn(fine, ROOT)]).toEqual([fine, []]);
});
