// What this browser remembers (localStorage): the scenes it opened, newest first, each with the session it last showed, and the
// notes it has shown once. No account: this list is how a person finds their scenes again in this browser (the "My scenes" menu,
// my-scenes.ts). No DOM here.

export interface Recent { scene: string; session?: string; label: string }
type Storage = { getItem(key: string): string | null; setItem(key: string, value: string): void };
const KEY = "synergon.recentScenes", MAX = 12;
const browser = (): Storage | null => { try { return localStorage; } catch { return null; } };

export function recentScenes(storage = browser()): Recent[] {
  try {
    const list = JSON.parse(storage?.getItem(KEY) || "[]");
    return Array.isArray(list) ? list.filter((r): r is Recent => !!r && typeof r.scene === "string" && typeof r.label === "string" && (r.session === undefined || typeof r.session === "string")) : [];
  } catch { return []; }
}
function keep(list: Recent[], storage: Storage | null) { try { storage?.setItem(KEY, JSON.stringify(list.slice(0, MAX))); } catch { /* storage blocked */ } }
/** This scene first, with the session the page shows (none at the edit link, which shows the scene itself). */
export function rememberScene(r: Recent, storage = browser()) {
  keep([{ scene: r.scene, ...(r.session ? { session: r.session } : {}), label: r.label }, ...recentScenes(storage).filter(x => x.scene !== r.scene)], storage);
}
export function forgetScene(scene: string, storage = browser()) { keep(recentScenes(storage).filter(x => x.scene !== scene), storage); }
/** A scene's address on this site: its last session's link, or the scene link. */
export const recentLink = (r: Pick<Recent, "scene" | "session">) => "/?" + new URLSearchParams({ scene: r.scene, ...(r.session ? { session: r.session } : {}) });

/** True once for each `which`: the note has not been shown in this browser yet (and is now marked as shown). */
export function firstNote(which: string, storage = browser()) {
  try { if (!storage || storage.getItem(which)) return false; storage.setItem(which, "shown"); return true; }
  catch { return false; }
}
