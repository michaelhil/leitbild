// bun tools/edition.ts <asset@version> <folder> — builds one edition of the room library from source into the folder: one of the several
// processes in which `bun run check` builds them side by side (tools/check.ts, the row "editions").
import { buildEdition, editions } from "../server/room-library.ts";

const [name, dir] = process.argv.slice(2), edition = editions.find((e) => e.asset + "@" + e.version === name);
if (!edition || !dir) { console.error("bun tools/edition.ts <asset@version> <folder>"); process.exit(2); }
try { const r = await buildEdition(edition, dir, ""); if (r && !r.kept) console.log("built here: " + name + " (" + r.why + ")"); } catch (e: any) { console.error(e.message); process.exit(1); }
