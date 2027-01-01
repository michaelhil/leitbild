// The words that may not stand in the repository or leave it (CLAUDE.md). They are read from the machine: private/banned-words.txt in the
// private/ of the main checkout, which every worktree shares (tools/source.ts). Nothing of that list stands here, and what is found is told
// by its line in the list, never by the word. Used by `bun run check` (every file), by the manikin's checks, by the baking of an edition of
// the sea and by the photograph Skill's check-vocabulary.sh, which runs this file on its folders: `bun tools/banned.ts <folder>…`.
//
// The list has one word a line; a line that begins with # is a remark. A heading says how the words after it are looked for, whatever their
// capitals; words before the first heading are [never].
//   [never]                            nowhere: no text, file name, link or binary file
//   [whole word]                       in a text only as evidence of a parameter; found where it stands as a word of its own
//   [only in a link]                   only inside an https link of a text
//   [begins a word, only in a link]    the same, and found only where a word begins; not looked for in a binary file
//   [harmless]                         holds a word of the list harmlessly: taken out before the search
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { mainCheckout } from "./source.ts";

/** A word of the list and its line there. */
export interface Listed { word: string; line: number }
export interface Names { never: Listed[]; whole: Listed[]; link: Listed[]; start: Listed[]; harmless: Listed[] }
const HEADINGS = new Map<string, keyof Names>([["never", "never"], ["whole word", "whole"], ["only in a link", "link"], ["begins a word, only in a link", "start"], ["harmless", "harmless"]]);

/** Where the list of a program lies. */
export const privateWordsFile = (root: string) => join(mainCheckout(root), "private", "banned-words.txt");
/** What a check says where the list cannot be. */
export const NOT_CHECKED = "NOT CHECKED for the listed words: GitHub's machines have no list";
/** How a found word is told. */
export const told = (l: Listed) => `the word on line ${l.line} of the private list`;
const count = (n: Names) => n.never.length + n.whole.length + n.link.length + n.start.length;

export function readNames(text: string): Names {
  const names: Names = { never: [], whole: [], link: [], start: [], harmless: [] };
  let kind: keyof Names = "never";
  for (const [i, raw] of text.split("\n").entries()) {
    const word = raw.trim().toLowerCase(), heading = /^\[(.*)\]$/.exec(word);
    if (!word || word.startsWith("#")) continue;
    if (!heading) { names[kind].push({ word, line: i + 1 }); continue; }
    const known = HEADINGS.get(heading[1]!);
    if (!known) throw new Error(`line ${i + 1} of the private list of words is no heading that is known; known are ${[...HEADINGS.keys()].map((h) => `[${h}]`).join(", ")}`);
    kind = known;
  }
  return names;
}
/** The list of this machine. A machine without one, or with an empty one, is an error, so that no check passes for want of it; null only on
 *  GitHub, which cannot have it: who asks then says NOT_CHECKED. */
export function namesOf(root: string, env: Record<string, string | undefined> = process.env): Names | null {
  const f = privateWordsFile(root);
  if (!existsSync(f)) {
    if (env.GITHUB_ACTIONS === "true") return null;
    throw new Error(`no list of words at ${f}, so nothing can be checked against it; bring it from a machine that has it (tools/banned.ts says how it is written)`);
  }
  const names = readNames(readFileSync(f, "utf8"));
  if (!count(names)) throw new Error(`the list of words at ${f} is empty, so nothing can be checked against it`);
  return names;
}

const literal = (w: string) => w.replace(/[.*+?^${}()|[\]\\\/-]/g, "\\$&");
/** A text as it is searched: lower-cased, the harmless words taken out. */
export const searched = (text: string, names: Names) => names.harmless.reduce((t, h) => t.split(h.word).join(""), text.toLowerCase());
/** Whether the word stands in a searched text as a word of its own. */
export const standsAlone = (low: string, l: Listed) => new RegExp(`\\b${literal(l.word)}\\b`).test(low);
/** The words for links only that a searched text has outside its links (a link ends at a blank, a quote, a bracket, a bar or a backslash).
 *  Some count only where a word begins, so that a made-up one may end alike. A binary file has no links, and is not read for those: a few
 *  signs turn up in it by chance. */
export function outsideLink(low: string, names: Names, binary = false): Listed[] {
  const text = binary ? low : low.replace(/https:\/\/[^\s"'`<>()[\]{}|\\]+/g, "");
  return [...names.link.filter((l) => text.includes(l.word)), ...names.start.filter((l) => !binary && new RegExp(`(?<![a-z0-9])${literal(l.word)}`).test(text))];
}
/** Every listed word found in a text. */
export function bannedIn(text: string, names: Names): Listed[] {
  const low = searched(text, names), apart = low.replaceAll("-", " ");
  return [...names.never.filter((l) => low.includes(l.word)), ...names.whole.filter((l) => standsAlone(apart, l)), ...outsideLink(low, names)];
}

/** The text files of some folders and their names. Exit: 0 clean, or on GitHub, which has no list; 1 found; 2 nothing could be checked. */
function main(folders: string[]): number {
  const root = join(import.meta.dir, ".."), files = folders.flatMap((d) => existsSync(d) ? readdirSync(d, { recursive: true, encoding: "utf8" }).map((f) => join(d, f)) : [])
    .filter((f) => /\.(md|sh|toml|json|txt|ts|py)$/.test(f) && statSync(f).isFile()).sort();
  if (!files.length) { console.error("listed words: no file to check; give one folder or more"); return 2; }
  let names: Names | null;
  try { names = namesOf(root); } catch (e) { console.error(`listed words: ${(e as Error).message}`); return 2; }
  if (!names) { console.log(`listed words: ${NOT_CHECKED}`); return 0; }
  let hits = 0;
  for (const f of files) {
    const at = relative(root, f).replaceAll("\\", "/"), tell = (where: string, found: Listed[]) => { for (const l of found) { hits++; console.log(`${where}: ${told(l)}`); } };
    tell(`${at} (file name)`, bannedIn(at.split("/").at(-1)!, names));
    readFileSync(f, "utf8").split("\n").forEach((line, i) => tell(`${at}:${i + 1}`, bannedIn(line, names)));
  }
  console.log(`listed words: ${count(names)} words, ${files.length} files, ${hits} found`);
  return hits ? 1 : 0;
}
if (import.meta.main) process.exit(main(process.argv.slice(2)));
