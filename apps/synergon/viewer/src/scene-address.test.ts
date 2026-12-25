// bun test viewer/src — the page's addresses (world/scenes-and-sessions.md of the Leitbild wiki, "The addresses"), with a fetch
// fake that answers as the contract says: a scene link starts one session once the page is visible, a session link joins, a lapsed
// session gives a fresh one with the notice, the edit link opens the scene itself and keeps its token in this tab, and a scene this
// site does not hold is asked of the other site.
import { describe, expect, test } from "bun:test";
import { LAPSED, openAddress, readAddress, tokenKey, whenVisible, type Page } from "./scene-address.ts";

/** The other site, as GET /api/health names it. */
const OTHER_SITE = "https://other.example";

const S = "5b0f2a7e-3c1d-4e8f-9a6b-1c2d3e4f5a6b", R = "9e8d7c6b-5a4f-4e3d-8c2b-1a0f9e8d7c6b", R2 = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const T = "7c6b5a4f-3e2d-4c1b-9a0f-8e7d6c5b4a3f";
const record = (id: string, version: number, label = "Control room") => ({ arranged: { format: "scene/1", id, label }, told: { version } });
const refusal = (status: number, code: string) => ({ status, body: { ok: false, error: { code, message: code } } });

interface Call { method: string; url: string; body?: unknown }
/** A site that answers as the contract says, with `scenes` (id: version, null for a scene not sent yet) and `sessions` (id: scene). */
function site(o: { scenes: Record<string, number | null>; sessions?: Record<string, { scene: string; version: number }>; other?: Record<string, number | null>; fresh?: string[] }) {
  const calls: Call[] = [], sessions = { ...o.sessions }, fresh = [...(o.fresh ?? [R])];
  const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const fetch = async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET", body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, url, ...(body !== undefined ? { body } : {}) });
    if (url.startsWith(OTHER_SITE)) {
      const id = url.slice((OTHER_SITE + "/api/scenes/").length);
      if (!o.other || !(id in o.other)) { const r = refusal(404, "scene_not_found"); return answer(r.status, r.body); }
      if (o.other[id] === null) { const r = refusal(404, "not_sent"); return answer(r.status, r.body); }
      return answer(200, record(id, o.other[id]!));
    }
    let m = /^\/api\/scenes\/([^/]+)$/.exec(url);
    if (m && method === "GET") {
      if (!(m[1]! in o.scenes)) { const r = refusal(404, "scene_not_found"); return answer(r.status, r.body); }
      if (o.scenes[m[1]!] === null) { const r = refusal(404, "not_sent"); return answer(r.status, r.body); }
      return answer(200, record(m[1]!, o.scenes[m[1]!]!));
    }
    m = /^\/api\/scenes\/([^/]+)\/sessions(?:\/([^/]+))?$/.exec(url);
    if (m) {
      const [, scene, session] = m as unknown as [string, string, string | undefined];
      if (!(scene in o.scenes)) { const r = refusal(404, "scene_not_found"); return answer(r.status, r.body); }
      const of = (id: string) => ({ scene, session: id, from: sessions[id]!, door: { invoke: "POST /api/scenes/" + id + "/command" }, view: "/?scene=" + scene + "&session=" + id });
      if (method === "GET") return sessions[session!]?.scene === scene ? answer(200, of(session!)) : answer(404, refusal(404, "session_not_found").body);
      if (o.scenes[scene] === null) return answer(409, refusal(409, "not_sent").body);
      const id = fresh.shift()!;
      sessions[id] = { scene, version: o.scenes[scene]! };
      return answer(201, of(id));
    }
    return answer(404, refusal(404, "not_found").body);
  };
  return { calls, fetch, posts: () => calls.filter(c => c.method === "POST") };
}
/** A page at this address: what it put in the address bar, what it kept in this tab, and when it became visible. */
function page(address: string, fetch: Page["fetch"], o: { kept?: Record<string, string>; visible?: Promise<void> } = {}) {
  const [search = "", hash = ""] = address.replace(/^\//, "").split(/(?=#)/), shown: string[] = [], kept = new Map(Object.entries(o.kept ?? {}));
  const p: Page = { fetch, search, hash, replace: a => { shown.push(a); }, storage: { getItem: k => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, v); } }, visible: () => o.visible ?? Promise.resolve(), otherSite: async () => OTHER_SITE };
  return { p, shown, kept };
}

describe("readAddress", () => {
  test("the scene, the session and the edit token, the rest of the fragment kept", () => {
    expect(readAddress("?scene=" + S + "&session=" + R, "#view=x")).toEqual({ scene: S, session: R, edit: null, rest: "#view=x" });
    expect(readAddress("?scene=" + S, "#edit=" + T + "&layers=cabling")).toEqual({ scene: S, session: null, edit: T, rest: "#layers=cabling" });
    expect(readAddress("?scene=" + S, "#edit=" + T)).toEqual({ scene: S, session: null, edit: T, rest: "" });
    expect(readAddress("", "")).toBeNull();
  });
});

describe("the scene link", () => {
  test("starts one session once visible, puts the session link in the address bar and shows the scene's version", async () => {
    const s = site({ scenes: { [S]: 3 } });
    let show!: () => void;
    const visible = new Promise<void>(go => { show = go; }), { p, shown } = page("/?scene=" + S + "&person_idle=0#view=plan", s.fetch, { visible });
    const opening = openAddress(p);
    await new Promise(go => setTimeout(go, 5));
    expect(s.posts()).toEqual([]);          // nothing is started while the page is hidden or being prerendered
    show();
    expect(await opening).toEqual({ open: { id: R, scene: S, session: R, version: 3 } });
    expect(s.posts()).toEqual([{ method: "POST", url: "/api/scenes/" + S + "/sessions", body: {} }]);
    expect(shown).toEqual(["/?scene=" + S + "&session=" + R + "&person_idle=0#view=plan"]);
  });
  test("two openings give two sessions", async () => {
    const s = site({ scenes: { [S]: 1 }, fresh: [R, R2] });
    const a = await openAddress(page("/?scene=" + S, s.fetch).p), b = await openAddress(page("/?scene=" + S, s.fetch).p);
    expect([a, b].map(o => "open" in o && o.open.session)).toEqual([R, R2]);
    expect(s.posts().length).toBe(2);
  });
  test("a scene not sent yet says so and starts nothing", async () => {
    const s = site({ scenes: { [S]: null } });
    expect(await openAddress(page("/?scene=" + S, s.fetch).p)).toEqual({ say: "Nothing has been sent to this scene yet.", text: expect.any(String) });
  });
});

describe("the session link", () => {
  test("joins the session as it stands, and starts nothing", async () => {
    const s = site({ scenes: { [S]: 4 }, sessions: { [R]: { scene: S, version: 2 } } });
    const { p, shown } = page("/?scene=" + S + "&session=" + R, s.fetch);
    expect(await openAddress(p)).toEqual({ open: { id: R, scene: S, session: R, version: 2 } });
    expect(s.posts()).toEqual([]);
    expect(shown).toEqual([]);
  });
  test("a lapsed session gives a fresh one of the newest version, with the notice", async () => {
    const s = site({ scenes: { [S]: 4 }, fresh: [R2] });
    const { p, shown } = page("/?scene=" + S + "&session=" + R + "#view=plan", s.fetch);
    expect(await openAddress(p)).toEqual({ open: { id: R2, scene: S, session: R2, version: 4, notice: LAPSED } });
    expect(LAPSED).toBe("That session had ended; this is a fresh one.");
    expect(shown).toEqual(["/?scene=" + S + "&session=" + R2 + "#view=plan"]);
  });
});

describe("the edit link", () => {
  test("takes the token out of the address bar, keeps it in this tab and opens the scene itself", async () => {
    const s = site({ scenes: { [S]: 5 } });
    const { p, shown, kept } = page("/?scene=" + S + "#edit=" + T + "&view=plan", s.fetch);
    expect(await openAddress(p)).toEqual({ open: { id: S, scene: S, token: T, version: 5 } });
    expect(shown).toEqual(["/?scene=" + S + "#view=plan"]);
    expect(shown.join()).not.toContain(T);
    expect(kept.get(tokenKey(S))).toBe(T);
    expect(tokenKey(S)).toBe("edit-token:" + S);
    expect(s.posts()).toEqual([]);          // the scene itself: no session
  });
  test("a reload keeps editing: the token kept in this tab opens the scene itself again", async () => {
    const s = site({ scenes: { [S]: 5 } });
    const { p, shown } = page("/?scene=" + S, s.fetch, { kept: { [tokenKey(S)]: T } });
    expect(await openAddress(p)).toEqual({ open: { id: S, scene: S, token: T, version: 5 } });
    expect(shown).toEqual([]);
  });
  test("a session link in a tab that holds the token joins the session, without the token", async () => {
    const s = site({ scenes: { [S]: 5 }, sessions: { [R]: { scene: S, version: 5 } } });
    const { p } = page("/?scene=" + S + "&session=" + R, s.fetch, { kept: { [tokenKey(S)]: T } });
    expect(await openAddress(p)).toEqual({ open: { id: R, scene: S, session: R, version: 5 } });
  });
  test("an edit link of a scene not sent yet says so", async () => {
    const s = site({ scenes: { [S]: null } });
    expect(await openAddress(page("/?scene=" + S + "#edit=" + T, s.fetch).p)).toEqual({ say: "Nothing has been sent to this scene yet.", text: "Send the scene's file first; this link then opens it." });
  });
});

describe("a scene this site does not hold", () => {
  test("goes to the other site, with the same query and fragment, when that one holds it", async () => {
    const s = site({ scenes: {}, other: { [S]: 2 } });
    expect(await openAddress(page("/?scene=" + S, s.fetch).p)).toEqual({ go: OTHER_SITE + "/?scene=" + S });
    expect(await openAddress(page("/?scene=" + S + "&session=" + R + "#view=plan", s.fetch).p)).toEqual({ go: OTHER_SITE + "/?scene=" + S + "&session=" + R + "#view=plan" });
    // the edit link goes on whole: the other site keeps the token itself
    expect(await openAddress(page("/?scene=" + S + "#edit=" + T, s.fetch).p)).toEqual({ go: OTHER_SITE + "/?scene=" + S + "#edit=" + T });
    expect(s.calls.filter(c => c.url.startsWith(OTHER_SITE)).every(c => c.method === "GET" && c.url === OTHER_SITE + "/api/scenes/" + S)).toBe(true);
  });
  test("goes there too when that one holds it but nothing has been sent", async () => {
    const s = site({ scenes: {}, other: { [S]: null } });
    expect(await openAddress(page("/?scene=" + S, s.fetch).p)).toEqual({ go: OTHER_SITE + "/?scene=" + S });
  });
  test("says there is no such scene when neither site holds it", async () => {
    const s = site({ scenes: {} });
    expect(await openAddress(page("/?scene=" + S, s.fetch).p)).toEqual({ say: "There is no such scene.", text: expect.stringContaining(S), gone: S });
  });
  test("says the other site could not be reached when it does not answer, or answers anything but that it has no such scene; the scene is not forgotten", async () => {
    const s = site({ scenes: {} });
    const down: Array<[string, Page["fetch"]]> = [
      ["no answer", async (url, init) => { if (url.startsWith(OTHER_SITE)) throw new TypeError("Failed to fetch"); return s.fetch(url, init); }],
      ["a failure of its own", async (url, init) => url.startsWith(OTHER_SITE) ? new Response("Bad Gateway", { status: 502 }) : s.fetch(url, init)],
      ["a 404 that is not its scenes' answer", async (url, init) => url.startsWith(OTHER_SITE) ? new Response("Not Found", { status: 404 }) : s.fetch(url, init)],
    ];
    for (const [what, fetch] of down) {
      const outcome = await openAddress(page("/?scene=" + S, fetch).p);
      expect([what, outcome]).toEqual([what, { say: "The other site could not be reached.", text: expect.stringContaining("other.example") }]);
      expect((outcome as { text: string }).text).toContain(S);
    }
  });
});

describe("whenVisible", () => {
  test("waits while the page is hidden or being prerendered", async () => {
    const listeners = new Map<string, () => void>();
    const doc = { visibilityState: "hidden", prerendering: false, addEventListener: (n: string, f: () => void) => { listeners.set(n, f); }, removeEventListener: (n: string) => { listeners.delete(n); } };
    let done = false;
    void whenVisible(doc).then(() => { done = true; });
    await Promise.resolve(); expect(done).toBe(false);
    doc.visibilityState = "visible"; doc.prerendering = true; listeners.get("visibilitychange")!();
    await Promise.resolve(); expect(done).toBe(false);
    doc.prerendering = false; listeners.get("prerenderingchange")!();
    await Promise.resolve(); await Promise.resolve(); expect(done).toBe(true);
    expect(listeners.size).toBe(0);
  });
});
