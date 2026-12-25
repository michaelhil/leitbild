// bun worlds/norway/bake/sea-fetch.ts <downloads folder> [item …]     fetches what the sea file is made of (./sea.ts), once
// Each item goes into a folder of its own, <downloads folder>/<item>, with a record.json: every address, the licence and credit, when it
// was fetched, bytes and SHA-256 of every file. An item that has its record is left alone; an item stops at its cap. Free and open sources
// only: no account, no key, no address of ours; the client names itself plainly. Each national download needs the owner's own yes
// (wiki 79-geo-data/process.md): the yes for these is of 24 December 2026.
// The files are untrusted data: they are read by ./sea.ts and never run.
import { mkdirSync, existsSync } from "node:fs"; import { join } from "node:path";

const CLIENT = "data-catalogue-client/1.0", HEAD = { "User-Agent": CLIENT, "X-Client": "data-catalogue-client" };
export interface Kept { file: string; url: string; bytes: number; sha256: string }
interface Item { what: string; publisher: string; licence: string; credit: string; page: string; /** Bytes at which the item stops. */ cap: number; fetch: (dir: string, keep: Keep) => Promise<void> }
type Keep = (file: string, url: string, body: ReadableStream<Uint8Array> | Uint8Array | string) => Promise<number>;

const GEONORGE = "https://nedlasting.geonorge.no/geonorge/", KYV = "https://services.kystverket.no/wfs.ashx", MARKS = "https://maps.kystverket.cloudgis.no/enterprise/rest/services/PROD/nfs_sistop_ekstern_prod/MapServer",
  NVDB = "https://nvdbapiles.atlas.vegvesen.no/vegobjekter/api/v4/vegobjekter", ROUTES = "https://kystverket.avadaptive.no/api/kyv/routeinfo/v1/rtz/routes";
/** An answer; asked again, at most four times, only where the line broke or the server says the fault is its own. A refusal (4xx) is final. */
const ask = async (url: string, init: RequestInit = {}) => { for (let n = 0; ; n++) { let r: Response | undefined; try { r = await fetch(url, { ...init, headers: { ...HEAD, ...init.headers }, signal: AbortSignal.timeout(600_000) }); } catch (e) { if (n > 3) throw e; }
  if (r?.ok) return r; if (r && (n > 3 || r.status < 500)) throw new Error(`${url}: answer ${r.status}`); await Bun.sleep(2000 * 2 ** n); } };

/** The files of a zip on a server, from its directory at the end: nothing else of it is fetched. */
async function zipDirectory(url: string) {
  const size = Number((await ask(url, { method: "HEAD" })).headers.get("content-length")), range = async (a: number, b: number) => new DataView(await (await ask(url, { headers: { Range: `bytes=${a}-${b}` } })).arrayBuffer());
  const tail = await range(Math.max(0, size - 65_536), size - 1); let e = tail.byteLength - 22; while (e >= 0 && tail.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error(`${url}: no zip directory`);
  let n = tail.getUint16(e + 10, true), long = tail.getUint32(e + 12, true), at = tail.getUint32(e + 16, true);
  if (e >= 20 && tail.getUint32(e - 20, true) === 0x07064b50) { const p = Number(tail.getBigUint64(e - 12, true)), r = await range(p, p + 55); n = Number(r.getBigUint64(32, true)); long = Number(r.getBigUint64(40, true)); at = Number(r.getBigUint64(48, true)); }
  const c = await range(at, at + long - 1), text = new TextDecoder(), rows: { name: string; packed: number; whole: number; at: number; method: number }[] = []; let p = 0;
  for (let k = 0; k < n; k++) { let packed = c.getUint32(p + 20, true), whole = c.getUint32(p + 24, true), from = c.getUint32(p + 42, true); const nl = c.getUint16(p + 28, true), xl = c.getUint16(p + 30, true), cl = c.getUint16(p + 32, true);
    for (let x = p + 46 + nl; x + 4 <= p + 46 + nl + xl;) { const id = c.getUint16(x, true), len = c.getUint16(x + 2, true); if (id === 1) { let q = x + 4; if (whole === 0xffffffff) { whole = Number(c.getBigUint64(q, true)); q += 8; } if (packed === 0xffffffff) { packed = Number(c.getBigUint64(q, true)); q += 8; } if (from === 0xffffffff) from = Number(c.getBigUint64(q, true)); } x += 4 + len; }
    rows.push({ name: text.decode(new Uint8Array(c.buffer, c.byteOffset + p + 46, nl)), packed, whole, at: from, method: c.getUint16(p + 10, true) }); p += 46 + nl + xl + cl; }
  return { rows, range };
}
/** Members of a zip on a server, each fetched by its range and kept inflated under its own last name. */
async function fromZip(url: string, wanted: (name: string) => boolean, keep: Keep) {
  const { rows, range } = await zipDirectory(url);
  for (const r of rows.filter((r) => wanted(r.name) && !r.name.endsWith("/"))) { const h = await range(r.at, r.at + 29), from = r.at + 30 + h.getUint16(26, true) + h.getUint16(28, true), name = r.name.split("/").pop()!;
    if (r.method !== 0 && r.method !== 8) throw new Error(`${r.name}: packed in a way this script does not read (${r.method})`);
    const body = r.packed ? (await ask(url, { headers: { Range: `bytes=${from}-${from + r.packed - 1}` } })).body! : new Uint8Array(0);
    const n = await keep(name, `${url}#${r.name}`, r.method === 8 && r.packed ? (body as ReadableStream<Uint8Array>).pipeThrough(new DecompressionStream("deflate-raw") as unknown as ReadableWritablePair<Uint8Array, Uint8Array>) : body); if (n !== r.whole) throw new Error(`${r.name}: ${n} bytes, the zip says ${r.whole}`); }
}
/** The tables of a file geodatabase in a zip that carry these names (./fgdb.ts reads them), with the catalogue that names them. */
async function tablesOf(url: string, names: string[], dir: string, keep: Keep) {
  const file = (n: number, end: string) => "a" + n.toString(16).padStart(8, "0") + end, member = (set: Set<string>) => (name: string) => set.has(name.split("/").pop()!);
  await fromZip(url, member(new Set([1, 2, 3, 4].flatMap((n) => [file(n, ".gdbtable"), file(n, ".gdbtablx")]))), keep);
  const { tables } = await import("./fgdb.ts"), all = tables(dir), want = new Set<string>(); for (const name of names) { const n = all.get(name); if (n === undefined) throw new Error(`${url}: no table "${name}"; it has ${[...all.keys()].join(", ")}`); want.add(file(n, ".gdbtable")); want.add(file(n, ".gdbtablx")); }
  await fromZip(url, member(want), keep); await keep("tables.json", url, JSON.stringify(Object.fromEntries(names.map((name) => [name, all.get(name)]))));
}
/** Every row of a layer of the marks service, as GeoJSON in longitude and latitude, without the fields that name a person. */
async function marksLayer(id: number, name: string, keep: Keep) {
  const about = await (await ask(`${MARKS}/${id}?f=json`)).json() as { fields: { name: string }[] }, fields = about.fields.map((f) => f.name).filter((f) => !/_av$|^shape$|^st_|ephorte/i.test(f)), rows: unknown[] = [];
  for (let from = 0; ; from += 1000) { const url = `${MARKS}/${id}/query?where=1%3D1&outFields=${fields.join(",")}&orderByFields=objectid&resultOffset=${from}&resultRecordCount=1000&f=geojson`, page = await (await ask(url)).json() as { features?: unknown[]; error?: unknown };
    if (!page.features) throw new Error(`${url}: ${JSON.stringify(page.error ?? page).slice(0, 300)}`); rows.push(...page.features); if (page.features.length < 1000) break; }
  await keep(`${name}.geojson`, `${MARKS}/${id}/query`, JSON.stringify({ type: "FeatureCollection", features: rows }));
}
/** Every object of a type of the road database, page after page. */
async function roadObjects(type: number, keep: Keep) {
  const all: unknown[] = []; let url: string | undefined = `${NVDB}/${type}?antall=800&inkluder=egenskaper,geometri,lokasjon,metadata,relasjoner&srid=5973`;
  while (url) { const page = await (await ask(url, { headers: { Accept: "application/json" } })).json() as { objekter: unknown[]; metadata: { returnert: number; neste?: { start: string } } }; all.push(...page.objekter); url = page.metadata.returnert && page.metadata.neste ? `${NVDB}/${type}?antall=800&inkluder=egenskaper,geometri,lokasjon,metadata,relasjoner&srid=5973&start=${encodeURIComponent(page.metadata.neste.start)}` : undefined; }
  await keep(`${type}.json`, `${NVDB}/${type}`, JSON.stringify(all));
}

const KARTVERKET = { publisher: "Kartverket", licence: "CC BY 4.0", credit: "© Kartverket" }, KYSTVERKET = { publisher: "Kystverket", licence: "NLOD 2.0", credit: "Contains data under the Norwegian licence for Open Government data (NLOD) distributed by Kystverket" };
/** The tables of the chart's depth data the sea file reads. Left in the archive: the depth curves (the borders of the depth areas), the soundings, harbour works. */
export const DEPTH_TABLES = ["dybdeareal", "landareal", "torrfall", "grunne", "skjer", "fareomrade", "ikkekartlagtsjomaltomr"];
export const ITEMS: Record<string, Item> = {
  "30-sea-depth": { ...KARTVERKET, what: "Sjøkart - Dybdedata, all of Norway, UTM 33: depth areas, land, drying areas, shoals, rocks, danger areas, unsurveyed areas (file geodatabase tables, inflated)", page: "https://kartkatalog.geonorge.no/metadata/2751aacf-5472-4850-a208-3532a51c529a", cap: 2.4e9,
    fetch: (dir, keep) => tablesOf(GEONORGE + "Basisdata/Dybdedata/FGDB/Basisdata_0000_Norge_25833_Dybdedata_FGDB.zip", DEPTH_TABLES, dir, keep) },
  "37-sea-quality": { ...KARTVERKET, what: "Sjøkart - Dybdedata, all of Norway, UTM 33: the zones that say how well each water was surveyed (file geodatabase table datakvalitet, inflated)", page: "https://kartkatalog.geonorge.no/metadata/2751aacf-5472-4850-a208-3532a51c529a", cap: 1.2e8,
    fetch: (dir, keep) => tablesOf(GEONORGE + "Basisdata/Dybdedata/FGDB/Basisdata_0000_Norge_25833_Dybdedata_FGDB.zip", ["datakvalitet"], dir, keep) },
  "31-sea-levels": { ...KARTVERKET, what: "NN2000 over sjøkartnull and Middelvann over sjøkartnull: the land's zero and mean sea level over chart zero, as grids", page: "https://kartkatalog.geonorge.no/?text=sj%C3%B8kartnull", cap: 4e7,
    fetch: async (_, keep) => { for (const name of ["NN2000OverSjokartnull", "MiddelvannOverSjokartnull"]) await fromZip(`${GEONORGE}Basisdata/${name}/GeoTIFF/Basisdata_0000_Norge_9999_${name}_GeoTIFF.zip`, () => true, keep); } },
  "32-sea-fairways": { ...KYSTVERKET, what: "Hovedled og Biled (lines) and Hovedled og Biled, arealavgrensning (areas), all of Norway, UTM 33, GML", page: "https://kartkatalog.geonorge.no/metadata/8ff1538a-a93c-4391-8d6f-3555fc37819c", cap: 1.5e8,
    fetch: async (_, keep) => { for (const name of ["HovedledBiled", "HovedledBiledArealavgrensning"]) await fromZip(`${GEONORGE}Samferdsel/${name}/GML/Samferdsel_0000_Norge_25833_${name}_GML.zip`, () => true, keep); } },
  "33-sea-traffic": { ...KYSTVERKET, what: "Traffic separation schemes, traffic service areas, two-way fairways, precautionary areas, recommended routes between the schemes, anchorages, pilot boarding places (GML)", page: "https://kart.kystverket.no/sjotrafikkforskrift", cap: 2e7,
    fetch: async (_, keep) => { for (const [layer, name] of [[706, "separation"], [696, "service-areas"], [104, "two-way"], [102, "precaution"], [702, "recommended"], [151, "anchorages"], [29, "pilot-boarding"]] as const) { const url = `${KYV}?service=WFS&version=1.1.0&request=GetFeature&typeName=layer_${layer}`; await keep(`${name}.gml`, url, (await ask(url)).body!); } } },
  "34-sea-marks": { ...KYSTVERKET, what: "Navigasjonsinstallasjon: lights with their sectors, fixed and floating marks, racons, leading lines (GeoJSON, longitude and latitude; without the fields that name who entered a row)", page: "https://kartkatalog.geonorge.no/metadata/94b8c392-e2c8-426a-8dbe-ae828049a1df", cap: 1.5e8,
    fetch: async (_, keep) => { for (const [id, name] of [[3, "lights"], [4, "lit-marks"], [7, "sectors"], [8, "racons"], [9, "fixed-marks"], [10, "floating-marks"], [12, "leading-lights"], [13, "leading-marks"]] as const) await marksLayer(id, name, keep); } },
  "35-sea-routes": { ...KYSTVERKET, what: "Referanseruter for navigasjon: every published reference route, as the service gives it in JSON", page: "https://kartkatalog.geonorge.no/metadata/25b83fc1-f2bd-4052-bd2d-bd949ac0f402", cap: 1.5e8,
    fetch: async (_, keep) => { const list = await (await ask(`${ROUTES}/list`)).json() as { routenumber: string }[], routes: unknown[] = []; for (const r of list) routes.push(await (await ask(`${ROUTES}/${r.routenumber}`)).json()); await keep("list.json", `${ROUTES}/list`, JSON.stringify(list)); await keep("routes.json", `${ROUTES}/<route number>`, JSON.stringify(routes)); } },
  "36-sea-ferries": { publisher: "Statens vegvesen", licence: "NLOD 2.0", credit: "Contains data under the Norwegian licence for Open Government data (NLOD) distributed by Statens vegvesen (NVDB)", what: "National road database: ferry quays (type 64), ferry links (770), ferry ramps (974) with what they belong to, all of Norway, EPSG:5973", page: "https://dataut.vegvesen.no/en/dataset/nvdb-les-nasjonal-vegdatabank", cap: 6e7,
    fetch: async (_, keep) => { for (const type of [64, 770, 974]) await roadObjects(type, keep); } },
};

if (import.meta.main) {
  const [root, ...asked] = process.argv.slice(2); if (!root) { console.error(`bun worlds/norway/bake/sea-fetch.ts <downloads folder> [item …]\nitems: ${Object.keys(ITEMS).join(", ")}`); process.exit(1); }
  for (const name of asked.length ? asked : Object.keys(ITEMS)) { const item = ITEMS[name]; if (!item) throw new Error(`no item "${name}"`); const dir = join(root, name);
    if (existsSync(join(dir, "record.json"))) { console.log(`${name}: has its record, left alone`); continue; } mkdirSync(dir, { recursive: true });
    const began = Date.now(), files: Kept[] = []; let total = 0;
    const keep: Keep = async (file, url, body) => { const hash = new Bun.CryptoHasher("sha256"), w = Bun.file(join(dir, file)).writer(); let bytes = 0; const take = (c: Uint8Array) => { bytes += c.length; total += c.length; if (total > item.cap) throw new Error(`${name}: over its cap of ${item.cap} bytes at ${file}`); hash.update(c); w.write(c); };
      if (typeof body === "string") take(new TextEncoder().encode(body)); else if (body instanceof Uint8Array) take(body); else { let waiting = 0; for await (const c of body as unknown as AsyncIterable<Uint8Array>) { take(c); if ((waiting += c.length) > 32 << 20) { waiting = 0; await w.flush(); } } } await w.end(); files.push({ file, url, bytes, sha256: hash.digest("hex") }); return bytes; };
    await item.fetch(dir, keep);
    await Bun.write(join(dir, "record.json"), JSON.stringify({ item: name, yes: "owner, 24 December 2026: all downloads on the maritime plan's list", what: item.what, publisher: item.publisher, page: item.page, licence: item.licence, credit: item.credit, fetched: new Date(began).toISOString(), seconds: Math.round((Date.now() - began) / 1000), bytes: total, cap: item.cap, client: CLIENT, files }, null, 1));
    console.log(`${name}: ${files.length} files, ${(total / 1e6).toFixed(1)} MB, ${Math.round((Date.now() - began) / 1000)} s`); }
}
