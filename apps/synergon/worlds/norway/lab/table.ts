// The settings table of the lab's README, made from the settings' own descriptions (../settings.ts), so that it cannot go stale.
//   bun worlds/norway/lab/table.ts      writes it into README.md between its two markers; lab.test.ts fails while it differs
import { join } from "node:path"; import { SETTINGS, type Setting } from "../settings.ts";
export const README = join(import.meta.dir, "README.md"), MARKS = ["<!-- settings: made by `bun worlds/norway/lab/table.ts` -->", "<!-- end of settings -->"] as const;
export const table = () => ["| Setting | Default | Range | Shows | What it does |", "|---|---|---|---|---|", ...Object.entries(SETTINGS).map(([k, s]: [string, Setting]) => `| ${k} | ${s.value} | ${typeof s.value === "boolean" ? "true, false" : `${s.min} to ${s.max}${s.whole ? ", whole" : ""}`} | ${s.shows === "now" ? "now" : "after rebuild"} | ${s.what} |`)].join("\n");
/** The README with the table of now between its markers. */
export const written = (text: string) => { const [a, b] = MARKS, i = text.indexOf(a), j = text.indexOf(b); if (i < 0 || j < i) throw new Error(`${README} lacks the markers of the settings table`); return text.slice(0, i + a.length) + "\n" + table() + "\n" + text.slice(j); };
if (import.meta.main) { const t = await Bun.file(README).text(), w = written(t); if (w !== t) await Bun.write(README, w); console.log(w === t ? "the table was current" : "table written"); }
