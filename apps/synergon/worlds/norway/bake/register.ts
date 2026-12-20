// bun worlds/norway/bake/register.ts <work folder> <zip with GML> ...
// Sorts the national building register (Matrikkelen, building points, Kartverket) into regions: where, which type of building, its number,
// about how old it is and its municipality. The register has no years: its own mark for houses from before 1900, whether it came in when the
// whole country was first taken up (about 1983), and its running number (from 300,000,000 about 2007) tell the age in four steps.
import { national } from "../../../packages/ground/frame.ts"; import { REGISTER } from "./map.ts"; import { Sorter } from "./sort.ts"; import { backFrom } from "./zones.ts";
if (import.meta.main) {
  const [dir, ...from] = process.argv.slice(2) as [string, ...string[]], out = new Sorter(dir + "/regions", "register"); let n = 0, left = 0; const ages = [0, 0, 0, 0, 0];
  for (const f of from) { const zone = Number(/_258(3[1-6])_/.exec(f)?.[1] ?? 33), back = zone === 33 ? undefined : backFrom(zone), text = new TextDecoder(); let rest = "";
    const take = (s: string) => { const pos = /<gml:pos[^>]*>([\d.-]+) ([\d.-]+)/.exec(s), type = /<app:bygningstype>(\d+)</.exec(s), status = /<app:bygningsstatus>([A-Z]+)</.exec(s), no = /<app:bygningsnummer>(\d+)</.exec(s), town = /<app:kommunenummer>(\d+)</.exec(s), came = /<app:opprinnelse>([^<]+)</.exec(s)?.[1] ?? "", age = s.includes("<app:harSefrakminne>true<") ? 1 : +(no?.[1] ?? 0) >= 3e8 ? 4 : came.startsWith("Massiv") ? 2 : came.startsWith("Vanlig") ? 3 : 0; ages[age]!++; if (!pos || !type) return; if (!/^(TB|MB|IG|FA)$/.test(status?.[1] ?? "TB")) { left++; return; } const [e, m] = back ? national(...back(+pos[1]!, +pos[2]!)) : [+pos[1]!, +pos[2]!], E = Math.round(e * 100), N = Math.round(m * 100); n++; out.over(E, N, E, N, REGISTER, [E, N, +type[1]!, +(no?.[1] ?? 0), age, +(town?.[1] ?? 0)]); };
    for await (const part of Bun.spawn(["unzip", "-p", f]).stdout as unknown as AsyncIterable<Uint8Array>) { rest += text.decode(part, { stream: true }); for (let end; (end = rest.indexOf("</app:Bygning>")) >= 0;) { const at = rest.indexOf("<app:Bygning "); if (at >= 0 && at < end) take(rest.slice(at, end)); rest = rest.slice(end + 14); } } }
  out.close(); console.log(`${n} buildings in use, ${left} left out (torn down, never built); age unknown, before 1900, by 1983, later, after 2007: ${ages.join(" ")}`);
}
