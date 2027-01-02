// The room's page starts a session of a started item at its app (app-start.ts): the six steps, in order, against a stand-in
// for the app. The items are the committed list's own, so a scenario renamed there or a role mistyped is seen here.
import { describe, expect, test } from "bun:test";
import { loadLiveApps } from "../../server/live-apps.ts";
import type { LiveApp } from "../../shared/room-content.ts";
import { proofKey, startAtApp, type StartPage } from "./app-start.ts";

const leitbild = loadLiveApps({ public: true }).apps.find(a => a.id === "leitbild")!;
const item = (id: string) => leitbild.items.find(i => i.id === id)!;
const NAME = "0123-4567-89ab-cdef";

interface Sent { url: string; proof: string | null; body: any }
/** A page whose fetch is the app: it lets in with `proof`, names the session, and answers each message with `answer`. */
function page(answer: (sent: Sent) => unknown = () => ({ done: true }), kept: Record<string, string> = {}) {
  const sent: Sent[] = [];
  const it: StartPage = {
    storage: { getItem: k => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } },
    fetch: async (url, init) => {
      const one = { url, proof: new Headers(init.headers).get("authorization"), body: JSON.parse(String(init.body)) };
      sent.push(one);
      const said = answer(one);
      if (said === undefined) throw new TypeError("Failed to fetch");
      return Response.json(said);
    },
  };
  return { it, sent, kept };
}
const app = (sent: Sent) => sent.url.endsWith("/letting-in") ? { done: true, name: "visitor 1", proof: "p1" } : sent.body.do === "start" ? { done: true, session: NAME } : { done: true };

describe("starting a session at the app", () => {
  test("the six steps for a scenario with /instructor and /exercise: let in, start, take the lead, open every view that has a shelf, the screens' role, speed 1", async () => {
    const p = page(app), r = await startAtApp(leitbild, item("halden-cold-leg-recirculation"), p.it);
    expect(r).toEqual({ ok: true, session: NAME });
    expect(p.sent.map(s => s.url)).toEqual(["https://leitbild.ai/letting-in", ...Array(6).fill("https://leitbild.ai/messages")]);
    expect(p.sent[0]).toMatchObject({ proof: null, body: { proof: "in the answer" } });
    expect(p.sent.slice(1).every(s => s.proof === "Bearer p1")).toBe(true);
    expect(p.sent.slice(1).map(s => s.body)).toEqual([
      { do: "start", scenario: "halden-cold-leg-recirculation" },
      { do: "request", session: NAME, component: "/instructor", action: "take", once: "room-take" },
      { do: "request", session: NAME, component: "/exercise/halden-2/displays", action: "take in", once: "room-in-0", from: "/instructor", with: { name: "overview", of: "displays/plant/overview" } },
      { do: "request", session: NAME, component: "/exercise/halden-2/procedures", action: "take in", once: "room-in-1", from: "/instructor", with: { name: "es-1-3", of: "procedures/plant/es-1-3" } },
      { do: "request", session: NAME, component: "/", action: "take in", once: "room-role", from: "/instructor", with: { name: "screens", of: "people/desk", role: { for: ["person"], sees: ["exercise"], requests: [], changes: [] } } },
      { do: "request", session: NAME, component: "/", action: "set", once: "room-speed", from: "/instructor", with: { session: { speed: 1 } } },
    ]);
    expect(p.kept[proofKey(leitbild)]).toBe("p1");
  });
  test("the scenario without /instructor and /exercise takes /desk, and its screens see all of it", async () => {
    const p = page(app), r = await startAtApp(leitbild, item("halden-normal-operation"), p.it), bodies = p.sent.map(s => s.body);
    expect(r.ok).toBe(true);
    expect(bodies[2]).toMatchObject({ component: "/desk", action: "take" });
    // four overviews and four procedures are opened; the two maps are there from the start
    expect(bodies.filter(b => b.action === "take in" && b.component !== "/").map(b => b.component)).toEqual(
      [1, 2, 3, 4].map(n => "/halden-" + n + "/displays").concat([1, 2, 3, 4].map(n => "/halden-" + n + "/procedures")));
    expect(bodies.at(-2)).toMatchObject({ from: "/desk", with: { name: "screens", role: { sees: ["."], requests: [], changes: [] } } });
  });
  test("the lead-cooled plant: its one unit stands in the scenario itself, /instructor leads, and the screens see all of it", async () => {
    const p = page(app), r = await startAtApp(leitbild, item("lfr-01"), p.it), bodies = p.sent.map(s => s.body);
    expect(r.ok).toBe(true);
    expect(bodies.slice(1).map(b => [b.component ?? b.scenario, b.action ?? b.do, b.with?.of ?? b.with?.name])).toEqual([
      ["lfr-01", "start", undefined], ["/instructor", "take", undefined],
      ["/unit/displays", "take in", "lead-plant/displays/overview"], ["/unit/procedures", "take in", "lead-plant/procedures/lfr01-trip"],
      ["/", "take in", "people/desk"], ["/", "set", undefined]]);
    expect(bodies.at(-2).with.role).toEqual({ for: ["person"], sees: ["."], requests: [], changes: [] });
  });
  test("a view the scenario begins with is there already: the start looks whether it is the one meant, and goes on; another under that name ends it", async () => {
    const has = (of: string) => page(s => s.body.with?.name === "overview" ? { done: false, because: "name", why: "/unit/displays/overview is there already.", instead: "Give it another name, or set it." }
      : s.body.do === "look" ? { done: true, seen: { name: s.body.component, of } } : app(s));
    const same = has("lead-plant/displays/overview#1"); expect(await startAtApp(leitbild, item("lfr-01"), same.it)).toEqual({ ok: true, session: NAME });
    const bodies = same.sent.map(s => s.body), at = bodies.findIndex(b => b.do === "look");
    expect(bodies[at]).toEqual({ do: "look", session: NAME, component: "/unit/displays/overview", from: "/instructor" });
    expect(bodies[at + 1]).toMatchObject({ component: "/unit/procedures", action: "take in" }); expect(bodies.at(-1)).toMatchObject({ action: "set", with: { session: { speed: 1 } } });
    const other = has("lead-plant/displays/core#1"); expect(await startAtApp(leitbild, item("lfr-01"), other.it)).toEqual({ ok: false, why: "/unit/displays/overview is there already. Give it another name, or set it." });
    expect(other.sent.at(-1)!.body.do).toBe("look");
  });
  test("no role of the screens says when it is left: the session would let it go while they rest", async () => {
    for (const i of leitbild.items.filter(i => i.starts)) {
      const p = page(app); await startAtApp(leitbild, i, p.it);
      const role = p.sent.map(s => s.body).find(b => b.once === "room-role");
      expect(Object.keys(role.with.role).sort()).toEqual(["changes", "for", "requests", "sees"]);
      expect(p.sent.some(s => s.body.from === "/screens" || s.body.component === "/screens")).toBe(false);
    }
  });
  test("a visitor who comes again sends the proof it kept; one the app no longer takes is asked for anew", async () => {
    const again = page(app, { [proofKey(leitbild)]: "old" });
    await startAtApp(leitbild, item("supply-run"), again.it);
    expect(again.sent[0]!.proof).toBe("Bearer old");
    const stale = page(s => s.url.endsWith("/letting-in") && s.proof ? { done: false, why: "The proof does not hold any more.", because: "agent" } : app(s), { [proofKey(leitbild)]: "old" });
    expect(await startAtApp(leitbild, item("supply-run"), stale.it)).toEqual({ ok: true, session: NAME });
    expect(stale.sent.slice(0, 2).map(s => s.proof)).toEqual(["Bearer old", null]);
    expect(stale.kept[proofKey(leitbild)]).toBe("p1");
  });
  test("a refusal ends it with the app's own two sentences, and nothing more is sent", async () => {
    const p = page(s => s.body.action === "take" ? { done: false, because: "limit", why: "The role /instructor is taken.", instead: "Take another role." } : app(s));
    expect(await startAtApp(leitbild, item("supply-run"), p.it)).toEqual({ ok: false, why: "The role /instructor is taken. Take another role." });
    expect(p.sent.length).toBe(3);
    const full = page(s => s.body.do === "start" ? { done: false, because: "limit", why: "Too many sessions are running on this server just now.", instead: "Try again later." } : app(s));
    expect(await startAtApp(leitbild, item("supply-run"), full.it)).toMatchObject({ ok: false, why: expect.stringMatching(/^Too many sessions/) });
  });
  test("an app that does not answer, lets this site not in, or names a session in another form: said, never stored", async () => {
    expect(await startAtApp(leitbild, item("supply-run"), page(() => undefined).it)).toMatchObject({ ok: false, why: expect.stringMatching(/did not answer/) });
    expect(await startAtApp(leitbild, item("supply-run"), page(() => ({ done: false, why: "The request comes from a page of another site.", instead: "Request it from a page of this site." })).it))
      .toEqual({ ok: false, why: "The request comes from a page of another site. Request it from a page of this site." });
    const odd = page(s => s.body.do === "start" ? { done: true, session: "scene-00000000-0000-4000-8000-000000000000" } : app(s));
    expect((await startAtApp(leitbild, item("supply-run"), odd.it)).ok).toBe(false);
  });
  test("an item whose session is worked out from the room's key is not started here", async () => {
    const p = page(app);
    const yard: LiveApp = { id: "yards", label: "Yards", origin: "https://yards.example.org", items: [{ id: "yard", label: "Yard", page: "/?room={session}&view={view}", views: [{ id: "map", label: "Map" }] }] };
    expect((await startAtApp(yard, yard.items[0]!, p.it)).ok).toBe(false);
    expect(p.sent).toEqual([]);
  });
});
