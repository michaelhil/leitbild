// The local installation publishes exact asset releases. The same bytes supply the viewer, the
// numeric command solver and the digest. A changed dependency produces a different release pin.
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { build } from "../generator/build.ts";
import { componentCards, type BuiltEdition } from "../generator/component-cards.ts";
import { addSimulations } from "../generator/simulations.ts";
import { ROOT } from "../tools/timeline.ts";
import { keepLive } from "../tools/live-models.ts";
import { writeFolder } from "./durable.ts";
import { body, read, release, type Release } from "@shared/components";
import { releaseId } from "../shared/room.ts";
import { createRoomLibrary, releaseInventory, type Roles } from "./room-installed.ts";
import { openEditions, releasesFolder } from "./room-releases.ts";

/** The editions this installation builds: the one place in general code that names an asset. What each one is comes from its
 *  asset's roles, never from its name. Each row is an asset and a version; where its sources lie follows from them
 *  (editionSources). The order is the order the library lists them in, so the first edition that states a role is the one a
 *  furnished scene takes (server/room-model.ts). Each build is frozen as a release when it is built (editionRelease). */
export const editions = [
  { asset: "rig-b", version: "1" },
  { asset: "floor-display", version: "1" },
  { asset: "floor-display", version: "2" },
  { asset: "wall-display", version: "1" },
  { asset: "wall-display", version: "2" },
  { asset: "operator-desk", version: "1" },
  { asset: "supervisor-desk", version: "1" },
  { asset: "video-wall", version: "1" },
  { asset: "task-chair", version: "1" },
  { asset: "floor-box", version: "1" },
  { asset: "distribution-board", version: "1" },
  { asset: "equipment-rack", version: "1" },
  { asset: "wall-display", version: "3" },
  { asset: "sit-stand-desk", version: "1" },
  { asset: "sit-stand-desk", version: "2" },
  { asset: "bookcase", version: "1" },
  { asset: "reactor-coolant-pump", version: "1" },
  { asset: "switchgear-cubicle", version: "1" },
  { asset: "motor-operated-gate-valve", version: "1" },
  { asset: "vital-battery", version: "1" },
  { asset: "service-water-strainer", version: "1" },
  { asset: "main-steam-safety-valve", version: "1" },
  { asset: "cooling-water-heat-exchanger", version: "1" },
  { asset: "cooling-water-pump", version: "1" },
  { asset: "trip-throttle-valve", version: "1" },
  { asset: "emergency-diesel-generator", version: "1" },
  { asset: "service-water-pump", version: "1" },
  { asset: "emergency-ambulance", version: "1" },
  { asset: "wheel-loader", version: "1" },
  { asset: "heavy-lift-multirotor", version: "1" },
  { asset: "inspection-quadcopter", version: "1" },
  { asset: "supply-ground-vehicle", version: "1" },
  { asset: "vtol-surveillance-aircraft", version: "1" },
  { asset: "caged-inspection-drone", version: "1" },
  { asset: "first-person-view-drone", version: "1" },
  { asset: "scout-ground-vehicle", version: "1" },
  { asset: "long-endurance-aircraft", version: "1" },
  { asset: "tipper-truck", version: "1" },
  { asset: "police-patrol-car", version: "1" },
  { asset: "family-car", version: "1" },
  { asset: "golf-cart", version: "1" },
  { asset: "emergency-fire-engine", version: "1" },
  { asset: "coolant-pressurizer", version: "1" },
  { asset: "pressurizer-relief-valve", version: "1" },
  { asset: "recirculating-steam-generator", version: "1" },
  { asset: "reactor-pressure-vessel", version: "1" },
  { asset: "control-rod-drive", version: "1" },
  { asset: "turbine-driven-feedwater-pump", version: "1" },
  { asset: "main-steam-isolation-valve", version: "1" },
  { asset: "feedwater-control-valve", version: "1" },
  { asset: "safety-injection-pump", version: "1" },
  { asset: "lead-coolant-pump", version: "1" },
  { asset: "spiral-tube-steam-generator", version: "1" },
  { asset: "live-steam-feedwater-heater", version: "1" },
  { asset: "lead-relief-system", version: "1" },
  { asset: "lead-pool-vessel", version: "1" },
  { asset: "vessel-air-cooling", version: "1" },
  { asset: "safety-injection-accumulator", version: "1" },
  { asset: "lead-shutdown-rods", version: "1" },
  { asset: "lead-oxygen-station", version: "1" },
  { asset: "electric-regional-train", version: "1" },
  { asset: "belt-conveyor", version: "1" },
  { asset: "ferry-berth", version: "1" },
  { asset: "ferry-berth-right", version: "1" },
  { asset: "charging-tower", version: "1" },
  { asset: "berthing-dolphin", version: "1" },
  { asset: "guide-wall", version: "1" },
  { asset: "toll-gantry", version: "1" },
  { asset: "ticket-roof", version: "1" },
  { asset: "double-ended-car-ferry", version: "1" },
  { asset: "freight-container-40", version: "1" },
  { asset: "freight-container-20", version: "1" },
  { asset: "reach-stacker", version: "1" },
  { asset: "security-fence", version: "1" },
  { asset: "sliding-gate", version: "1" },
  { asset: "guard-booth", version: "1" },
  { asset: "yard-light-mast", version: "1" },
  { asset: "quay-gantry-crane", version: "1" },
  { asset: "portal-slewing-crane", version: "1" },
  { asset: "mobile-harbour-crane", version: "1" },
  { asset: "open-motor-boat", version: "1" },
  { asset: "cruising-sailing-yacht", version: "1" },
  { asset: "container-feeder-ship", version: "1" },
  { asset: "ferry-quay-barrier", version: "1" },
  { asset: "cable-tower-122", version: "1" },
  { asset: "cable-tower-153", version: "1" },
  { asset: "cable-reel", version: "1" },
  { asset: "cable-turntable", version: "1" },
  { asset: "cable-turntable-22", version: "1" },
  { asset: "turntable-barge", version: "1" },
  { asset: "cable-roller-way", version: "1" },
  { asset: "cable-hall", version: "1" },
  { asset: "outline-lead-vessel", version: "1" },
  { asset: "outline-steam-generator", version: "1" },
  { asset: "outline-cabinet-row", version: "1" },
  { asset: "lead-plant-reactor-building", version: "1" },
  { asset: "lead-plant-control-building", version: "1" },
  { asset: "lead-plant-turbine-hall", version: "1" },
  { asset: "outline-small-turbine-set", version: "1" },
  { asset: "outline-small-condenser", version: "1" },
  { asset: "outline-small-tank", version: "1" },
  { asset: "outline-small-heater", version: "1" },
  { asset: "outline-small-feed-pump", version: "1" },
  { asset: "outline-lead-station-ground", version: "1" },
  { asset: "outline-lead-reactor-pipes", version: "1" },
  { asset: "outline-small-turbine-pipes", version: "1" },
  { asset: "outline-small-switchyard", version: "1" },
  { asset: "turbine-building", version: "1" },
  { asset: "containment-building", version: "1" },
  { asset: "auxiliary-building", version: "1" },
  { asset: "low-control-console", version: "1" },
  { asset: "plant-wall-display", version: "1" },
  { asset: "safety-panel", version: "1" },
  { asset: "independent-trip-panel", version: "1" },
  { asset: "generator-step-up-transformer", version: "1" },
  { asset: "switchyard-row", version: "1" },
  { asset: "line-end-tower", version: "1" },
  { asset: "unit-connection", version: "1" },
  { asset: "unit-auxiliary-transformer", version: "1" },
  { asset: "outline-turbine-set", version: "1" },
  { asset: "outline-reheater", version: "1" },
  { asset: "outline-condenser", version: "1" },
  { asset: "outline-feed-tank", version: "1" },
  { asset: "outline-condensate-pump", version: "1" },
  { asset: "outline-feed-pump-train", version: "1" },
  { asset: "outline-start-up-feed-pump", version: "1" },
  { asset: "outline-feed-heater", version: "1" },
  { asset: "outline-generator-breaker", version: "1" },
  { asset: "outline-station-ground", version: "1" },
  { asset: "outline-pwr-vessel", version: "1" },
  { asset: "outline-pwr-steam-generator", version: "1" },
  { asset: "outline-pwr-coolant-pump", version: "1" },
  { asset: "outline-pwr-pressurizer", version: "1" },
  { asset: "outline-pwr-make-up-tank", version: "1" },
  { asset: "outline-pwr-accumulator", version: "1" },
  { asset: "outline-pwr-passive-cooler", version: "1" },
  { asset: "outline-pwr-coolant-pipes", version: "1" },
  { asset: "lead-core-assembly", version: "1" },
] as const;
/** The one asset a part check is about (tools/check.ts --asset names it for its own tools), or a few with commas between (the Norway page's lab), and the
 *  editions a run builds: those assets', and without any all of them. */
export const PART = process.env.SYNERGON_ASSET, toBuild = editions.filter((e) => !PART || PART.split(",").includes(e.asset));

/** Where an edition is built from: assets/<asset>/releases/<version>/params and /spec where those folders exist, else the
 *  asset's own params and spec. Both paths are absolute. */
export function editionSources({ asset, version }: { asset: string; version: string }) {
  const from = (what: "params" | "spec") => { const kept = join(ROOT, "assets", asset, "releases", version, what); return existsSync(kept) ? kept : join(ROOT, "assets", asset, what); };
  return { paramsDir: from("params"), specDir: from("spec") };
}

/** What each asset is, from its component.toml (packages/components): its roles, and what Synergon reads of it beside them
 *  (its [carried.synergon] table). Keyed by asset, not by edition, so that kept builds of an edition dropped from the table
 *  still open. One file carries it beside the built files (room-roles.json, tools/room-dist.ts), since the public server
 *  never reads assets/. */
export function assetRoles(): Roles {
  const lib = read([join(ROOT, "assets")]);
  return Object.fromEntries([...lib.comps].map(([id, c]) => {
    const own = body(lib, id).carried.filter(x => x.owner === "synergon").map(x => x.data);
    return [id, { roles: c.roles, ...(own.length ? { carried: Object.assign({}, ...own) } : {}) }];
  }));
}

/** An edition's build frozen as a release (component library step 4): the asset's component.toml and the build's lifted view
 *  (`lifted`, generator/lift.ts), read as one library; its id is the release id ("desk", "wall-display@3", shared/room.ts
 *  releaseId), its second key the build's own pin ("desk@1#<digest>"). A build the package finds an error in is not released,
 *  and not installed either. */
export function editionRelease(o: { asset: string; version: string; lifted: string; build: string; assets?: string }): Release {
  const id = releaseId(o.asset, o.version), lib = read([o.assets ?? join(ROOT, "assets"), o.lifted]);
  const r = release(lib, o.asset, { id, build: o.asset + "@" + o.version + "#" + o.build });
  if (Array.isArray(r)) throw new Error(id + " cannot be released: " + r.map(f => f.where + " " + f.text).join("; "));
  return r;
}

function collect(dir: string, prefix: string, files: Map<string, Buffer>) {
  for (const item of readdirSync(dir, { withFileTypes: true })) {
    if (item.name.startsWith(".")) continue;
    const name = prefix + item.name, path = join(dir, item.name);
    if (item.isDirectory()) collect(path, name + "/", files);
    else if (item.isFile()) files.set(name, readFileSync(path));
  }
}

/** The person packages an asset's editions carry: those of the person model (its folder below) when its roles include station, else none. */
export function peopleFiles(asset: string, roles: Roles) {
  const files = new Map<string, Buffer>();
  if (Object.hasOwn(roles, asset) && roles[asset]!.roles.includes("station")) collect(join(ROOT, "assets", "manikin"), "manikin/", files);
  return files;
}

/** Builds an edition from source into `dir`, where the live release's own model takes its place when its sources have not changed (tools/live-models.ts;
 *  the answer says so, or why it stays); or, inside a run of the check, copies it from the folder that run has built all of them
 *  into (tools/check.ts names it in SYNERGON_EDITIONS for its own tools, and removes it at its end). */
export async function buildEdition(edition: { asset: string; version: string }, dir: string, shared = process.env.SYNERGON_EDITIONS) {
  const name = edition.asset + "@" + edition.version, ready = shared && join(shared, name);
  if (ready && existsSync(ready)) { cpSync(ready, dir, { recursive: true }); return; }
  const built = await build({ asset: edition.asset, ...editionSources(edition), outDir: dir, quiet: true });
  if (!built.ok) throw new Error(name + ": " + built.messages.join("\n"));
  return keepLive({ ...edition, ...editionSources(edition) }, dir);
}

/** Builds the current editions from source (buildEdition); the library holds them alone. Each build is also kept in
 *  <data>/library-archive with its release, so that the start of the scene API after a rebuild deletes it there with its
 *  release, when the archive lies in its data folder (server/housekeeping.ts). */
export async function loadRoomLibrary(buildDir: string) {
  const { made, ...library } = await editionsBuilt(buildDir), only = PART ? PART.split(",") : undefined, ready = only ? undefined : process.env.SYNERGON_CARDS;
  // inside a run of the check the cards are those the run has made of all its editions (tools/check.ts, the row "component cards")
  if (ready) return { ...library, cards: JSON.parse(readFileSync(ready, "utf8")) as ReturnType<typeof componentCards> };
  const cards = componentCards(made, only);
  if (cards.length) await addSimulations(cards, made, only);
  return { ...library, cards };
}
/** The same without the component cards, which take as long again: for what asks only for the editions and their files, as most tests do. */
export const loadEditions = async (buildDir: string) => { const { made, ...library } = await editionsBuilt(buildDir); return library; };
async function editionsBuilt(buildDir: string) {
  const roles = assetRoles(), library = createRoomLibrary({ roles });
  const archive = join(dirname(buildDir), "library-archive"), current = new Set<string>(), frozen: Release[] = [], made: BuiltEdition[] = [];
  mkdirSync(archive, { recursive: true });
  const keep = (id: string, digest: string, payload: Map<string, Buffer>) => {
    if (existsSync(join(archive, digest))) return;
    const stage = mkdtempSync(join(archive, ".stage-"));
    try {
      writeFolder(stage, [...payload, [".pin", Buffer.from(id)]]);
      renameSync(stage, join(archive, digest));
    } finally { rmSync(stage, { recursive: true, force: true }); }
  };
  for (const edition of toBuild) {
    const { asset, version } = edition, name = asset + "@" + version, dir = join(buildDir, name);
    await buildEdition(edition, dir);
    const payload = new Map([["model.glb", readFileSync(join(dir, asset + ".glb"))], ["manifest.json", readFileSync(join(dir, asset + ".manifest.json"))],
      ...(existsSync(join(dir, asset + ".light.glb")) ? [["light.glb", readFileSync(join(dir, asset + ".light.glb"))] as const] : []), ...peopleFiles(asset, roles)]);
    const { digest } = releaseInventory(payload), id = name + "#" + digest;
    frozen.push(editionRelease({ asset, version, lifted: join(dir, "lifted"), build: digest }));
    made.push({ asset, release: id, lifted: join(dir, "lifted"), manifest: JSON.parse(payload.get("manifest.json")!.toString()) });
    library.install(id, payload);
    current.add(id);
    keep(id, digest, payload);
  }
  const shipped = new Set([...current].map(id => id.slice(-64)));
  library.catalog.archive = {
    folder: archive,
    old: () => readdirSync(archive).filter(d => /^[0-9a-f]{64}$/.test(d) && !shipped.has(d)),
    discard(digest) {
      if (shipped.has(digest)) throw new Error("A current edition is never discarded");
      // its releases go with it
      store.drop(digest);
      rmSync(join(archive, digest), { recursive: true, force: true });
    },
  };
  const store = openEditions(releasesFolder(archive), frozen);
  library.catalog.editions = store.editions;
  return Object.assign(library, { shipped: frozen, made });
}
