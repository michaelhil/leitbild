// The names that must never appear in the repository or leave it (CLAUDE.md): the rig maker's and the customer's,
// stored encoded so that this file does not contain them, plus one per line in private/banned-words.txt when that
// file is on this machine: in the private/ of the main checkout, which every worktree shares (tools/source.ts). Used by `bun run check` (every file) and by `bun run rig` (a group name sent to a
// remote server).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { mainCheckout } from "./source.ts";

export const dec = (s: string) => Buffer.from(s, "base64").toString("utf8");
/** the operator of the quarry that one scene shows ("the Halden quarry"), as two words or one, however they are joined: the first alone is an ordinary place name */
const QUARRY = ["c3Rlbg==", "c3RlaW4="].flatMap((w) => ["", " ", "-", "_"].map((between) => dec("YnJla2tl") + between + dec(w)));
/** never, in any spelling, in any file or file name (binary files included) */
export const NEVER = [...["aGl2ZQ==", "ZmVpcmluZw==", "cmlndHdpbg=="].map(dec), ...QUARRY];   // the third: the project's retired name (renamed 2026-11-25)
/** device makers: only in parameter evidence */
export const VENDORS = ["ZmFuYXRlYw==", "c2Ftc3VuZw==", "bG9naXRlY2g=", "ZWxv"].map(dec);
/** a maker of a machine modelled from open documents, and the machine's model number: only inside a source's link in a text file */
export const MAKERS = ["dm9sdm8=", "emV0dGVyYmVyZw==", "aXN0cmFpbA==", "c2Nhbmlh", "ZWdlbmVz", "cm9zZW5iYXVlcg==", "c3RhZGxlcg==", "YWxzdG9t",
  /* of the vessels and the ferry landing */ "eWFtYWhh", "c3V6dWtp", "YXNrZWxhZGRlbg==", "eWFtYXJpbg==", "ZG9tZXRpYw==", "c2VmaW5l", "bXVsdGktbWFyaXRpbWU=", "c3RlbW1hbm4=", "aGFsbGJlcmc=", "c2lldGFz", "aGVucmlrZQ==", "c2thZ2Vybg==", "c2Ftc2tpcA=="].map(dec), MODELS = ["bDIyMA==", "Zm14", "emQ0", "djkw", "ZmxpcnQ=", "Y29yYWRpYQ==", "bW0xMzk=", "YXppcHVsbA==", "aHIzNDA=", "Z2FyZDEy", "Ymw1Mg==", "Ymw1Mw=="].map(dec);
/** Those of them that a lower-cased text has outside its links (a link ends at a blank, a quote, a bracket, a bar or a backslash). A model number
 *  counts where a word begins, so a made-up one may end alike. A binary file has no links, and is read for the makers only: four signs turn up
 *  in it by chance. */
export function outsideLink(low: string, binary = false): string[] {
  const text = binary ? low : low.replace(/https:\/\/[^\s"'`<>()[\]{}|\\]+/g, "");
  return [...MAKERS.filter((w) => text.includes(w)), ...MODELS.filter((w) => !binary && new RegExp(`(?<![a-z0-9])${w}`).test(text))];
}
/** a word that contains a NEVER word harmlessly */
export const ALLOWED = dec("YXJjaGl2ZQ==");
/** Where the private word list of a program lies (it need not be there). */
export const privateWordsFile = (root: string) => join(mainCheckout(root), "private", "banned-words.txt");
const lists = new Map<string, string[]>();
/** The words of the private list, lower-cased; none when there is no list. Read once per program. */
export function extraWords(root: string): string[] {
  let words = lists.get(root);
  if (!words) { const f = privateWordsFile(root); lists.set(root, words = existsSync(f) ? readFileSync(f, "utf8").split("\n").map((l) => l.trim().toLowerCase()).filter((l) => l && !l.startsWith("#")) : []); }
  return words;
}
/** the banned words found in a text (lower-cased; the allowed word removed first) */
export function bannedIn(text: string, root: string): string[] {
  const low = text.toLowerCase().split(ALLOWED).join("");
  return [...[...NEVER, ...extraWords(root), ...VENDORS].filter((w) => (VENDORS.includes(w) ? new RegExp(`\\b${w}\\b`).test(low.replaceAll("-", " ")) : low.includes(w))), ...outsideLink(low)];
}
