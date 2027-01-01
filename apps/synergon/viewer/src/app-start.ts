// A session of a started item, begun by the room's page at the item's app (wiki: 50-implementation/live-screen-content.md,
// "Started items"). The Synergon server calls no app, so the visitor's own browser does it, once, when someone presses
// Start new or Restart. The screens' frames are another visitor to the app and take only the role that sees.
//
//   1  POST <lettingIn> {"proof": "in the answer"}       the page is let in; the proof goes as `authorization` with each message
//   2  {"do": "start", "scenario": <the item's id>}      the answer's `session` is its name
//   3  take the role that leads (`starts.leads`)
//   4  `take in` every view of the item that says `in` and `of`, so that any of them can be put on a screen later without a call; one
//      the scenario begins with is refused as there already, and one look says whether it is the one meant
//   5  `take in` at "/" the role every screen takes: for any number of persons, it sees and may request and change nothing
//   6  the session begins at speed 0: set speed 1
//
// No DOM here: the page passes in fetch and where the proof is kept, and the tests a stand-in.
import { pagedViews, SCREEN_ROLE, LIVE_PATTERNS, type LiveApp, type LiveItem } from "../../shared/room-content.ts";

export type Started = { ok: true; session: string } | { ok: false; why: string };
export interface StartPage {
  fetch(url: string, init: RequestInit): Promise<Response>;
  /** where this browser keeps the proof an app gave it, so that it comes again as the same visitor */
  storage: { getItem(key: string): string | null; setItem(key: string, value: string): void } | null;
}
/** Where this browser keeps an app's proof. */
export const proofKey = (app: LiveApp) => "synergon.app-proof:" + app.origin;

interface Answer { done?: unknown; why?: unknown; instead?: unknown; because?: unknown; session?: unknown; proof?: unknown; seen?: unknown }
const sentence = (s: unknown) => typeof s === "string" && s.trim() ? s.trim().replace(/\s+/g, " ").slice(0, 200) : "";

/** Start a session of `item` at `app`, ready for the screens. Whatever fails, nothing is left to undo here: the app lets a session
 *  nobody looks at rest by itself. */
export async function startAtApp(app: LiveApp, item: LiveItem, page: StartPage): Promise<Started> {
  const { starts } = item;
  if (!starts || !app.lettingIn || !app.messages) return { ok: false, why: item.label + " is not started at " + app.label + "." };
  const silent = { ok: false as const, why: app.label + " did not answer. Its site may be down, or may not let this site in." };
  const post = async (path: string, body: unknown, proof?: string): Promise<Answer | null> => {
    try {
      const r = await page.fetch(app.origin + path, { method: "POST", cache: "no-store", credentials: "omit",
        headers: { "Content-Type": "application/json", ...(proof ? { authorization: "Bearer " + proof } : {}) }, body: JSON.stringify(body) });
      const said = await r.json().catch(() => null) as Answer | null;
      return said && typeof said === "object" ? said : null;
    } catch { return null; }
  };
  const refused = (a: Answer) => ({ ok: false as const, why: [sentence(a.why) || app.label + " refused it.", sentence(a.instead)].filter(Boolean).join(" ") });

  // 1. let in; a kept proof the app no longer takes is dropped and asked for anew
  let kept: string | null = null;
  try { kept = page.storage?.getItem(proofKey(app)) ?? null; } catch { /* storage blocked: a new visitor each time */ }
  let let_in = await post(app.lettingIn, { proof: "in the answer" }, kept ?? undefined);
  if (kept && let_in?.done !== true) let_in = await post(app.lettingIn, { proof: "in the answer" });
  if (!let_in) return silent;
  if (let_in.done !== true || typeof let_in.proof !== "string") return refused(let_in);
  const proof = let_in.proof;
  try { page.storage?.setItem(proofKey(app), proof); } catch { /* as above */ }
  const send = (message: Record<string, unknown>) => post(app.messages!, message, proof);

  // 2. start
  const begun = await send({ do: "start", scenario: item.id });
  if (!begun) return silent;
  if (begun.done !== true || typeof begun.session !== "string" || !LIVE_PATTERNS.started.test(begun.session)) return refused(begun);
  const session = begun.session;
  const request = async (component: string, action: string, once: string, more: Record<string, unknown> = {}): Promise<Started | null> => {
    const a = await send({ do: "request", session, component, action, once, ...more });
    return !a ? silent : a.done === true ? null : refused(a);
  };
  const leads = { from: starts.leads };
  /** Opens `of` on `shelf`. A scenario may begin with it: then the app refuses its name, and what is there is good if it is of the same. */
  const open = async (shelf: string, of: string, once: string): Promise<Started | null> => {
    const name = of.slice(of.lastIndexOf("/") + 1), a = await send({ do: "request", session, component: shelf, action: "take in", once, ...leads, with: { name, of } });
    if (!a) return silent;
    if (a.done === true) return null;
    if (a.because !== "name") return refused(a);
    const there = await send({ do: "look", session, component: shelf.replace(/\/$/, "") + "/" + name, ...leads });
    if (!there) return silent;
    // the app says what it is of with the number of its edition: "lead-plant/displays/overview#1"
    const its = (there.seen as { of?: unknown } | null | undefined)?.of;
    return there.done === true && typeof its === "string" && its.split("#")[0] === of ? null : refused(a);
  };
  // two views may show one component: it is opened once
  const opened = [...new Map(pagedViews(item).filter(v => v.in !== undefined && v.of !== undefined).map(v => [v.in + "\n" + v.of, [v.in!, v.of!] as const])).values()];
  // 3. the role that leads; 4. every view that must be opened; 5. the screens' role; 6. speed 1. The first refusal ends it.
  const steps: (() => Promise<Started | null>)[] = [
    () => request(starts.leads, "take", "room-take"),
    ...opened.map(([shelf, of], n) => () => open(shelf, of, "room-in-" + n)),
    () => request("/", "take in", "room-role", { ...leads, with: { name: SCREEN_ROLE, of: "people/desk", role: { for: ["person"], sees: starts.sees, requests: [], changes: [] } } }),
    () => request("/", "set", "room-speed", { ...leads, with: { session: { speed: 1 } } }),
  ];
  for (const step of steps) { const failed = await step(); if (failed) return failed; }
  return { ok: true, session };
}
