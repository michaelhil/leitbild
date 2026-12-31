// The page script of a session of the scenario model: a visitor's page as ../page.ts makes it, with the hard floors of the places that are worked in
// laid into the country as that page lays them, but without what is worked there (their heaps and machines are the session's), and with one more way
// of getting about, by what the role taken is for (./join.ts): "Drive (session)" from a cab (./way.ts), "Ride (session)" for a role that only sees
// (./along.ts), "Ride the line" in a train (./on-line.ts). The address says which session: ?session=<its name>, or ?scenario=<a scenario to start one
// of>; &role=<a role> takes that role and not the first that is free; &component=<a component> is the one to go along with. The page goes to where the
// session says that is. &framed: the page in another page's frame (./in-frame.ts), with the session's own way alone. A release holds it as session.html beside the visitor's page (../release.ts); the lab builds it with its own commands (../lab/session/page.ts).
import { workedPlaces } from "../../../packages/place/files.ts" with { type: "macro" };
import { Drive } from "../drive.ts"; import { Folk } from "../folk.ts"; import { named, show } from "../register.ts"; import { settings } from "../settings.ts"; import { Among, Streets } from "../streets.ts"; import { ABOUT, BELOW, MOST, MOST_BELOW } from "../traffic.ts"; import { Fly, visit, Walk } from "../visit.ts";
import { Along } from "./along.ts"; import { askAround, inFrame, LEFT_OUT, waysShown } from "./in-frame.ts"; import { handedOn } from "./told.ts"; import { join } from "./join.ts"; import { Line } from "./line.ts"; import { OnLine } from "./on-line.ts"; import { InSession } from "./way.ts";

// A release (../release.ts) tells the page where its files lie and where the sessions are (window.PUBLIC); the lab's program says the files in the address,
// and passes the messages on from its own address.
const ask = new URLSearchParams(location.search), told = (window as { PUBLIC?: Omit<Parameters<typeof visit>[0], "level" | "places" | "told"> & { /** The site that lets agents in and takes their messages. */ sessions: string; /** Its addresses, at which a page round this one is asked who the person is. */ askedAt: string[]; sets: Record<string, string> } }).PUBLIC,
  places = Object.values(workedPlaces(false)).map((p) => ({ earth: p.scene.place!, heights: new URL(told?.sets[p.entry.works.heights] ?? `places/${p.entry.works.heights}`, location.href).href })),
  files = told ? handedOn(told, settings.heightLevel, places)
    : { facts: ask.get("facts") ?? "facts", heights: ask.get("heights") ?? "heights", builder: "builder.js", people: { bin: "people/people.bin", f: "people/skin-f.jpg", m: "people/skin-m.jpg" }, atlas: { style: "/map/style.json", script: "atlas-map.js", worker: "map-worker.mjs" }, level: Number(ask.get("level") ?? settings.heightLevel), places, told: false },
  sessions = told?.sessions ?? "", framed = inFrame(ask), /** In a frame the page round this one says who one is: the bar offers nobody else to be. */ another = framed ? { step() {} } : undefined;
if (framed) document.head.append(Object.assign(document.createElement("style"), { textContent: LEFT_OUT }));
show(named((ask.get("sets") ?? "").split(",").filter(Boolean)));
const streets = new Streets(), folk = new Folk(streets, files.people), drive = new Drive(undefined, undefined, streets, folk), left = () => drive.parked;
const ways = [new Walk(new Among(streets, { reach: ABOUT, most: MOST, foot: true }, left, folk)), drive, new Fly(new Among(streets, { reach: BELOW, most: MOST_BELOW, foot: false }, left, folk))];
type Shown = Parameters<typeof visit>[1][number];
const fails = (e: Error) => { const w = document.getElementById("wait")!; w.hidden = false; w.textContent = e.message; w.removeAttribute("data-goes-on"); };

async function open() {
  const session = ask.get("session") ?? undefined, scenario = ask.get("scenario") ?? undefined; if (!session && !scenario) { if (told) throw new Error("This page shows a session: its address names one (?session=<its name>). Open it from the page of the scenario."); return void await visit(files, ways); }
  const line = new Line(`${sessions}/messages`, `${sessions}/letting-in`, framed ? () => askAround(window, told?.askedAt ?? []) : undefined), joined = await join(line, { ...(session ? { session } : {}), ...(scenario ? { scenario } : {}), ...(ask.has("role") ? { role: ask.get("role")! } : {}), ...(ask.has("component") ? { component: ask.get("component")! } : {}) });
  // the address names the session and the role from now on, so that loading the page again goes back to them and starts nothing new
  const named = () => history.replaceState(null, "", `${location.pathname}?${ask}`); ask.delete("scenario"); ask.set("session", joined.session); ask.set("role", joined.cab); if (joined.kind === "ride" && joined.vehicle) ask.set("component", joined.vehicle); else ask.delete("component"); named();
  if (joined.kind === "line") {
    // the line is asked before the first picture: the ground is built with it laid in
    const rail = await OnLine.open(line, joined, files.people), withLine = { ...files, told: true, course: rail.word }; Object.assign(window, { onLine: rail });
    const page = await visit(withLine, waysShown<Shown>(framed, ways, rail.way), { step: (world, dt) => rail.step(world, dt) }), at = await rail.begin(); return void await page.go(at.east, at.north, rail.way.title);
  }
  // which edition of the map this page draws: the engine's roads are laid under the vehicles only where they are of the same
  const edition = fetch(`${files.facts}/edition.json`).then((r) => r.arrayBuffer()).then((b) => crypto.subtle.digest("SHA-256", b)).then((d) => [...new Uint8Array(d)].map((v) => v.toString(16).padStart(2, "0")).join(""));
  const way = joined.kind === "hands" ? new InSession(line, joined, edition) : Object.assign(new Along(line, joined, edition), { chose: (component: string) => { if (component) ask.set("component", component); else ask.delete("component"); named(); } }); Object.assign(window, { inSession: way });
  const page = await visit({ ...files, told: true }, waysShown<Shown>(framed, ways, way), another); await page.go(joined.at.east, joined.at.north, way.title);
}
open().catch(fails);
