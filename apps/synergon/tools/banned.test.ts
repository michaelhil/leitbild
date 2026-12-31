// How the listed words are looked for (tools/banned.ts), with a made-up list: no word of the real one stands here.
import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { bannedIn, namesOf, outsideLink, privateWordsFile, readNames, searched, told } from "./banned.ts";

const LIST = `# a remark
Zanfib
two plombs

[whole word]
quil
[Only in a link]
marlowint
[begins a word, only in a link]
# another remark
zq90
[harmless]
zanfibers
`;
const names = readNames(LIST), found = (text: string) => bannedIn(text, names).map((l) => l.word);

test("the list is read by its headings; words before the first are never allowed, and each keeps its line", () => {
  expect(names).toEqual({ never: [{ word: "zanfib", line: 2 }, { word: "two plombs", line: 3 }], whole: [{ word: "quil", line: 6 }], link: [{ word: "marlowint", line: 8 }], start: [{ word: "zq90", line: 11 }], harmless: [{ word: "zanfibers", line: 13 }] });
  expect(readNames(LIST.replaceAll("\n", "\r\n"))).toEqual(names);
});
test("a heading that is not known is an error, and the error does not repeat it", () => {
  let said = ""; try { readNames("a\n[zanfib]\nb"); } catch (e) { said = (e as Error).message; }
  expect(said).toContain("line 2"); expect(said).not.toContain("zanfib");
});
test("a word that is never allowed is found in any capitals, in a name and in a link; the harmless word that holds it passes", () => {
  for (const text of ["zanfib", "ZANFIB", "a_zanfib_b.png", "https://www.zanfib.example/", "xzanfibx"]) expect([text, found(text)]).toEqual([text, ["zanfib"]]);
  for (const text of ["zanfibers", "Two Zanfibers", "two", "plombs"]) expect([text, found(text)]).toEqual([text, []]);
  expect(found("zanfibers and zanfib")).toEqual(["zanfib"]);
});
test("a whole word is found only where it stands alone", () => {
  for (const text of ["quil", "a Quil.", "quil-7.toml"]) expect([text, found(text)]).toEqual([text, ["quil"]]);
  for (const text of ["quilt", "tranquil"]) expect([text, found(text)]).toEqual([text, []]);
});
test("a word for links only may stand inside a source's link, and nowhere else", () => {
  for (const w of ["marlowint", "zq90"]) {
    const link = `https://www.${w}.example/${w}/sheet.pdf?of=${w}#page=3`, out = (text: string) => outsideLink(searched(text, names), names).map((l) => l.word);
    for (const text of [link, `evidence = "the sheet, page 3: ${link}"`, `[sheet](${link}), page 3`, `<a href="${link}">the sheet</a>`, `{"evidence":"${link}\\nthe sheet"}`]) expect([text, out(text)]).toEqual([text, []]);
    for (const text of [w, `the ${w}h loader`, `[${w}](${link})`, `<a href="${link}">${w}</a>`, `${link} by ${w}`, `http://www.${w}.example/`, `${w}-loader.toml`, `wheel_${w}.png`, `${link}\\ ${w}`]) expect([text, out(text)]).toEqual([text, [w]]);
    expect(found(w.toUpperCase())).toEqual([w]); expect(found(link)).toEqual([]);
  }
  for (const text of ["azq90", "HAZQ90", "7zq90"]) expect([text, found(text)]).toEqual([text, []]);   // counts only where a word begins
  expect(outsideLink("https://www.marlowint.example/ zq90", names, true).map((l) => l.word)).toEqual(["marlowint"]);   // a binary file has no links
});
test("a found word is told by its line, never by itself", () => { expect(bannedIn("marlowint", names).map(told)).toEqual(["the word on line 8 of the private list"]); });
test("a machine without the list, or with an empty one, is an error; only GitHub may lack it", () => {
  const root = mkdtempSync(join(tmpdir(), "synergon-words-")), file = privateWordsFile(root);
  try {
    expect(() => namesOf(root, {})).toThrow("no list of words"); expect(() => namesOf(root, { CI: "true" })).toThrow("no list of words");
    expect(namesOf(root, { GITHUB_ACTIONS: "true" })).toBeNull();
    mkdirSync(dirname(file), { recursive: true });
    for (const empty of ["", "# only a remark\n[never]\n", "[harmless]\nzanfibers\n"]) { writeFileSync(file, empty); for (const env of [{}, { GITHUB_ACTIONS: "true" }]) expect(() => namesOf(root, env)).toThrow("is empty"); }
    writeFileSync(file, LIST); expect(namesOf(root, {})).toEqual(names); expect(namesOf(root, { GITHUB_ACTIONS: "true" })).toEqual(names);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
