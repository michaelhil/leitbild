// The page script for a drive through a session of the scenario model: window.lab (../lab.ts), then a visitor's page as ../../page.ts makes it,
// without the places that are worked in, and with one more way of getting about: "Drive (session)" (../../session/way.ts). The address says which
// session: ?session=<its name>, or ?scenario=<a scenario to start one of>; &role=<a role> takes that cab and not the first that is free. The page goes
// to where the session says the vehicle is. ./serve.ts builds it in place of ../../page.ts; the released page never includes anything of this folder.
import "../lab.ts";
import { Drive } from "../../drive.ts"; import { Folk } from "../../folk.ts"; import { named, show } from "../../register.ts"; import { settings } from "../../settings.ts"; import { Among, Streets } from "../../streets.ts"; import { ABOUT, BELOW, MOST, MOST_BELOW } from "../../traffic.ts"; import { Fly, visit, Walk } from "../../visit.ts";
import { join } from "../../session/join.ts"; import { Line } from "../../session/line.ts"; import { InSession } from "../../session/way.ts";

const ask = new URLSearchParams(location.search), files = { facts: ask.get("facts") ?? "facts", heights: ask.get("heights") ?? "heights", builder: "builder.js", people: { bin: "people/people.bin", f: "people/skin-f.jpg", m: "people/skin-m.jpg" }, atlas: { style: "/map/style.json", script: "atlas-map.js", worker: "map-worker.mjs" }, level: Number(ask.get("level") ?? settings.heightLevel), places: [], told: false };
show(named((ask.get("sets") ?? "").split(",").filter(Boolean)));
const streets = new Streets(), folk = new Folk(streets, files.people), drive = new Drive(undefined, undefined, streets, folk), left = () => drive.parked;
const ways = [new Walk(new Among(streets, { reach: ABOUT, most: MOST, foot: true }, left, folk)), drive, new Fly(new Among(streets, { reach: BELOW, most: MOST_BELOW, foot: false }, left, folk))];
const fails = (e: Error) => { const w = document.getElementById("wait")!; w.hidden = false; w.textContent = e.message; w.removeAttribute("data-goes-on"); };

async function open() {
  const session = ask.get("session") ?? undefined, scenario = ask.get("scenario") ?? undefined; if (!session && !scenario) return void await visit(files, ways);
  const line = new Line("/messages", "/letting-in"), joined = await join(line, { ...(session ? { session } : {}), ...(scenario ? { scenario } : {}), ...(ask.has("role") ? { role: ask.get("role")! } : {}) });
  // the address names the session and the cab from now on, so that loading the page again goes back to them and starts nothing new
  ask.delete("scenario"); ask.set("session", joined.session); ask.set("role", joined.cab); history.replaceState(null, "", `${location.pathname}?${ask}`);
  // which edition of the map this page draws: the engine's roads are laid under the vehicles only where they are of the same
  const edition = fetch(`${files.facts}/edition.json`).then((r) => r.arrayBuffer()).then((b) => crypto.subtle.digest("SHA-256", b)).then((d) => [...new Uint8Array(d)].map((v) => v.toString(16).padStart(2, "0")).join(""));
  const way = new InSession(line, joined, edition); Object.assign(window, { inSession: way });
  const page = await visit({ ...files, told: true }, [...ways, way]); await page.go(joined.at.east, joined.at.north, way.title);
}
open().catch(fails);
