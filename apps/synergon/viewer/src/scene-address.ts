// The page's three addresses (the contract, world/scenes-and-sessions.md of the Leitbild wiki, "The addresses"):
//   /?scene=<S>                 the scene link: once the page is visible, and not being prerendered, it starts a session and puts
//                               the session link in the address bar; a GET alone starts nothing, so link previews make no session
//   /?scene=<S>&session=<R>     the session link: it joins R; a lapsed one gives a fresh session, with a notice
//   /?scene=<S>#edit=<T>        the edit link: the token goes out of the address bar into this tab (sessionStorage, edit-token:<S>),
//                               and the page opens the scene itself, so that its changes are the scene's
// A scene this site does not hold is asked of the other site, and opened there with the same query and fragment. No DOM here: the
// page passes in what it needs (room-app.ts), and the tests a fake.

export const LAPSED = "That session had ended; this is a fresh one.";
/** Where this tab keeps a scene's edit token. */
export const tokenKey = (scene: string) => "edit-token:" + scene;

export interface Address { scene: string; session: string | null; edit: string | null; /** the fragment without `edit`: "" or "#…" */ rest: string }
export function readAddress(search: string, hash: string): Address | null {
  const query = new URLSearchParams(search), fragment = new URLSearchParams(hash.replace(/^#/, "")), scene = query.get("scene");
  if (!scene) return null;
  const edit = fragment.get("edit");
  fragment.delete("edit");
  const rest = fragment.toString();
  return { scene, session: query.get("session"), edit, rest: rest && "#" + rest };
}

export interface Opened {
  /** what the page opens: the session, or at the edit link the scene itself */
  id: string; scene: string; session?: string;
  /** the edit token, when the page opens the scene itself */
  token?: string;
  /** the scene's version it shows: the one the session was made from, or the scene's own */
  version: number;
  notice?: string;
}
/** Open it; go to the other site; or say why there is nothing to open (`gone`: a scene neither site holds, by both sites' own word). */
export type Outcome = { open: Opened } | { go: string } | { say: string; text: string; gone?: string };
export interface Page {
  fetch(url: string, init?: RequestInit): Promise<Response>;
  search: string; hash: string;
  /** put this address in the address bar, without loading it */
  replace(address: string): void;
  storage: { getItem(key: string): string | null; setItem(key: string, value: string): void } | null;
  /** resolves once the page is visible and not being prerendered */
  visible(): Promise<void>;
  /** the other site, which plays the scenes this one does not (GET /api/health, otherSite) */
  otherSite(): Promise<string>;
}
interface Refused { error?: { code?: string; message?: string } }
interface SessionAnswer { session: string; from: { scene: string; version: number }; view: string }

const NOT_SENT = { say: "Nothing has been sent to this scene yet.", text: "Its author has not sent it yet. Open the link again once they have." };
/** The same at the edit link, which only the author holds. */
const NOT_SENT_EDIT = { say: NOT_SENT.say, text: "Send the scene's file first; this link then opens it." };
const sessions = (scene: string) => "/api/scenes/" + encodeURIComponent(scene) + "/sessions";

export async function openAddress(page: Page): Promise<Outcome> {
  const at = readAddress(page.search, page.hash);
  if (!at) throw new Error("This address names no scene.");
  const { scene, session } = at, whole = page.search + page.hash, extra = new URLSearchParams(page.search);
  extra.delete("scene"); extra.delete("session");
  /** A session's address: its link as the answer gives it, with the other words of this address (the page's switches) and fragment. */
  const shown = (view: string) => view + (extra.size ? "&" + extra : "") + at.rest;
  const read = async (response: Response) => ({ status: response.status, json: await response.json().catch(() => null) as unknown });
  const get = async (url: string) => read(await page.fetch(url, { cache: "no-store" }));
  if (at.edit !== null) {
    try { page.storage?.setItem(tokenKey(scene), at.edit); } catch { /* storage blocked: this opening still edits */ }
    page.replace("/" + page.search + at.rest);
  }
  let kept: string | null = null;
  try { kept = page.storage?.getItem(tokenKey(scene)) ?? null; } catch { /* as above */ }
  const token = at.edit ?? kept;
  /** A refusal of this site: the other site asked, or the sentence of the page. */
  async function refused(answer: { status: number; json: unknown }): Promise<Outcome> {
    const code = (answer.json as Refused | null)?.error?.code;
    if (code === "not_sent") return token && !session ? NOT_SENT_EDIT : NOT_SENT;
    if (code !== "scene_not_found") throw new Error((answer.json as Refused | null)?.error?.message || "The server could not open this scene.");
    const other = await page.otherSite();
    const there = await get(other + "/api/scenes/" + encodeURIComponent(scene)).catch(() => null);
    const said = (there?.json as Refused | null)?.error?.code;
    if (there && (there.status === 200 || said === "not_sent")) return { go: other + "/" + whole };
    // Only that site's own "no such scene" says so. No answer, or any other, leaves it open: the scene is not forgotten.
    if (said !== "scene_not_found") return { say: "The other site could not be reached.", text: "This site does not hold scene " + scene + ", and " + new URL(other).host + " gave no answer about it, so it cannot be told whether the scene is there. Open the link again in a little while." };
    return { say: "There is no such scene.", text: "Neither this site nor " + new URL(other).host + " holds scene " + scene + ". Its link may be mistyped.", gone: scene };
  }
  const opened = (a: SessionAnswer, notice?: string): Outcome => ({ open: { id: a.session, scene, session: a.session, version: a.from.version, ...(notice ? { notice } : {}) } });
  // the edit link: the scene itself
  if (token && !session) {
    const answer = await get("/api/scenes/" + encodeURIComponent(scene));
    if (answer.status !== 200) return refused(answer);
    return { open: { id: scene, scene, token, version: (answer.json as { told: { version: number } }).told.version } };
  }
  let notice: string | undefined;
  if (session) {
    const answer = await get(sessions(scene) + "/" + encodeURIComponent(session));
    if (answer.status === 200) return opened(answer.json as SessionAnswer);
    if ((answer.json as Refused | null)?.error?.code !== "session_not_found") return refused(answer);
    notice = LAPSED;
  }
  await page.visible();
  const answer = await read(await page.fetch(sessions(scene), { method: "POST", headers: { "Content-Type": "application/json", "X-Synergon": "1" }, body: "{}" }));
  if (answer.status !== 201) return refused(answer);
  const made = answer.json as SessionAnswer;
  page.replace(shown(made.view));
  return opened(made, notice);
}

interface Visibility {
  visibilityState: string; prerendering?: boolean;
  addEventListener(name: string, listener: () => void): void; removeEventListener(name: string, listener: () => void): void;
}
/** Resolves once the document is visible and not being prerendered. */
export function whenVisible(doc: Visibility): Promise<void> {
  const ready = () => doc.visibilityState === "visible" && !doc.prerendering;
  if (ready()) return Promise.resolve();
  return new Promise(done => {
    const look = () => {
      if (!ready()) return;
      for (const name of ["visibilitychange", "prerenderingchange"]) doc.removeEventListener(name, look);
      done();
    };
    for (const name of ["visibilitychange", "prerenderingchange"]) doc.addEventListener(name, look);
  });
}
